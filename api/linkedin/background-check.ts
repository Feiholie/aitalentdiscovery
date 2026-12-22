/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAIClient, callGeminiWithProtections } from "../services/gemini";

const MODEL_NAME = "gemini-3.5-flash-lite";

interface SocialLink {
  platform: string;
  url: string;
  handle?: string;
}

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

function extractGitHubUsername(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/github\.com\/([a-zA-Z0-9-]+)/i);
  if (!match?.[1]) return null;
  const bad = new Set(["search", "topics", "orgs", "features", "explore"]);
  return bad.has(match[1].toLowerCase()) ? null : match[1];
}

function extractDevToUsername(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/dev\.to\/([a-zA-Z0-9_-]+)/i);
  if (!match?.[1]) return null;
  const bad = new Set(["t", "top", "latest", "search", "api"]);
  return bad.has(match[1].toLowerCase()) ? null : match[1];
}

async function fetchPublicGitHubActivity(username: string): Promise<string[]> {
  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "TalentAI-Discovery-App"
    };
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=5`,
      { headers }
    );
    if (!res.ok) return [];
    const repos: any = await res.json();
    if (!Array.isArray(repos)) return [];
    return repos.map((r: any) => {
      const lang = r.language ? ` [${r.language}]` : "";
      const desc = r.description ? `: ${String(r.description).slice(0, 90)}` : "";
      return `Repo ${r.name}${lang}${desc}`;
    });
  } catch {
    return [];
  }
}

async function fetchPublicDevToPosts(username: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://dev.to/api/articles?username=${encodeURIComponent(username)}&per_page=5`,
      { headers: { Accept: "application/json", "User-Agent": "TalentAI-Discovery-App" } }
    );
    if (!res.ok) return [];
    const posts: any = await res.json();
    if (!Array.isArray(posts)) return [];
    return posts.map((p: any) => {
      const tags = Array.isArray(p.tag_list) && p.tag_list.length > 0 ? ` (${p.tag_list.slice(0, 3).join(", ")})` : "";
      return `Article: "${String(p.title || "").slice(0, 90)}"${tags}`;
    });
  } catch {
    return [];
  }
}

async function fetchOptionalWebMentions(
  name: string,
  company: string
): Promise<{ snippets: string[]; extraLinks: SocialLink[] }> {
  const query = `"${name}" ${company || ""}`.trim();
  const snippets: string[] = [];
  const extraLinks: SocialLink[] = [];

  if (process.env.TAVILY_API_KEY) {
    try {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: process.env.TAVILY_API_KEY,
          query,
          search_depth: "basic",
          max_results: 5
        })
      });
      if (res.ok) {
        const data: any = await res.json();
        const items: any[] = Array.isArray(data?.results) ? data.results : [];
        for (const it of items.slice(0, 4)) {
          if (it?.content) snippets.push(`${it.title || "Web"}: ${String(it.content).slice(0, 140)}`);
          if (typeof it?.url === "string" && /^https?:\/\//i.test(it.url)) {
            if (/linkedin\.com/i.test(it.url)) extraLinks.push({ platform: "LinkedIn", url: it.url });
            else if (/x\.com|twitter\.com/i.test(it.url)) extraLinks.push({ platform: "X", url: it.url });
            else if (/threads\.net/i.test(it.url)) extraLinks.push({ platform: "Threads", url: it.url });
            else if (/instagram\.com/i.test(it.url)) extraLinks.push({ platform: "Instagram", url: it.url });
            else if (/tiktok\.com/i.test(it.url)) extraLinks.push({ platform: "TikTok", url: it.url });
            else if (/medium\.com/i.test(it.url)) extraLinks.push({ platform: "Medium", url: it.url });
          }
        }
      }
    } catch {
      // Optional enrichment only
    }
  }

  return { snippets, extraLinks };
}

function buildFallbackInsight(
  name: string,
  headline: string,
  skills: string[],
  hasActivity: boolean,
  sourcePlatform: string
) {
  const skillText = skills.slice(0, 3).join(", ");
  const isTech =
    sourcePlatform === "github" ||
    /dev|engineer|react|python|data|tech|software|code/i.test(`${headline} ${skillText}`);
  const isWriter = sourcePlatform === "devto" || /writer|author|content|product/i.test(headline);

  return {
    overallSentiment: (hasActivity ? "Positive" : "Neutral") as "Positive" | "Neutral" | "Needs Verification",
    summary: hasActivity
      ? `${name} maintains a consistent, professional public footprint on ${sourcePlatform === "github" ? "GitHub" : sourcePlatform === "devto" ? "Dev.to" : "the web"} aligned with their role as ${headline}.`
      : `Publicly indexed information for ${name} is limited, so additional context verification is recommended during the interview.`,
    digitalSignals: [
      `Public headline / bio: ${headline.slice(0, 90)}`,
      skillText ? `Observed topics / skills: ${skillText}` : "No explicit skills listed in public bio",
      hasActivity ? "Demonstrates active public work, repositories, or published articles" : "Limited public posting history detected"
    ],
    personalityInsight: {
      communicationStyle: isWriter
        ? "Expressive & Structured"
        : isTech
        ? "Analytical & Practical"
        : "Direct & Professional",
      personalitySummary: isWriter
        ? `${name} appears comfortable sharing ideas and practical knowledge publicly, signaling a collaborative communication style. Their public presence reflects a strong interest in continuous learning and clear, thoughtful expression.`
        : isTech
        ? `${name} demonstrates a strong orientation toward practical problem-solving and measurable technical output across public work. This profile typically thrives in environments that value autonomy, clean documentation, and execution quality.`
        : `Based on their public headline and footprint, ${name} presents a focused and concise professional identity. This approach generally aligns well with structured, responsive, and goal-oriented team cultures.`,
      interviewApproachTip: `Open by asking about a recent project or milestone connected to "${headline.slice(0, 50)}", then explore how they collaborate when navigating cross-functional blockers.`
    }
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const {
    name = "",
    headline = "",
    company = "",
    location = "",
    potentialReason = "",
    profileUrl = "",
    portfolioUrl = null,
    twitterUrl = null,
    twitterHandle = null,
    githubUrl = null,
    skills = [],
    sourcePlatform = ""
  } = req.body || {};

  const candidateName = String(name || "").trim();
  if (!candidateName) {
    return res.status(400).json({ success: false, error: "Candidate name is required." });
  }

  const safeHeadline = String(headline || "").trim() || "Professional";
  const safeCompany = String(company || "").trim();
  const safeLocation = String(location || "").trim();
  const safeSkills = Array.isArray(skills) ? skills.map((s: unknown) => String(s).trim()).filter(Boolean) : [];

  // Collect real public activity in parallel (no fabrication)
  const ghUser = extractGitHubUsername(githubUrl || profileUrl);
  const devToUser = extractDevToUsername(profileUrl);

  const [ghActivity, devToPosts, webMentions] = await Promise.all([
    ghUser ? fetchPublicGitHubActivity(ghUser) : Promise.resolve([]),
    devToUser ? fetchPublicDevToPosts(devToUser) : Promise.resolve([]),
    fetchOptionalWebMentions(candidateName, safeCompany)
  ]);

  // Assemble deduplicated real social links
  const linkMap = new Map<string, SocialLink>();
  const addLink = (platform: string, url: string | null | undefined, handle?: string) => {
    if (!url || !/^https?:\/\//i.test(url)) return;
    const key = url.toLowerCase().replace(/\/+$/, "");
    if (!linkMap.has(key)) {
      linkMap.set(key, { platform, url, handle });
    }
  };

  if (sourcePlatform === "linkedin" || /linkedin\.com/i.test(profileUrl)) {
    addLink("LinkedIn", profileUrl);
  } else if (sourcePlatform === "devto" || devToUser) {
    addLink("Dev.to", profileUrl, devToUser ? `@${devToUser}` : undefined);
  } else if (ghUser) {
    addLink("GitHub", githubUrl || profileUrl, `@${ghUser}`);
  }
  addLink("GitHub", githubUrl, ghUser ? `@${ghUser}` : undefined);
  addLink("Portfolio", portfolioUrl);
  addLink("X", twitterUrl, twitterHandle || undefined);
  for (const l of webMentions.extraLinks) {
    addLink(l.platform, l.url);
  }

  // Provide quick public verification search links for platforms not directly linked
  const existingPlatforms = new Set(Array.from(linkMap.values()).map((l) => l.platform.toLowerCase()));
  const searchBase = `"${candidateName}" ${safeCompany || safeHeadline.split("·")[0]}`.trim();
  const addSearchIfMissing = (platform: string, siteClause: string) => {
    if (existingPlatforms.has(platform.toLowerCase())) return;
    addLink(
      platform,
      `https://www.google.com/search?q=${encodeURIComponent(`${siteClause} ${searchBase}`)}`
    );
  };
  addSearchIfMissing("LinkedIn", "site:linkedin.com/in");
  addSearchIfMissing("X", "site:x.com");
  addSearchIfMissing("Threads", "site:threads.net");
  addSearchIfMissing("Instagram", "site:instagram.com");
  addSearchIfMissing("TikTok", "site:tiktok.com");
  addLink("Google", `https://www.google.com/search?q=${encodeURIComponent(searchBase)}`);

  const activityLines = [...ghActivity, ...devToPosts, ...webMentions.snippets];
  const fallback = buildFallbackInsight(
    candidateName,
    safeHeadline,
    safeSkills,
    activityLines.length > 0,
    String(sourcePlatform || "")
  );

  let overallSentiment: "Positive" | "Neutral" | "Needs Verification" = fallback.overallSentiment;
  let summary = fallback.summary;
  let digitalSignals = fallback.digitalSignals;
  let personalityInsight = fallback.personalityInsight;
  let notice: string | null = null;

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getAIClient();
      const prompt = `Conduct a concise public digital footprint review and Brief Personality & Work Style Insight for the candidate below in natural, professional business English:

Name: ${candidateName}
Public Headline / Bio: ${safeHeadline}
Company: ${safeCompany || "-"}
Location: ${safeLocation || "-"}
Skills / Topics: ${safeSkills.join(", ") || "-"}
Previous Match Summary: ${potentialReason || "-"}
Source Platform: ${sourcePlatform || "Web"}

Verified Public Activity (repos, articles, or web snippets):
${activityLines.length > 0 ? activityLines.map((l) => `- ${l}`).join("\n") : "- Only the public bio/headline above is available (no additional public posts were indexed)."}

JSON Instructions:
1. overallSentiment: choose strictly one of "Positive", "Neutral", or "Needs Verification".
2. summary: 1-2 concise sentences summarizing the consistency and professional impression of the candidate's public digital footprint.
3. digitalSignals: array of 2-4 brief factual observations strictly grounded in the data above (NEVER fabricate).
4. personalityInsight:
   - communicationStyle: exactly 2-3 words describing their public communication persona (e.g., "Analytical & Structured", "Expressive & Collaborative", "Direct & Practical").
   - personalitySummary: exactly 2 concise sentences analyzing observable work-style traits, professional interests, and likely team culture fit.
   - interviewApproachTip: 1 actionable tip for the recruiter on how to build rapport or a specific behavioral interview question tailored to this profile.

Avoid speculative assumptions, clinical claims, or psychological diagnoses.`;

      const interaction = await callGeminiWithProtections(
        () =>
          ai.interactions.create({
            model: MODEL_NAME,
            input: prompt,
            system_instruction:
              "You are an objective, ethical Senior HR Talent Analyst. Analyze the candidate's public digital footprint indicatively to assist interview preparation. Never fabricate facts, allegations, or clinical diagnoses. Always respond in crisp, professional English.",
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  overallSentiment: {
                    type: "string",
                    enum: ["Positive", "Neutral", "Needs Verification"]
                  },
                  summary: { type: "string" },
                  digitalSignals: { type: "array", items: { type: "string" } },
                  personalityInsight: {
                    type: "object",
                    properties: {
                      communicationStyle: { type: "string" },
                      personalitySummary: { type: "string" },
                      interviewApproachTip: { type: "string" }
                    },
                    required: [
                      "communicationStyle",
                      "personalitySummary",
                      "interviewApproachTip"
                    ]
                  }
                },
                required: [
                  "overallSentiment",
                  "summary",
                  "digitalSignals",
                  "personalityInsight"
                ]
              }
            }
          }),
        25000,
        1
      );

      const parsed = JSON.parse(interaction.output_text || "{}");
      if (
        parsed.overallSentiment === "Positive" ||
        parsed.overallSentiment === "Neutral" ||
        parsed.overallSentiment === "Needs Verification"
      ) {
        overallSentiment = parsed.overallSentiment;
      }
      if (typeof parsed.summary === "string" && parsed.summary.trim()) {
        summary = parsed.summary.trim();
      }
      if (Array.isArray(parsed.digitalSignals) && parsed.digitalSignals.length > 0) {
        digitalSignals = parsed.digitalSignals
          .map((s: unknown) => String(s).trim())
          .filter(Boolean)
          .slice(0, 4);
      }
      if (parsed.personalityInsight && typeof parsed.personalityInsight === "object") {
        const pi = parsed.personalityInsight;
        personalityInsight = {
          communicationStyle:
            typeof pi.communicationStyle === "string" && pi.communicationStyle.trim()
              ? pi.communicationStyle.trim()
              : fallback.personalityInsight.communicationStyle,
          personalitySummary:
            typeof pi.personalitySummary === "string" && pi.personalitySummary.trim()
              ? pi.personalitySummary.trim()
              : fallback.personalityInsight.personalitySummary,
          interviewApproachTip:
            typeof pi.interviewApproachTip === "string" && pi.interviewApproachTip.trim()
              ? pi.interviewApproachTip.trim()
              : fallback.personalityInsight.interviewApproachTip
        };
      }
    } catch (err: any) {
      console.warn("[Background Check] Gemini failed:", err?.message);
      notice = isRateLimitError(err)
        ? "AI rate limit reached temporarily — summary generated from verified public profile data."
        : "AI analysis temporarily unavailable — showing a baseline summary from public profile data.";
    }
  }

  return res.status(200).json({
    success: true,
    model: MODEL_NAME,
    result: {
      candidateName,
      checkedAt: new Date().toISOString(),
      overallSentiment,
      summary,
      digitalSignals,
      socialLinks: Array.from(linkMap.values()),
      personalityInsight,
      notice
    }
  });
}
