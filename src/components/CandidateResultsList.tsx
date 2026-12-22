/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from "react";
import {
  MessageCircle,
  Mail,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  Download,
  MapPin,
  Building2,
  Users,
  Filter,
  Info,
  Globe,
  ShieldCheck,
  Loader2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Brain,
  ArrowUpRight
} from "lucide-react";
import { LinkedInProfile, SocialBackgroundCheck } from "../types";

export interface GroundedSource {
  url: string;
  title?: string;
}

export interface CandidateResultsListProps {
  candidates: LinkedInProfile[];
  isLoading: boolean;
  hasSearched?: boolean;
  searchJobTitle?: string;
  sources?: GroundedSource[];
  xRayUrl?: string;
  notice?: string | null;
  addToast: (msg: string, type?: "success" | "error" | "info") => void;
}

function formatWhatsAppUrl(rawNumber: string, candidateName: string, jobTitle: string): string {
  let digits = rawNumber.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  }
  const roleText = jobTitle.trim() || "an exciting open role on our team";
  const intro = `Hi ${candidateName}, I came across your profile and would love to discuss our ${roleText} opportunity. Would you have a few minutes for a quick chat?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(intro)}`;
}

function formatMailtoUrl(email: string, candidateName: string, jobTitle: string): string {
  const roleText = jobTitle.trim() || "Career Opportunity";
  const subject = `Opportunity: ${roleText}`;
  const body = `Hi ${candidateName},\n\nI discovered your profile and think your background is a strong match for our ${roleText} role.\n\nWould you be open to a brief conversation to share more details?\n\nBest regards,`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (str.includes('"') || str.includes(",") || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getSafeProfileUrl(candidate: LinkedInProfile): string {
  return candidate.profileUrl || candidate.linkedinUrl || "#";
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getOutreachNote(candidate: LinkedInProfile, searchJobTitle: string): string {
  const candidateName = candidate.name || candidate.fullName || "there";
  const role = searchJobTitle.trim() || candidate.jobTitle || "an open position";
  const raw =
    candidate.outreachNote?.trim() ||
    `Hi ${candidateName}, your background stood out for our ${role} role. Would you be open to connecting for a quick chat?`;
  return raw.slice(0, 200);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "0";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textArea);
    return ok;
  } catch {
    return false;
  }
}

function ScoreRing({ score }: { score: number }) {
  const clamped = Math.max(0, Math.min(100, score));
  const strokeColor =
    clamped >= 80 ? "#10b981" : clamped >= 65 ? "#6366f1" : "#71717a";
  const textClass =
    clamped >= 80
      ? "text-emerald-600 dark:text-emerald-400"
      : clamped >= 65
      ? "text-indigo-600 dark:text-indigo-300"
      : "text-zinc-600 dark:text-zinc-300";
  const bgClass =
    clamped >= 80
      ? "bg-emerald-500/10 border-emerald-500/25"
      : clamped >= 65
      ? "bg-indigo-500/10 border-indigo-500/25"
      : "bg-zinc-500/10 border-zinc-500/25";
  const circumference = 2 * Math.PI * 10;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <span
      className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border text-xs font-semibold tabular-nums shrink-0 ${bgClass} ${textClass}`}
      title={`${clamped}% Match Score`}
    >
      <svg className="h-5 w-5 -rotate-90 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="2.4"
        />
        <circle
          cx="12"
          cy="12"
          r="10"
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </svg>
      <span>{clamped}%</span>
    </span>
  );
}

export function CandidateResultsList({
  candidates,
  isLoading,
  hasSearched = false,
  searchJobTitle = "",
  sources = [],
  xRayUrl = "",
  notice = null,
  addToast
}: CandidateResultsListProps) {
  const [onlyDirectContact, setOnlyDirectContact] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bgChecks, setBgChecks] = useState<Record<string, SocialBackgroundCheck>>({});
  const [bgLoadingId, setBgLoadingId] = useState<string | null>(null);
  const [expandedBgId, setExpandedBgId] = useState<string | null>(null);

  const handleBackgroundCheck = async (candidate: LinkedInProfile) => {
    const id = candidate.id;
    if (expandedBgId === id) {
      setExpandedBgId(null);
      return;
    }

    if (bgChecks[id]) {
      setExpandedBgId(id);
      return;
    }

    setExpandedBgId(id);
    setBgLoadingId(id);
    try {
      const res = await fetch("/api/linkedin/background-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: candidate.name || candidate.fullName,
          headline: candidate.headline || candidate.jobTitle,
          company: candidate.company || "",
          location: candidate.location || "",
          potentialReason: candidate.potentialReason || "",
          profileUrl: getSafeProfileUrl(candidate),
          portfolioUrl: candidate.portfolioUrl || null,
          twitterUrl: candidate.twitterUrl || null,
          twitterHandle: candidate.twitterHandle || null,
          githubUrl: candidate.githubUrl || null,
          skills: candidate.skills || [],
          sourcePlatform: candidate.sourcePlatform || ""
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.result) {
        throw new Error(data?.error || "Failed to run social & background check.");
      }

      setBgChecks((prev) => ({ ...prev, [id]: data.result as SocialBackgroundCheck }));
    } catch (err: any) {
      addToast(err?.message || "Unable to load social & background analysis.", "error");
      setExpandedBgId(null);
    } finally {
      setBgLoadingId(null);
    }
  };

  const getSentimentBadgeClass = (sentiment: SocialBackgroundCheck["overallSentiment"]) => {
    if (sentiment === "Positive") {
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30";
    }
    if (sentiment === "Needs Verification") {
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30";
    }
    return "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border border-zinc-500/30";
  };

  const getSocialPillTone = (platform: string) => {
    const p = platform.toLowerCase();
    if (p.includes("linkedin")) return "text-sky-600 dark:text-sky-400";
    if (p.includes("github")) return "text-zinc-800 dark:text-zinc-100";
    if (p.includes("instagram")) return "text-pink-600 dark:text-pink-400";
    if (p.includes("tiktok")) return "text-cyan-600 dark:text-cyan-300";
    if (p.includes("threads") || p === "x") return "text-zinc-700 dark:text-zinc-200";
    if (p.includes("portfolio")) return "text-indigo-600 dark:text-indigo-400";
    return "text-emerald-600 dark:text-emerald-400";
  };

  const filteredCandidates = useMemo(() => {
    if (!onlyDirectContact) return candidates;
    return candidates.filter((c) => {
      const hasWa = Boolean(c.whatsapp && c.whatsapp.trim() !== "");
      const hasEmail = Boolean(c.email && c.email.trim() !== "");
      return hasWa || hasEmail;
    });
  }, [candidates, onlyDirectContact]);

  const directContactCount = useMemo(
    () =>
      candidates.filter(
        (c) =>
          Boolean(c.whatsapp && c.whatsapp.trim() !== "") ||
          Boolean(c.email && c.email.trim() !== "")
      ).length,
    [candidates]
  );

  const handleCopyAndConnect = async (candidate: LinkedInProfile) => {
    const note = getOutreachNote(candidate, searchJobTitle);
    const profileUrl = getSafeProfileUrl(candidate);

    await copyTextToClipboard(note);
    setCopiedId(candidate.id);
    addToast("Outreach note copied!", "success");

    window.setTimeout(() => {
      setCopiedId((prev) => (prev === candidate.id ? null : prev));
    }, 2000);

    if (profileUrl && profileUrl !== "#") {
      window.open(profileUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleExportCsv = () => {
    if (candidates.length === 0) {
      addToast("No candidate results to export.", "info");
      return;
    }

    const headers = [
      "Candidate Name",
      "Match Score (%)",
      "Open to Work",
      "Headline / Role",
      "Company",
      "Location",
      "Email",
      "WhatsApp",
      "AI Match Insight",
      "Outreach Note",
      "Profile URL"
    ];

    const rows = candidates.map((c) => [
      c.name || c.fullName,
      typeof c.matchScore === "number" ? c.matchScore : "",
      c.isOpenToWork ? "Yes" : "No",
      c.headline || c.jobTitle,
      c.company || "",
      c.location || "",
      c.email || "",
      c.whatsapp || "",
      c.potentialReason || "",
      getOutreachNote(c, searchJobTitle),
      getSafeProfileUrl(c)
    ]);

    const csvContent =
      "\uFEFF" +
      [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.map(escapeCsvCell).join(","))].join(
        "\n"
      );

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.setAttribute("download", `talentai-candidates-${dateStamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addToast(`Exported ${candidates.length} candidates to CSV.`, "success");
  };

  // Loading Skeleton State
  if (isLoading) {
    return (
      <section aria-busy="true" aria-label="Loading candidate results" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800/80 animate-pulse">
          <div className="h-5 w-64 rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-9 w-36 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        </div>

        <div className="space-y-3.5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800/80 p-5 animate-pulse"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="flex-1 min-w-0 flex items-start gap-4">
                  <div className="h-12 w-12 rounded-2xl bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="h-5 w-44 rounded-md bg-zinc-200 dark:bg-zinc-800" />
                      <div className="h-5 w-24 rounded-full bg-emerald-500/15" />
                    </div>
                    <div className="h-4 w-64 max-w-full rounded bg-zinc-200/80 dark:bg-zinc-800/80" />
                    <div className="h-10 w-full rounded-xl bg-zinc-100 dark:bg-zinc-800/60" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 shrink-0 lg:w-80">
                  <div className="h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800 col-span-2" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!hasSearched && candidates.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      {/* Subtle Info Banner */}
      {notice && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/25 text-indigo-800 dark:text-indigo-200 text-xs"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Info className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5 sm:mt-0" />
            <p className="leading-relaxed">{notice}</p>
          </div>
          {xRayUrl && (
            <a
              href={xRayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/30 text-indigo-700 dark:text-indigo-100 font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              View on LinkedIn
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
            </a>
          )}
        </div>
      )}

      {/* Results Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-3.5 rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800/80 backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
            <Users className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
            <span>
              Candidate Results{" "}
              <span className="text-zinc-500 dark:text-zinc-400 font-normal font-mono text-xs tabular-nums">
                {filteredCandidates.length}/{candidates.length}
              </span>
            </span>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer select-none hover:text-zinc-950 dark:hover:text-white transition-colors">
            <input
              type="checkbox"
              checked={onlyDirectContact}
              onChange={(e) => setOnlyDirectContact(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-emerald-500 focus:ring-2 focus:ring-emerald-500/30 accent-emerald-500 cursor-pointer"
            />
            <span className="inline-flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              Direct Contact Only (Email/WA)
            </span>
            <span className="text-[11px] font-mono tabular-nums text-zinc-500">
              {directContactCount}
            </span>
          </label>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {xRayUrl && (
            <a
              href={xRayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/30 text-xs font-medium text-indigo-700 dark:text-indigo-200 transition-colors whitespace-nowrap shrink-0"
              title="Open live LinkedIn search results matching your role and location"
            >
              <span>View on LinkedIn</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
            </a>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={candidates.length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-xs font-medium text-zinc-800 dark:text-zinc-100 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Empty States */}
      {candidates.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800/80 p-12 text-center space-y-2.5">
          <div className="h-12 w-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/70 flex items-center justify-center mx-auto">
            <Users className="h-5 w-5 text-zinc-400" />
          </div>
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            No matching candidates yet
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
            Try refining your role keywords, broadening the location, or toggling off{" "}
            <span className="font-medium text-zinc-700 dark:text-zinc-200">Open to Work Only</span>.
          </p>
        </div>
      ) : filteredCandidates.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800/80 p-10 text-center space-y-3">
          <Filter className="h-8 w-8 text-zinc-400 dark:text-zinc-600 mx-auto" />
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            No candidates with direct contact info
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Clear the direct contact filter to view all {candidates.length} discovered profiles.
          </p>
          <button
            type="button"
            onClick={() => setOnlyDirectContact(false)}
            className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 text-xs font-medium cursor-pointer transition-colors"
          >
            Show All Candidates
          </button>
        </div>
      ) : (
        /* Elevated Asymmetric Candidate Cards */
        <div className="space-y-3.5">
          {filteredCandidates.map((candidate) => {
            const displayName = candidate.name || candidate.fullName || "Candidate";
            const headline = candidate.headline || candidate.jobTitle || "Professional";
            const matchScore =
              typeof candidate.matchScore === "number" ? Math.round(candidate.matchScore) : null;
            const profileUrl = getSafeProfileUrl(candidate);
            const hasValidProfileUrl = /^https?:\/\//i.test(profileUrl);
            const hasWhatsapp = Boolean(candidate.whatsapp && candidate.whatsapp.trim() !== "");
            const hasEmail = Boolean(candidate.email && candidate.email.trim() !== "");
            const potentialReason =
              candidate.potentialReason?.trim() ||
              `Profile aligns with requirements for ${searchJobTitle.trim() || candidate.jobTitle || "the target role"}.`;
            const isCopied = copiedId === candidate.id;
            const isExpanded = expandedBgId === candidate.id;
            const isCheckingBg = bgLoadingId === candidate.id;
            const bgData = bgChecks[candidate.id];

            return (
              <article
                key={candidate.id}
                className="group rounded-2xl bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800/80 hover:border-indigo-300 dark:hover:border-zinc-700 transition-all duration-200 p-5 shadow-xs hover:shadow-lg dark:hover:shadow-black/40"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                  {/* Left Column: Avatar/Initials, Name, Badges, Metadata, AI Match Insight */}
                  <div className="flex-1 min-w-0 flex items-start gap-4">
                    <div
                      className={`h-11 w-11 rounded-xl p-[1.5px] shrink-0 ${
                        candidate.isOpenToWork
                          ? "bg-gradient-to-br from-emerald-400 via-teal-500 to-indigo-500"
                          : "bg-gradient-to-br from-indigo-400/70 via-zinc-300 to-zinc-200 dark:from-indigo-500/70 dark:via-zinc-700 dark:to-zinc-800"
                      }`}
                    >
                      {candidate.avatarUrl ? (
                        <img
                          src={candidate.avatarUrl}
                          alt={displayName}
                          className="h-full w-full rounded-[10px] object-cover bg-zinc-100 dark:bg-zinc-900"
                        />
                      ) : (
                        <div className="h-full w-full rounded-[10px] bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center text-xs font-bold text-zinc-700 dark:text-zinc-200">
                          {getInitials(displayName)}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 truncate max-w-full">
                          {displayName}
                        </h3>
                        {candidate.isOpenToWork && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 text-[11px] font-semibold shrink-0">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
                            />
                            Open to Work
                          </span>
                        )}
                        {matchScore !== null && <ScoreRing score={matchScore} />}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                          {headline}
                        </span>
                        {candidate.company && !headline.includes(candidate.company) && (
                          <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                            <Building2 className="h-3 w-3 text-zinc-400 dark:text-zinc-500 shrink-0" />
                            {candidate.company}
                          </span>
                        )}
                        {candidate.location && (
                          <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                            <MapPin className="h-3 w-3 text-zinc-400 dark:text-zinc-500 shrink-0" />
                            {candidate.location}
                          </span>
                        )}
                      </div>

                      {/* Public verified links */}
                      {(candidate.portfolioUrl ||
                        candidate.twitterUrl ||
                        (candidate.githubUrl && candidate.sourcePlatform !== "github")) && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                          {candidate.portfolioUrl && (
                            <a
                              href={candidate.portfolioUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline truncate max-w-xs"
                            >
                              <Globe className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {candidate.portfolioUrl.replace(/^https?:\/\/(www\.)?/, "")}
                              </span>
                            </a>
                          )}
                          {candidate.twitterUrl && (
                            <a
                              href={candidate.twitterUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline"
                            >
                              {candidate.twitterHandle || "X"}
                            </a>
                          )}
                          {candidate.githubUrl && candidate.sourcePlatform !== "github" && (
                            <a
                              href={candidate.githubUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline"
                            >
                              GitHub
                            </a>
                          )}
                        </div>
                      )}

                      {/* AI Match Insight callout */}
                      <div
                        title={potentialReason}
                        className="flex items-start gap-2 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800/80 text-xs text-zinc-700 dark:text-zinc-300"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <p className="leading-relaxed line-clamp-2">{potentialReason}</p>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Tactile Action Grid */}
                  <div className="grid grid-cols-2 gap-2 lg:w-[320px] shrink-0">
                    {hasWhatsapp && (
                      <a
                        href={formatWhatsAppUrl(candidate.whatsapp!, displayName, searchJobTitle)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        WhatsApp
                      </a>
                    )}

                    {hasEmail && (
                      <a
                        href={formatMailtoUrl(candidate.email!, displayName, searchJobTitle)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700/80 text-zinc-900 dark:text-zinc-100 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        <Mail className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
                        Email
                      </a>
                    )}

                    {hasValidProfileUrl && (
                      <a
                        href={profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                        Profile
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyAndConnect(candidate)}
                      title={getOutreachNote(candidate, searchJobTitle)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        !hasWhatsapp && !hasEmail && !hasValidProfileUrl ? "col-span-2" : ""
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-200 shrink-0" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                          Copy Note & Connect
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleBackgroundCheck(candidate)}
                      className={`col-span-2 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                        isExpanded
                          ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-200"
                          : "bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-950/70 dark:hover:bg-zinc-800/90 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                      }`}
                    >
                      {isCheckingBg ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500 dark:text-indigo-400 shrink-0" />
                          Analyzing public footprint...
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
                          Social & Background Check
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                          )}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable Intelligence Drawer */}
                {isExpanded && (
                  <div className="mt-5 pt-5 border-t border-zinc-200 dark:border-zinc-800/80 space-y-4">
                    {isCheckingBg && !bgData ? (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-pulse">
                        <div className="h-36 rounded-xl bg-zinc-100 dark:bg-zinc-800/50" />
                        <div className="h-36 rounded-xl bg-zinc-100 dark:bg-zinc-800/50" />
                      </div>
                    ) : bgData ? (
                      <div className="space-y-4">
                        {bgData.notice && (
                          <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20 text-[11px] text-indigo-700 dark:text-indigo-200">
                            <Info className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5" />
                            <span>{bgData.notice}</span>
                          </div>
                        )}

                        {/* Social Profile Pills */}
                        {bgData.socialLinks.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                              Social & Public Footprint Links
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {bgData.socialLinks.map((lnk) => (
                                <a
                                  key={`${lnk.platform}-${lnk.url}`}
                                  href={lnk.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-950/80 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors"
                                >
                                  <span className={`font-semibold ${getSocialPillTone(lnk.platform)}`}>
                                    {lnk.platform}
                                  </span>
                                  {lnk.handle && (
                                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">
                                      {lnk.handle}
                                    </span>
                                  )}
                                  <ArrowUpRight className="h-3 w-3 text-zinc-400 shrink-0" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Two-Column Intelligence Cards */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {/* Digital Footprint Summary */}
                          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800/80 p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                                <ShieldCheck className="h-4 w-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                                Digital Footprint Summary
                              </h4>
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getSentimentBadgeClass(
                                  bgData.overallSentiment
                                )}`}
                              >
                                {bgData.overallSentiment}
                              </span>
                            </div>

                            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                              {bgData.summary}
                            </p>

                            {bgData.digitalSignals.length > 0 && (
                              <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400 pt-1 border-t border-zinc-200/80 dark:border-zinc-800/80">
                                {bgData.digitalSignals.map((sig, sIdx) => (
                                  <li key={sIdx} className="flex items-start gap-2 leading-snug">
                                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600 mt-1.5 shrink-0" />
                                    <span>{sig}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          {/* AI Personality & Culture Fit */}
                          <div className="rounded-xl bg-gradient-to-br from-indigo-50/90 to-white dark:from-indigo-500/10 dark:to-zinc-950/80 border border-indigo-200/80 dark:border-indigo-500/25 p-4 flex flex-col justify-between gap-3">
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-xs font-semibold text-indigo-950 dark:text-indigo-200 flex items-center gap-2">
                                  <Brain className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                  AI Personality & Culture Fit
                                </h4>
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200">
                                  {bgData.personalityInsight.communicationStyle}
                                </span>
                              </div>

                              <div className="space-y-1">
                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                  Work Style Summary
                                </span>
                                <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                                  {bgData.personalityInsight.personalitySummary}
                                </p>
                              </div>

                              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs text-amber-900 dark:text-amber-100">
                                <Lightbulb className="h-4 w-4 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                                <div className="space-y-0.5 min-w-0">
                                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                                    Interview Approach Tip
                                  </span>
                                  <p className="leading-relaxed">
                                    {bgData.personalityInsight.interviewApproachTip}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 italic pt-2 border-t border-indigo-200/60 dark:border-indigo-500/15">
                              Note: Indicative analysis based on public digital footprint to assist
                              interview approach; not a substitute for an official psychological
                              assessment.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Grounded Sources Footer */}
      {sources.length > 0 && (
        <div className="rounded-2xl bg-white/70 dark:bg-zinc-900/40 border border-zinc-200 dark:border-zinc-800/70 px-5 py-3.5 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mr-1">
            Verified Sources
          </span>
          {sources.slice(0, 10).map((src) => {
            let label = src.title?.trim();
            if (!label) {
              try {
                label = new URL(src.url).hostname.replace(/^www\./, "");
              } catch {
                label = src.url;
              }
            }
            return (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/70 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/70 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors max-w-xs truncate"
                title={src.url}
              >
                <span className="truncate">{label}</span>
                <ArrowUpRight className="h-3 w-3 text-emerald-500 dark:text-emerald-400 shrink-0" />
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default CandidateResultsList;
