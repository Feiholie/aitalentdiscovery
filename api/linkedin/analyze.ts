/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAIClient, callGeminiWithProtections } from "../services/gemini";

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

function extractEmailFromText(text: string): string | null {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0].trim() : null;
}

function extractPhoneFromText(text: string): string | null {
  const match = text.match(/(?:\+62|62|08)[\d\s-]{8,14}/);
  return match ? match[0].trim() : null;
}

function deriveNameFromUrlOrBio(profileUrl: string, bioText: string): string {
  // Try LinkedIn slug: linkedin.com/in/john-doe-123456
  const slugMatch = profileUrl.match(/linkedin\.com\/in\/([^/?#]+)/i);
  if (slugMatch?.[1]) {
    const cleaned = slugMatch[1]
      .replace(/-[0-9a-f]{6,}$/i, "")
      .replace(/-\d+$/, "")
      .split("-")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
    if (cleaned.length >= 2) return cleaned;
  }

  const firstLine = bioText
    .split(/\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 2 && l.length <= 45);
  if (firstLine) return firstLine;

  return "LinkedIn Candidate";
}

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const {
    profileUrl = "",
    bioText = "",
    targetRole = "",
    candidateName = ""
  } = req.body || {};

  const trimmedUrl = String(profileUrl || "").trim();
  const trimmedBio = String(bioText || "").trim();
  const trimmedRole = String(targetRole || "").trim();

  if (!trimmedUrl || !isValidHttpUrl(trimmedUrl)) {
    return res.status(400).json({
      success: false,
      error: "Please enter a valid profile URL starting with https://."
    });
  }

  if (!trimmedBio || trimmedBio.length < 15) {
    return res.status(400).json({
      success: false,
      error: "Please paste the candidate's bio, headline, or experience summary (at least 15 characters)."
    });
  }

  const fallbackName = String(candidateName || "").trim() || deriveNameFromUrlOrBio(trimmedUrl, trimmedBio);
  const realEmail = extractEmailFromText(trimmedBio);
  const realPhone = extractPhoneFromText(trimmedBio);

  // Deterministic baseline strictly from pasted bio & target role
  const roleTokens = trimmedRole
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2);
  const bioLower = trimmedBio.toLowerCase();
  const matchedTokens = roleTokens.filter((t) => bioLower.includes(t));
  const baselineScore =
    roleTokens.length > 0
      ? Math.min(95, Math.max(45, 52 + Math.round((matchedTokens.length / roleTokens.length) * 40)))
      : 72;

  let name = fallbackName;
  let headline = trimmedBio.split(/\n/)[0].trim().slice(0, 110);
  let company = "";
  let location = "";
  let skills: string[] = matchedTokens.slice(0, 5);
  let matchScore = baselineScore;
  let potentialReason =
    roleTokens.length > 0
      ? `Matched ${matchedTokens.length}/${roleTokens.length} target keywords (${matchedTokens.join(", ") || "manual review recommended"}) from the provided bio.`
      : `Profile summary analyzed locally from the provided bio text.`;
  let outreachNote = `Hi ${name}, I came across your profile and would love to connect regarding ${trimmedRole || "upcoming opportunities"} on our team. Open to a quick chat?`.slice(0, 199);
  let rateLimited = false;
  let notice: string | null = null;

  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = getAIClient();
      const prompt = `Verified Profile URL: ${trimmedUrl}
Target Role / Criteria: ${trimmedRole || "(not specified)"}
Name (if known): ${String(candidateName || "").trim() || "(extract only if clearly written in the bio/URL, never fabricate)"}

Real Bio / Experience Text Pasted by Recruiter:
"""
${trimmedBio.slice(0, 4000)}
"""

Analyze the real profile text above in crisp, professional English. Never invent facts, companies, contacts, or experience that are not present.`;

      const interaction = await callGeminiWithProtections(
        () =>
          ai.interactions.create({
            model: MODEL_NAME,
            input: prompt,
            system_instruction:
              "You are a Senior HR Recruiter. Analyze the real profile text pasted by the user. Return JSON with name (only from text/URL), headline, company (empty if absent), location (empty if absent), skills, matchScore (0-100), potentialReason (1 concise English sentence), and outreachNote (personalized English connection note, max 200 characters).",
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  headline: { type: "string" },
                  company: { type: "string" },
                  location: { type: "string" },
                  skills: { type: "array", items: { type: "string" } },
                  matchScore: { type: "integer" },
                  potentialReason: { type: "string" },
                  outreachNote: { type: "string" }
                },
                required: ["matchScore", "potentialReason", "outreachNote"]
              }
            }
          }),
        25000,
        1
      );

      const parsed = JSON.parse(interaction.output_text || "{}");
      if (typeof parsed.name === "string" && parsed.name.trim()) name = parsed.name.trim();
      if (typeof parsed.headline === "string" && parsed.headline.trim()) headline = parsed.headline.trim();
      if (typeof parsed.company === "string") company = parsed.company.trim();
      if (typeof parsed.location === "string") location = parsed.location.trim();
      if (Array.isArray(parsed.skills)) {
        skills = parsed.skills.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 6);
      }
      if (typeof parsed.matchScore === "number") {
        matchScore = Math.max(0, Math.min(100, Math.round(parsed.matchScore)));
      }
      if (typeof parsed.potentialReason === "string" && parsed.potentialReason.trim()) {
        potentialReason = parsed.potentialReason.trim();
      }
      if (typeof parsed.outreachNote === "string" && parsed.outreachNote.trim()) {
        outreachNote = parsed.outreachNote.trim().slice(0, 199);
      }
    } catch (err: any) {
      console.warn("[Quick Profile Analyzer] Gemini failed:", err?.message);
      if (isRateLimitError(err)) {
        rateLimited = true;
        notice =
          "AI rate limit reached (429). Score was calculated locally from the provided bio keywords.";
      } else {
        notice =
          "AI analysis is temporarily unavailable. Baseline score was calculated from the provided bio text.";
      }
    }
  }

  const profile = {
    id: `lnk_${Date.now()}`,
    fullName: name,
    name,
    jobTitle: headline,
    headline,
    location,
    company,
    experience: "",
    skills,
    linkedinUrl: trimmedUrl,
    profileUrl: trimmedUrl,
    email: realEmail,
    phone: realPhone,
    whatsapp: realPhone,
    portfolioUrl: null,
    twitterUrl: null,
    twitterHandle: null,
    githubUrl: null,
    avatarUrl: null,
    sourcePlatform: "linkedin" as const,
    isLiveSource: true,
    matchScore,
    potentialReason,
    outreachNote,
    sourcedAt: new Date().toISOString()
  };

  return res.status(200).json({
    success: true,
    rateLimited,
    notice,
    profile
  });
}
