/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readDB, writeDB } from "../../src/utils/db";
import { getAIClient, callGeminiWithProtections } from "../services/gemini";
import { consumeDemoQuota, isOwnerRequest, QuotaStatus } from "../services/quota";

interface GroundedSource {
  url: string;
  title?: string;
}

interface CandidateProfile {
  id: string;
  fullName: string;
  name: string;
  jobTitle: string;
  headline: string;
  location: string;
  company: string;
  experience: string;
  skills: string[];
  linkedinUrl: string;
  profileUrl: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  portfolioUrl: string | null;
  twitterUrl: string | null;
  twitterHandle: string | null;
  githubUrl: string | null;
  avatarUrl: string | null;
  sourcePlatform: "github" | "devto" | "linkedin";
  isLiveSource: true;
  isOpenToWork: boolean;
  matchScore: number;
  potentialReason: string;
  outreachNote: string;
  sourcedAt: string;
}

interface GitHubUserSummary {
  login: string;
  html_url: string;
  avatar_url: string | null;
  name: string | null;
  bio: string | null;
  company: string | null;
  location: string | null;
  email: string | null;
  blog: string | null;
  twitter_username: string | null;
  hireable: boolean;
  public_repos: number;
  followers: number;
}

interface DevToAuthorSummary {
  username: string;
  name: string;
  profile_url: string;
  avatar_url: string | null;
  summary: string | null;
  location: string | null;
  website_url: string | null;
  twitter_username: string | null;
  github_username: string | null;
  articleTitles: string[];
  tags: string[];
}

const MODEL_NAME = "gemini-3.5-flash-lite";

function isRateLimitError(err: any): boolean {
  const status = err?.status ?? err?.code;
  const msg = String(err?.message || "").toLowerCase();
  return (
    status === 429 ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("rate limit")
  );
}

function normalizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

function extractPhoneFromText(text: string): string | null {
  const match = text.match(/(?:\+62|62|08)[\d\s-]{8,14}/);
  return match ? match[0].trim() : null;
}

function extractEmailFromText(text: string): string | null {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0].trim() : null;
}

function extractKnownLocationHint(query: string): string {
  const cities = [
    "Jakarta",
    "Bandung",
    "Surabaya",
    "Yogyakarta",
    "Jogja",
    "Semarang",
    "Medan",
    "Bali",
    "Denpasar",
    "Tangerang",
    "Bekasi",
    "Depok",
    "Bogor",
    "Malang",
    "Makassar",
    "Batam",
    "Singapore",
    "Kuala Lumpur",
    "Indonesia"
  ];
  const lower = query.toLowerCase();
  return cities.find((c) => lower.includes(c.toLowerCase())) || "";
}

const OPEN_TO_WORK_CLAUSE =
  '("Open to work" OR "Open to opportunities" OR "Seeking new" OR "Available for" OR "Mencari kerja" OR "Siap bekerja")';

function detectOpenToWork(text: string): boolean {
  if (!text) return false;
  return /open\s*to\s*(work|opportunit|new\s*role|hire|freelance)|seeking\s*(new|opportunit|role|position|job)|available\s*for\s*(hire|work|new|freelance|remote|full[- ]?time)|looking\s*for\s*(new\s*)?(opportunit|role|job|position)|mencari\s*(kerja|pekerjaan|peluang)|siap\s*bekerja|hireable|#opentowork/i.test(
    text
  );
}

function buildLinkedInXRayUrl(role: string, location: string, openToWorkOnly = false): string {
  const parts = ["site:linkedin.com/in"];
  if (role.trim()) parts.push(`"${role.trim()}"`);
  if (location.trim()) parts.push(`"${location.trim()}"`);
  if (openToWorkOnly) parts.push(OPEN_TO_WORK_CLAUSE);
  return `https://www.google.com/search?q=${encodeURIComponent(parts.join(" "))}`;
}

function parseLinkedInSearchResultTitle(rawTitle: string): {
  name: string;
  headline: string;
  company: string;
} {
  // Typical LinkedIn titles: "Jane Doe - Senior HR Specialist - Company | LinkedIn"
  const cleaned = rawTitle.replace(/\s*\|\s*LinkedIn.*$/i, "").trim();
  const segments = cleaned.split(/\s+[-–—]\s+/).map((s) => s.trim()).filter(Boolean);
  const name = segments[0] || cleaned || "LinkedIn Professional";
  const headline = segments.length >= 2 ? segments.slice(1).join(" · ") : "LinkedIn Profile";
  const company = segments.length >= 3 ? segments[segments.length - 1] : "";
  return { name, headline, company };
}

function buildKeywordTokens(role: string): string[] {
  const stopWords = new Set([
    "di",
    "in",
    "dan",
    "and",
    "or",
    "the",
    "for",
    "with",
    "at",
    "of",
    "to",
    "senior",
    "junior",
    "lead",
    "mid",
    "staff",
    "specialist",
    "manager",
    "executive",
    "officer",
    "head"
  ]);
  return role
    .toLowerCase()
    .split(/[\s,/|]+/)
    .map((t) => t.replace(/[^a-z0-9+#.-]/g, ""))
    .filter((t) => t.length >= 2 && !stopWords.has(t));
}

// =========================================================
// REAL SOURCE 1: TAVILY SEARCH (when TAVILY_API_KEY is configured)
// =========================================================

async function fetchTavilyLinkedInProfiles(
  role: string,
  location: string,
  openToWorkOnly: boolean
): Promise<CandidateProfile[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return [];

  const queryParts = ["site:linkedin.com/in", `"${role.trim()}"`];
  if (location.trim()) queryParts.push(`"${location.trim()}"`);
  if (openToWorkOnly) queryParts.push(OPEN_TO_WORK_CLAUSE);

  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query: queryParts.join(" "),
      search_depth: "basic",
      max_results: 8,
      include_domains: ["linkedin.com"]
    })
  });

  if (!res.ok) {
    throw new Error(`Tavily error (${res.status})`);
  }

  const data: any = await res.json();
  const results: any[] = Array.isArray(data?.results) ? data.results : [];
  const nowIso = new Date().toISOString();

  return results
    .filter((r) => typeof r?.url === "string" && /linkedin\.com\/in\//i.test(r.url))
    .slice(0, 6)
    .map((r, idx): CandidateProfile => {
      const url = String(r.url).trim();
      const snippet = String(r.content || "").trim();
      const parsed = parseLinkedInSearchResultTitle(String(r.title || ""));
      const email = extractEmailFromText(snippet);
      const whatsapp = extractPhoneFromText(snippet);
      const isOpenToWork = detectOpenToWork(`${parsed.headline} ${snippet}`);

      return {
        id: `tv_${Date.now()}_${idx}`,
        fullName: parsed.name,
        name: parsed.name,
        jobTitle: parsed.headline,
        headline: parsed.headline,
        location: location.trim(),
        company: parsed.company,
        experience: "",
        skills: [],
        linkedinUrl: url,
        profileUrl: url,
        email,
        phone: whatsapp,
        whatsapp,
        portfolioUrl: null,
        twitterUrl: null,
        twitterHandle: null,
        githubUrl: null,
        avatarUrl: null,
        sourcePlatform: "linkedin",
        isLiveSource: true,
        isOpenToWork,
        matchScore: 78,
        potentialReason: snippet ? snippet.slice(0, 120) : `Public LinkedIn profile relevant to ${role}.`,
        outreachNote: `Hi ${parsed.name}, I came across your profile and would love to discuss a ${role} opportunity. Open to connecting?`.slice(0, 199),
        sourcedAt: nowIso
      };
    });
}

// =========================================================
// REAL SOURCE 2: GITHUB PUBLIC USERS API
// =========================================================

function buildGitHubSearchQuery(
  role: string,
  explicitLocation: string,
  openToWorkOnly: boolean,
  openToWorkClause: "hireable:true" | '"open to work"' = "hireable:true"
): string {
  const tokens = role
    .trim()
    .split(/[\s,/|]+/)
    .map((t) => t.replace(/[^\w+#.-]/g, ""))
    .filter((t) => t.length > 1 && !["di", "in", "and", "or", "the", "for", "senior", "junior", "lead", "mid", "developer", "engineer"].includes(t.toLowerCase()));

  const loc = explicitLocation.trim() || extractKnownLocationHint(role);
  const cityToken = loc ? loc.split(",")[0].trim() : "";

  const skillTokens = tokens.filter(
    (t) =>
      (!cityToken || t.toLowerCase() !== cityToken.toLowerCase()) &&
      t.toLowerCase() !== "indonesia"
  );

  const parts: string[] = ["type:user"];
  if (skillTokens.length > 0) {
    parts.push(skillTokens.slice(0, 3).join(" "));
  }
  if (cityToken && cityToken.toLowerCase() !== "remote") {
    parts.push(`location:${cityToken}`);
  }
  if (openToWorkOnly) {
    parts.push(openToWorkClause);
  }
  if (parts.length === 1 && role.trim()) {
    parts.push(role.trim().split(/\s+/).slice(0, 2).join(" "));
  }

  return parts.join(" ");
}

async function fetchRealGitHubProfiles(
  role: string,
  explicitLocation: string,
  openToWorkOnly: boolean
): Promise<CandidateProfile[]> {
  const ghHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "TalentAI-Discovery-App"
  };

  const ghQuery = buildGitHubSearchQuery(role, explicitLocation, openToWorkOnly, "hireable:true");
  let res = await fetch(
    `https://api.github.com/search/users?q=${encodeURIComponent(ghQuery)}&per_page=5`,
    { headers: ghHeaders }
  );
  if (!res.ok) {
    throw new Error(`GitHub API error (${res.status})`);
  }

  let data: any = await res.json();
  let items: any[] = Array.isArray(data?.items) ? data.items : [];

  // Fallback to bio phrase search if hireable:true returned zero matches
  if (items.length === 0 && openToWorkOnly) {
    const fallbackQuery = buildGitHubSearchQuery(role, explicitLocation, true, '"open to work"');
    res = await fetch(
      `https://api.github.com/search/users?q=${encodeURIComponent(fallbackQuery)}&per_page=5`,
      { headers: ghHeaders }
    );
    if (res.ok) {
      data = await res.json();
      items = Array.isArray(data?.items) ? data.items : [];
    }
  }

  if (items.length === 0) return [];

  const details: GitHubUserSummary[] = await Promise.all(
    items.slice(0, 5).map(async (item: any): Promise<GitHubUserSummary> => {
      const login = String(item.login);
      const fallbackUrl = item.html_url || `https://github.com/${encodeURIComponent(login)}`;
      try {
        const detailRes = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, {
          headers: ghHeaders
        });
        if (!detailRes.ok) {
          return {
            login,
            html_url: fallbackUrl,
            avatar_url: item.avatar_url || null,
            name: login,
            bio: null,
            company: null,
            location: null,
            email: null,
            blog: null,
            twitter_username: null,
            hireable: false,
            public_repos: 0,
            followers: 0
          };
        }
        const d: any = await detailRes.json();
        const bioText = typeof d.bio === "string" ? d.bio.trim() : "";
        return {
          login: d.login || login,
          html_url: d.html_url || fallbackUrl,
          avatar_url: d.avatar_url || item.avatar_url || null,
          name: (typeof d.name === "string" && d.name.trim()) ? d.name.trim() : (d.login || login),
          bio: bioText || null,
          company: (typeof d.company === "string" && d.company.trim()) ? d.company.trim() : null,
          location: (typeof d.location === "string" && d.location.trim()) ? d.location.trim() : null,
          email:
            (typeof d.email === "string" && d.email.trim())
              ? d.email.trim()
              : bioText
              ? extractEmailFromText(bioText)
              : null,
          blog: normalizeHttpUrl(d.blog),
          twitter_username:
            typeof d.twitter_username === "string" && d.twitter_username.trim()
              ? d.twitter_username.trim().replace(/^@/, "")
              : null,
          hireable: Boolean(d.hireable === true),
          public_repos: typeof d.public_repos === "number" ? d.public_repos : 0,
          followers: typeof d.followers === "number" ? d.followers : 0
        };
      } catch {
        return {
          login,
          html_url: fallbackUrl,
          avatar_url: item.avatar_url || null,
          name: login,
          bio: null,
          company: null,
          location: null,
          email: null,
          blog: null,
          twitter_username: null,
          hireable: false,
          public_repos: 0,
          followers: 0
        };
      }
    })
  );

  const queryWords = buildKeywordTokens(`${role} ${explicitLocation}`);
  const nowIso = new Date().toISOString();

  return details.map((u, idx): CandidateProfile => {
    const displayName = u.name || u.login;
    const company = (u.company || "").replace(/^@/, "").trim();
    const bio = (u.bio || "").trim();
    const headline = bio
      ? bio.slice(0, 110)
      : company
      ? `Developer @ ${company}`
      : `GitHub User (@${u.login}) · ${u.public_repos} repos`;
    const whatsapp = bio ? extractPhoneFromText(bio) : null;
    const twitterHandle = u.twitter_username ? `@${u.twitter_username}` : null;
    const twitterUrl = u.twitter_username ? `https://x.com/${u.twitter_username}` : null;

    const haystack = `${bio} ${company} ${u.location || ""} ${u.login}`.toLowerCase();
    const hits = queryWords.filter((w) => haystack.includes(w)).length;
    let score = 62 + Math.min(18, hits * 6);
    if (u.public_repos >= 25) score += 8;
    else if (u.public_repos >= 10) score += 5;
    if (u.followers >= 50) score += 6;
    else if (u.followers >= 10) score += 3;
    if (u.email || u.blog) score += 2;
    score = Math.min(96, Math.max(50, score));

    const potentialReason = bio
      ? `GitHub @${u.login} (${u.public_repos} repos, ${u.followers} followers): ${bio.slice(0, 80)}`
      : `Active GitHub developer (@${u.login}) with ${u.public_repos} public repositories and ${u.followers} followers.`;
    const note = `Hi ${displayName}, I discovered your GitHub profile (@${u.login}) and think your work aligns well with our ${role} role. Open to connecting?`;

    return {
      id: `gh_${u.login}_${idx}`,
      fullName: displayName,
      name: displayName,
      jobTitle: headline,
      headline,
      location: u.location || "",
      company,
      experience: `${u.public_repos} repos · ${u.followers} followers`,
      skills: [],
      linkedinUrl: u.html_url,
      profileUrl: u.html_url,
      email: u.email,
      phone: whatsapp,
      whatsapp,
      portfolioUrl: u.blog,
      twitterUrl,
      twitterHandle,
      githubUrl: u.html_url,
      avatarUrl: u.avatar_url,
      sourcePlatform: "github",
      isLiveSource: true,
      isOpenToWork: Boolean(u.hireable || detectOpenToWork(bio)),
      matchScore: score,
      potentialReason,
      outreachNote: note.slice(0, 199),
      sourcedAt: nowIso
    };
  });
}

// =========================================================
// REAL SOURCE 3: DEV.TO AUTHORS (only strict keyword matches)
// =========================================================

async function fetchRealDevToProfiles(role: string): Promise<CandidateProfile[]> {
  const tokens = buildKeywordTokens(role);
  if (tokens.length === 0) return [];

  const tagCandidate = tokens[0];
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "TalentAI-Discovery-App"
  };

  let articles: any[] = [];
  const tagRes = await fetch(
    `https://dev.to/api/articles?tag=${encodeURIComponent(tagCandidate)}&per_page=15`,
    { headers }
  );
  if (tagRes.ok) {
    const data = await tagRes.json();
    if (Array.isArray(data)) articles = data;
  }

  // Strictly keep only articles actually matching at least one role keyword
  const matched = articles.filter((a: any) => {
    const text = `${a.title || ""} ${a.description || ""} ${(a.tag_list || []).join(" ")}`.toLowerCase();
    return tokens.some((t) => text.includes(t));
  });

  if (matched.length === 0) return [];

  const authorMap = new Map<
    string,
    { username: string; name: string; avatar: string | null; titles: string[]; tags: Set<string> }
  >();

  for (const article of matched) {
    const u = article?.user;
    if (!u || !u.username) continue;
    const username = String(u.username).trim();
    if (!username) continue;

    if (!authorMap.has(username)) {
      if (authorMap.size >= 4) continue;
      authorMap.set(username, {
        username,
        name: String(u.name || username).trim(),
        avatar: u.profile_image_90 || u.profile_image || null,
        titles: [],
        tags: new Set<string>()
      });
    }

    const entry = authorMap.get(username)!;
    if (article.title && entry.titles.length < 2) {
      entry.titles.push(String(article.title).trim());
    }
    if (Array.isArray(article.tag_list)) {
      article.tag_list.slice(0, 4).forEach((tag: string) => entry.tags.add(String(tag).trim()));
    }
  }

  const authors: DevToAuthorSummary[] = await Promise.all(
    Array.from(authorMap.values()).map(async (a): Promise<DevToAuthorSummary> => {
      const profile_url = `https://dev.to/${encodeURIComponent(a.username)}`;
      try {
        const userRes = await fetch(
          `https://dev.to/api/users/by_username?url=${encodeURIComponent(a.username)}`,
          { headers }
        );
        if (!userRes.ok) {
          return {
            username: a.username,
            name: a.name,
            profile_url,
            avatar_url: a.avatar,
            summary: null,
            location: null,
            website_url: null,
            twitter_username: null,
            github_username: null,
            articleTitles: a.titles,
            tags: Array.from(a.tags)
          };
        }
        const d: any = await userRes.json();
        return {
          username: d.username || a.username,
          name: (typeof d.name === "string" && d.name.trim()) ? d.name.trim() : a.name,
          profile_url: `https://dev.to/${encodeURIComponent(d.username || a.username)}`,
          avatar_url: d.profile_image || a.avatar,
          summary: (typeof d.summary === "string" && d.summary.trim()) ? d.summary.trim() : null,
          location: (typeof d.location === "string" && d.location.trim()) ? d.location.trim() : null,
          website_url: normalizeHttpUrl(d.website_url),
          twitter_username:
            typeof d.twitter_username === "string" && d.twitter_username.trim()
              ? d.twitter_username.trim().replace(/^@/, "")
              : null,
          github_username:
            typeof d.github_username === "string" && d.github_username.trim()
              ? d.github_username.trim().replace(/^@/, "")
              : null,
          articleTitles: a.titles,
          tags: Array.from(a.tags)
        };
      } catch {
        return {
          username: a.username,
          name: a.name,
          profile_url,
          avatar_url: a.avatar,
          summary: null,
          location: null,
          website_url: null,
          twitter_username: null,
          github_username: null,
          articleTitles: a.titles,
          tags: Array.from(a.tags)
        };
      }
    })
  );

  const nowIso = new Date().toISOString();
  return authors.map((a, idx): CandidateProfile => {
    const headline = a.summary
      ? a.summary.slice(0, 110)
      : a.articleTitles[0]
      ? `Author · "${a.articleTitles[0].slice(0, 80)}"`
      : `Author (@${a.username})`;
    const email = a.summary ? extractEmailFromText(a.summary) : null;
    const whatsapp = a.summary ? extractPhoneFromText(a.summary) : null;
    const twitterHandle = a.twitter_username ? `@${a.twitter_username}` : null;
    const twitterUrl = a.twitter_username ? `https://x.com/${a.twitter_username}` : null;
    const githubUrl = a.github_username ? `https://github.com/${a.github_username}` : null;

    const haystack = `${a.summary || ""} ${a.articleTitles.join(" ")} ${a.tags.join(" ")}`.toLowerCase();
    const hits = tokens.filter((w) => haystack.includes(w)).length;
    const score = Math.min(92, Math.max(58, 64 + hits * 7 + (a.summary ? 5 : 0)));

    const potentialReason = a.articleTitles[0]
      ? `Published author writing on "${a.articleTitles[0].slice(0, 80)}"`
      : a.summary
      ? a.summary.slice(0, 110)
      : `Active public technical profile with relevant topics.`;

    return {
      id: `devto_${a.username}_${idx}`,
      fullName: a.name,
      name: a.name,
      jobTitle: headline,
      headline,
      location: a.location || "",
      company: "Dev.to",
      experience: a.articleTitles.length > 0 ? `${a.articleTitles.length}+ public articles` : "",
      skills: a.tags.slice(0, 5),
      linkedinUrl: a.profile_url,
      profileUrl: a.profile_url,
      email,
      phone: whatsapp,
      whatsapp,
      portfolioUrl: a.website_url,
      twitterUrl,
      twitterHandle,
      githubUrl,
      avatarUrl: a.avatar_url,
      sourcePlatform: "devto",
      isLiveSource: true,
      isOpenToWork: detectOpenToWork(`${a.summary || ""} ${a.articleTitles.join(" ")}`),
      matchScore: score,
      potentialReason,
      outreachNote: `Hi ${a.name}, I enjoyed your article relevant to our ${role} opportunity. Would you be open to connecting?`.slice(0, 199),
      sourcedAt: nowIso
    };
  });
}

// =========================================================
// GEMINI SCORING ONLY (NEVER INVENTS NAMES, URLS, OR CONTACTS)
// =========================================================

async function scoreRealProfilesWithGemini(
  profiles: CandidateProfile[],
  role: string,
  location: string
): Promise<{ rateLimited: boolean }> {
  if (profiles.length === 0 || !process.env.GEMINI_API_KEY) {
    return { rateLimited: false };
  }

  try {
    const ai = getAIClient();
    const contextLines = profiles.map(
      (p, idx) =>
        `${idx}: source=${p.sourcePlatform}, name=${p.name}, headline=${p.headline}, company=${p.company || "-"}, location=${p.location || "-"}, hireableOrSignal=${p.isOpenToWork}, reason=${p.potentialReason}`
    );

    const prompt = `Target Role: "${role}"
Target Location: "${location || "Any location"}"

Real candidates discovered from public sources:
${contextLines.join("\n")}

Evaluate each candidate objectively against the target role and location. NEVER alter or invent names, companies, URLs, emails, or phone numbers.
For each index, return:
- matchScore (integer 40-98)
- isOpenToWork (boolean: true if headline/snippet/hireableOrSignal indicates the candidate is open to new opportunities, "Open to Work", "Seeking new", "Available for", "Mencari kerja", or "Siap bekerja"; false otherwise)
- potentialReason (exactly 1 crisp English sentence strictly grounded in real profile data)
- outreachNote (personalized English connection note, max 200 characters)`;

    const interaction = await callGeminiWithProtections(
      () =>
        ai.interactions.create({
          model: MODEL_NAME,
          input: prompt,
          system_instruction:
            "You are a Senior HR Recruiter. Provide objective, crisp English evaluations for the verified candidates listed. Never fabricate identities or contact details.",
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  index: { type: "integer" },
                  matchScore: { type: "integer" },
                  isOpenToWork: { type: "boolean" },
                  potentialReason: { type: "string" },
                  outreachNote: { type: "string" }
                },
                required: [
                  "index",
                  "matchScore",
                  "isOpenToWork",
                  "potentialReason",
                  "outreachNote"
                ]
              }
            }
          }
        }),
      25000,
      1
    );

    const parsed = JSON.parse(interaction.output_text || "[]");
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const target = profiles[item.index];
        if (!target) continue;
        if (typeof item.matchScore === "number") {
          target.matchScore = Math.max(0, Math.min(100, Math.round(item.matchScore)));
        }
        if (typeof item.isOpenToWork === "boolean") {
          target.isOpenToWork = Boolean(target.isOpenToWork || item.isOpenToWork);
        }
        if (typeof item.potentialReason === "string" && item.potentialReason.trim()) {
          target.potentialReason = item.potentialReason.trim();
        }
        if (typeof item.outreachNote === "string" && item.outreachNote.trim()) {
          target.outreachNote = item.outreachNote.trim().slice(0, 199);
        }
      }
    }
    return { rateLimited: false };
  } catch (err: any) {
    console.warn("[Candidate Search] Gemini scoring skipped:", err?.message);
    return { rateLimited: isRateLimitError(err) };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const {
    jobTitle = "",
    skills = "",
    location = "",
    openToWorkOnly = true,
    userId = "u_default"
  } = req.body || {};

  const filterOpenToWork = Boolean(openToWorkOnly);
  const role = [jobTitle, skills]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(" ");
  const targetLocation = String(location || "").trim() || extractKnownLocationHint(role);

  if (!role) {
    return res.status(400).json({
      success: false,
      error: "Please enter a target role or candidate profile first."
    });
  }

  // Enforce server-side daily live-search cap for demo/non-owner requests
  let quota: QuotaStatus = {
    used: 0,
    limit: 999,
    remaining: 999,
    resetDate: new Date().toISOString().slice(0, 10),
    isLimited: false
  };
  if (!isOwnerRequest(req)) {
    const check = await consumeDemoQuota("u_demo");
    quota = check.quota;
    if (!check.allowed) {
      return res.status(429).json({
        success: false,
        quotaExceeded: true,
        rateLimited: true,
        quota,
        error: `Daily demo search limit reached (${quota.limit}/${quota.limit} live searches today). Please return tomorrow when the quota resets.`,
        fallbackNotice: `Daily demo search limit reached (${quota.limit}/${quota.limit} live searches today).`,
        profiles: [],
        sources: []
      });
    }
  }

  const effectiveQuery = targetLocation ? `${role} ${targetLocation}` : role;
  const xRayUrl = buildLinkedInXRayUrl(role, targetLocation, filterOpenToWork);

  // Run all configured real sources concurrently behind the scenes
  const tasks: Array<{ name: string; promise: Promise<CandidateProfile[]> }> = [];
  if (process.env.TAVILY_API_KEY) {
    tasks.push({
      name: "Tavily",
      promise: fetchTavilyLinkedInProfiles(role, targetLocation, filterOpenToWork)
    });
  }
  tasks.push({
    name: "GitHub",
    promise: fetchRealGitHubProfiles(role, targetLocation, filterOpenToWork)
  });
  tasks.push({ name: "Dev.to", promise: fetchRealDevToProfiles(role) });

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const rawProfiles: CandidateProfile[] = [];
  const sources: GroundedSource[] = [];
  let hadProviderFailure = false;

  settled.forEach((result, i) => {
    const taskName = tasks[i].name;
    if (result.status === "fulfilled") {
      if (result.value.length > 0) {
        rawProfiles.push(...result.value);
        if (taskName === "GitHub") {
          sources.push({ url: "https://github.com", title: "GitHub" });
        } else if (taskName === "Dev.to") {
          sources.push({ url: "https://dev.to", title: "Dev.to" });
        } else {
          sources.push({ url: "https://www.linkedin.com", title: "LinkedIn" });
        }
      }
    } else {
      hadProviderFailure = true;
      console.warn(`[Candidate Search] ${taskName} failed:`, result.reason?.message || result.reason);
    }
  });

  // Deduplicate by exact profileUrl
  const seenUrls = new Set<string>();
  const profiles: CandidateProfile[] = [];
  for (const p of rawProfiles) {
    const key = p.profileUrl.toLowerCase().replace(/\/+$/, "");
    if (!seenUrls.has(key)) {
      seenUrls.add(key);
      profiles.push(p);
    }
  }

  let rateLimited = false;
  let fallbackNotice: string | null = null;

  if (profiles.length > 0) {
    const aiStatus = await scoreRealProfilesWithGemini(profiles, role, targetLocation);
    if (aiStatus.rateLimited) {
      rateLimited = true;
      fallbackNotice =
        "Match scores were calculated locally because the temporary AI quota was reached. Every displayed profile remains verified public data.";
    }
  } else {
    const hasLinkedInSearchProvider = Boolean(process.env.TAVILY_API_KEY);
    if (!hasLinkedInSearchProvider) {
      fallbackNotice =
        "No matching public profiles were returned for this query. Click View on LinkedIn to inspect live profiles matching your role and location.";
    } else if (hadProviderFailure) {
      fallbackNotice =
        "Search providers are temporarily busy. Please retry shortly or click View on LinkedIn directly.";
    } else {
      fallbackNotice =
        "No matching public candidates were found. Try broadening your role keywords or location.";
    }
  }

  // Always offer a direct LinkedIn results link in sources
  sources.push({ url: xRayUrl, title: "LinkedIn Search" });

  // Prioritize Open to Work candidates first, then highest matchScore
  profiles.sort((a, b) => {
    if (a.isOpenToWork !== b.isOpenToWork) {
      return a.isOpenToWork ? -1 : 1;
    }
    return b.matchScore - a.matchScore;
  });

  // Persist real results & history
  if (profiles.length > 0) {
    try {
      const db = await readDB();
      if (!db.linkedinProfiles) db.linkedinProfiles = [];
      for (const p of profiles) {
        const exists = db.linkedinProfiles.find(
          (existing: any) =>
            existing.linkedinUrl === p.linkedinUrl || existing.profileUrl === p.profileUrl
        );
        if (!exists) {
          db.linkedinProfiles.push(p);
        }
      }
      if (!db.history) db.history = [];
      db.history.push({
        id: `h_${Date.now()}`,
        userId,
        query: effectiveQuery,
        keywords: effectiveQuery.split(/\s+/).filter(Boolean).slice(0, 6),
        candidateCount: profiles.length,
        searchedAt: new Date().toISOString()
      });
      await writeDB(db);
    } catch (dbErr) {
      console.warn("[Candidate Search] DB persist failed:", dbErr);
    }
  }

  return res.status(200).json({
    success: true,
    model: MODEL_NAME,
    rateLimited,
    fallbackNotice,
    xRayUrl,
    profiles,
    sources,
    quota,
    message:
      profiles.length > 0
        ? `Found ${profiles.length} matching candidates.`
        : fallbackNotice || "No candidates found."
  });
}
