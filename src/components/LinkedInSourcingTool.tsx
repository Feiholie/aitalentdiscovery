/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Search, Loader2, AlertCircle, X, Sparkles } from "lucide-react";
import { LinkedInProfile } from "../types";
import { CandidateResultsList } from "./CandidateResultsList";

interface LinkedInSourcingToolProps {
  userId: string;
  addToast: (msg: string, type?: "success" | "error" | "info") => void;
  darkMode: boolean;
}

export default function LinkedInSourcingTool({
  addToast
}: LinkedInSourcingToolProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeJobTitle, setActiveJobTitle] = useState("");
  const [searchResults, setSearchResults] = useState<LinkedInProfile[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();

    if (!trimmed) {
      addToast("Please enter a target role, skill, or location first.", "error");
      return;
    }

    setIsSearching(true);
    setHasSearched(true);
    setSearchError(null);
    setActiveJobTitle(trimmed);

    try {
      const response = await fetch("/api/linkedin/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobTitle: trimmed,
          skills: "",
          location: "",
          openToWorkOnly: true
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to fetch candidate results.");
      }

      const profiles: LinkedInProfile[] = Array.isArray(data.profiles) ? data.profiles : [];
      setSearchResults(profiles);
      addToast(`Found ${profiles.length} matching candidates.`, "success");
    } catch (err: any) {
      const message = err?.message || "Could not connect to the candidate search server.";
      setSearchError(message);
      setSearchResults([]);
      addToast(message, "error");
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-500 dark:text-indigo-400" />
          Candidate Search
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Discover matching candidates with fit scores, AI insights, and direct outreach options.
        </p>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="command-bar-shell p-2 rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 shadow-lg"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 flex items-center min-w-0">
            <Search className="h-4 w-4 text-zinc-400 absolute left-3.5 pointer-events-none shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search candidates, e.g., "Product Designer Singapore" or "React Engineer"...'
              aria-label="Search candidates"
              className="w-full pl-10 pr-9 py-2.5 bg-transparent text-sm text-zinc-950 dark:text-white placeholder-zinc-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 absolute right-2 cursor-pointer transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isSearching}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            {isSearching ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Find Talent
              </>
            )}
          </button>
        </div>
      </form>

      {searchError && !isSearching && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">Candidate search failed</p>
            <p className="text-xs opacity-85 mt-0.5">{searchError}</p>
          </div>
        </div>
      )}

      <CandidateResultsList
        candidates={searchResults}
        isLoading={isSearching}
        hasSearched={hasSearched}
        searchJobTitle={activeJobTitle}
        addToast={addToast}
      />
    </div>
  );
}
