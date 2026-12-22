/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from "react";
import {
  ExternalLink,
  Copy,
  Check,
  Search,
  Sparkles,
  Loader2,
  Link2,
  MapPin,
  Briefcase
} from "lucide-react";
import { LinkedInProfile } from "../types";

export interface LinkedInXRayPanelProps {
  defaultRole?: string;
  onProfileAnalyzed: (profile: LinkedInProfile, notice?: string | null) => void;
  addToast: (msg: string, type?: "success" | "error" | "info") => void;
}

export function LinkedInXRayPanel({
  defaultRole = "",
  onProfileAnalyzed,
  addToast
}: LinkedInXRayPanelProps) {
  const [role, setRole] = useState(defaultRole || "HR Recruitment Specialist");
  const [location, setLocation] = useState("Jakarta");
  const [copiedQuery, setCopiedQuery] = useState(false);

  const [profileUrl, setProfileUrl] = useState("");
  const [bioText, setBioText] = useState("");
  const [targetRole, setTargetRole] = useState(defaultRole || "");
  const [analyzing, setAnalyzing] = useState(false);

  const dorkQuery = useMemo(() => {
    const parts = ["site:linkedin.com/in"];
    if (role.trim()) parts.push(`"${role.trim()}"`);
    if (location.trim()) parts.push(`"${location.trim()}"`);
    return parts.join(" ");
  }, [role, location]);

  const xRayUrl = useMemo(
    () => `https://www.google.com/search?q=${encodeURIComponent(dorkQuery)}`,
    [dorkQuery]
  );

  const handleCopyQuery = async () => {
    try {
      await navigator.clipboard.writeText(dorkQuery);
      setCopiedQuery(true);
      addToast("Search query copied.", "success");
      window.setTimeout(() => setCopiedQuery(false), 1800);
    } catch {
      addToast("Failed to copy query.", "error");
    }
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = profileUrl.trim();
    const trimmedBio = bioText.trim();

    if (!trimmedUrl || !/^https?:\/\//i.test(trimmedUrl)) {
      addToast("Please enter a valid profile URL starting with https://.", "error");
      return;
    }

    if (trimmedBio.length < 15) {
      addToast("Please paste the candidate's bio or headline (at least 15 characters).", "error");
      return;
    }

    setAnalyzing(true);
    try {
      const res = await fetch("/api/linkedin/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileUrl: trimmedUrl,
          bioText: trimmedBio,
          targetRole: (targetRole || role).trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.profile) {
        throw new Error(data.error || "Failed to analyze candidate profile.");
      }

      onProfileAnalyzed(data.profile, data.notice || null);
      addToast("Profile analyzed successfully.", "success");
      setProfileUrl("");
      setBioText("");
    } catch (err: any) {
      addToast(err?.message || "Failed to analyze profile.", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl surface-card p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
            <Search className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
            Live LinkedIn Search Launcher
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Open verified public LinkedIn profiles matching your exact role and location.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1.5 block">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-zinc-400" />
              Role
            </span>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g., Product Designer, React Developer"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-indigo-500/60"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-zinc-400" />
              Location
            </span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Jakarta, Singapore, Remote"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-indigo-500/60"
            />
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
          <code className="text-xs text-indigo-600 dark:text-indigo-300 font-mono truncate min-w-0" title={dorkQuery}>
            {dorkQuery}
          </code>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyQuery}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-200/80 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedQuery ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Query
                </>
              )}
            </button>
            <a
              href={xRayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View on LinkedIn
            </a>
          </div>
        </div>
      </div>

      <form onSubmit={handleAnalyzeSubmit} className="rounded-2xl surface-card p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-500 shrink-0" />
            Quick Profile Analyzer
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Paste a verified LinkedIn profile URL and bio to calculate a match score and outreach note.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1.5 block">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-zinc-400" />
              Profile URL *
            </span>
            <input
              type="url"
              required
              value={profileUrl}
              onChange={(e) => setProfileUrl(e.target.value)}
              placeholder="https://www.linkedin.com/in/candidate-name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-indigo-500/60"
            />
          </label>

          <label className="space-y-1.5 block">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
              Target Role (optional)
            </span>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder={role || "e.g., Senior HR Specialist"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-indigo-500/60"
            />
          </label>
        </div>

        <label className="space-y-1.5 block">
          <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
            Headline, About & Experience *
          </span>
          <textarea
            required
            rows={4}
            value={bioText}
            onChange={(e) => setBioText(e.target.value)}
            placeholder="Paste the candidate's public headline, summary, experience, and skills here..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-950 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-indigo-500/60 resize-y"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Analyze & Draft Note
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export default LinkedInXRayPanel;
