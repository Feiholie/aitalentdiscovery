/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  History,
  Heart,
  User,
  Users,
  Briefcase,
  MapPin,
  ExternalLink,
  Copy,
  RefreshCw,
  Sun,
  Moon,
  LogOut,
  Sparkles,
  Grid,
  Clock,
  CheckCircle,
  AlertCircle,
  Mail,
  Phone,
  MessageCircle,
  ChevronRight,
  Info,
  Trash2,
  Loader2,
  X,
  ArrowUpRight,
  FileSearch
} from "lucide-react";
import {
  CandidateResult,
  SearchHistoryItem,
  FavoriteCandidate,
  DashboardStats,
  LinkedInProfile
} from "./types";
import { CandidateResultsList } from "./components/CandidateResultsList";
import { CVBulkAnalyzer } from "./components/CVBulkAnalyzer";

const QUICK_TRY_PRESETS = [
  { role: "HR Recruitment Specialist", location: "Jakarta" },
  { role: "Product Designer", location: "Singapore" },
  { role: "Full-Stack Engineer", location: "Remote" }
];

const CURATED_SUGGESTIONS = [
  { role: "Senior React Developer", location: "Jakarta" },
  { role: "HR Recruitment Specialist", location: "Bandung" },
  { role: "Product Manager", location: "Singapore" },
  { role: "UI/UX Designer", location: "Remote" },
  { role: "Digital Marketing Specialist", location: "Jakarta" },
  { role: "Backend Engineer Node.js Go", location: "Remote" },
  { role: "Data Analyst SQL Python", location: "Singapore" },
  { role: "Finance & Accounting Manager", location: "Jakarta" }
];

export default function App() {
  // Default to flagship deep dark aesthetic unless user explicitly opted into light mode
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("talentai_dark_mode");
    return saved === null ? true : saved === "true";
  });

  // Auth & Session state (sessionToken held strictly in memory)
  const [user, setUser] = useState<{
    id: string;
    email: string;
    name: string;
    isDemo?: boolean;
  } | null>(() => {
    const saved = localStorage.getItem("talentai_user");
    if (!saved) return null;
    try {
      const parsed = JSON.parse(saved);
      // Do not keep legacy personal email sessions auto-hydrated without token
      return parsed && typeof parsed.id === "string" ? parsed : null;
    } catch {
      return null;
    }
  });
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [autoLoginPending, setAutoLoginPending] = useState<boolean>(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginAccessCode, setLoginAccessCode] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  // Daily demo search quota state
  const [demoQuota, setDemoQuota] = useState<{
    used: number;
    limit: number;
    remaining: number;
    resetDate: string;
    isLimited: boolean;
  } | null>(null);

  // Active Navigation Tab: "dashboard" | "search" | "favorites" | "history" | "cv_bulk_screening"
  const [activeTab, setActiveTab] = useState<string>("dashboard");

  // Database Data States
  const [stats, setStats] = useState<DashboardStats>({
    totalSearches: 0,
    totalFavorites: 0,
    recentSearchesCount: 0,
    supportedConnectors: ["LinkedIn", "GitHub", "Dev.to", "Web"]
  });
  const [historyList, setHistoryList] = useState<SearchHistoryItem[]>([]);
  const [favoritesList, setFavoritesList] = useState<FavoriteCandidate[]>([]);

  // Candidate Search States
  const [searchPrompt, setSearchPrompt] = useState("");
  const [searchLocation, setSearchLocation] = useState("");
  const [openToWorkOnly, setOpenToWorkOnly] = useState(true);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [linkedInResults, setLinkedInResults] = useState<LinkedInProfile[]>([]);
  const [linkedInSources, setLinkedInSources] = useState<Array<{ url: string; title?: string }>>(
    []
  );
  const [linkedInXRayUrl, setLinkedInXRayUrl] = useState("");
  const [linkedInNotice, setLinkedInNotice] = useState<string | null>(null);
  const [linkedInLoading, setLinkedInLoading] = useState(false);
  const [linkedInHasSearched, setLinkedInHasSearched] = useState(false);
  const [linkedInError, setLinkedInError] = useState("");
  const searchContainerRef = React.useRef<HTMLDivElement>(null);

  // UI Detail Modal
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateResult | null>(null);

  // Toast Notifications
  const [toasts, setToasts] = useState<
    { id: string; message: string; type: "success" | "error" | "info" }[]
  >([]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("talentai_dark_mode", String(darkMode));
  }, [darkMode]);

  // Fetch dashboard data & remaining quota on login
  useEffect(() => {
    if (user) {
      fetchDashboardData();
      fetchQuotaStatus();
    }
  }, [user, sessionToken]);

  // URL Auto-Login support (?demo=true or ?key=ACCESS_CODE)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const demoFlag = params.get("demo");
    const urlKey = params.get("key");

    if (!demoFlag && !urlKey) return;

    // Clean query params immediately so access keys do not linger in the address bar
    const cleanUrl = `${window.location.pathname}${window.location.hash || ""}`;
    window.history.replaceState({}, document.title, cleanUrl);

    const runAutoLogin = async () => {
      setAutoLoginPending(true);
      const isDemoUrl = !urlKey && demoFlag?.toLowerCase() === "true";
      if (!urlKey && !isDemoUrl) {
        setAutoLoginPending(false);
        return;
      }

      try {
        const body = urlKey
          ? { accessCode: urlKey.trim() }
          : { isDemo: true, mode: "demo" };
        const res = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success && data.user) {
          setUser(data.user);
          setSessionToken(data.token || data.sessionToken || null);
          if (data.quota) setDemoQuota(data.quota);
          localStorage.setItem("talentai_user", JSON.stringify(data.user));
          setActiveTab("search");
          addToast(
            urlKey
              ? "Verified recruiter invite link — welcome in."
              : "Recruiter demo session activated.",
            "success"
          );
        } else if (isDemoUrl) {
          enterClientDemoWorkspace("Recruiter demo session activated.");
        } else {
          addToast(data.message || "Invite link could not be verified.", "error");
        }
      } catch {
        if (isDemoUrl) {
          enterClientDemoWorkspace("Recruiter demo session activated.");
        } else {
          addToast("Unable to verify recruiter access link.", "error");
        }
      } finally {
        setAutoLoginPending(false);
      }
    };

    runAutoLogin();
  }, []);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowAutocomplete(false);
        setActiveSuggestionIdx(-1);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const addToast = (message: string, type: "success" | "error" | "info" = "success") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const fetchQuotaStatus = async () => {
    try {
      const headers: Record<string, string> = {};
      if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
      const res = await fetch("/api/quota", { headers });
      if (res.ok) {
        const data = await res.json();
        if (data?.quota) setDemoQuota(data.quota);
      }
    } catch {
      // Non-blocking UI hint
    }
  };

  const fetchDashboardData = async () => {
    if (!user) return;
    try {
      const [historyRes, favsRes] = await Promise.all([
        fetch(`/api/history?userId=${user.id}`),
        fetch(`/api/favorites?userId=${user.id}`)
      ]);

      const historyData = historyRes.ok ? await historyRes.json() : [];
      const favsData = favsRes.ok ? await favsRes.json() : [];

      if (historyRes.ok) setHistoryList(historyData);
      if (favsRes.ok) setFavoritesList(favsData);

      setStats({
        totalSearches: Array.isArray(historyData) ? historyData.length : 0,
        totalFavorites: Array.isArray(favsData) ? favsData.length : 0,
        recentSearchesCount: Math.min(5, Array.isArray(historyData) ? historyData.length : 0),
        supportedConnectors: ["LinkedIn", "Reddit", "Twitter/X"]
      });
    } catch (err) {
      console.error("Error fetching data:", err);
      addToast("Unable to refresh dashboard metrics.", "error");
    }
  };

  const enterClientDemoWorkspace = (message = "Entered Recruiter Demo workspace.") => {
    const fallbackUser = {
      id: "u_demo",
      email: "demo@talentai.workspace",
      name: "Recruiter Guest",
      role: "recruiter",
      isDemo: true
    };
    setUser(fallbackUser);
    setSessionToken("demo-session-token");
    setDemoQuota((prev) =>
      prev || {
        used: 0,
        limit: 8,
        remaining: 8,
        resetDate: new Date().toISOString().slice(0, 10),
        isLimited: true
      }
    );
    localStorage.setItem("talentai_user", JSON.stringify(fallbackUser));
    addToast(message, "success");
    setActiveTab("search");
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDemo: true, mode: "demo" })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.user) {
        setUser(data.user);
        setSessionToken(data.token || data.sessionToken || "demo-session-token");
        if (data.quota) setDemoQuota(data.quota);
        localStorage.setItem("talentai_user", JSON.stringify(data.user));
        addToast("Entered Recruiter Demo workspace.", "success");
        setActiveTab("search");
      } else {
        enterClientDemoWorkspace();
      }
    } catch {
      enterClientDemoWorkspace();
    } finally {
      setDemoLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = loginAccessCode.trim();
    const trimmedEmail = loginEmail.trim();
    if (!trimmedCode) {
      addToast("Please enter your access code or password.", "error");
      return;
    }

    setLoginLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password: trimmedCode,
          accessCode: trimmedCode
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setUser(data.user);
        setSessionToken(data.token || data.sessionToken || null);
        if (data.quota) setDemoQuota(data.quota);
        localStorage.setItem("talentai_user", JSON.stringify(data.user));
        addToast(`Welcome back, ${data.user.name}.`, "success");
        setActiveTab("search");
      } else {
        addToast(data.message || "Invalid work email or access code.", "error");
      }
    } catch {
      addToast("Unable to reach the authentication server.", "error");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setSessionToken(null);
    setDemoQuota(null);
    localStorage.removeItem("talentai_user");
    addToast("Signed out successfully.", "info");
  };

  const toggleFavorite = async (candidate: CandidateResult) => {
    if (!user) return;
    const isFav = favoritesList.some((f) => f.candidateId === candidate.id);

    try {
      if (isFav) {
        const res = await fetch(`/api/favorites/${candidate.id}?userId=${user.id}`, {
          method: "DELETE"
        });
        if (res.ok) {
          setFavoritesList((prev) => prev.filter((f) => f.candidateId !== candidate.id));
          addToast("Removed from saved candidates.", "info");
        }
      } else {
        const res = await fetch("/api/favorites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.id, candidate })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setFavoritesList((prev) => [...prev, data.favorite]);
            addToast("Saved candidate to favorites.", "success");
          }
        }
      }
      fetchDashboardData();
    } catch {
      addToast("Failed to update favorite status.", "error");
    }
  };

  const deleteHistoryItem = async (id: string) => {
    try {
      const res = await fetch(`/api/history/${id}`, { method: "DELETE" });
      if (res.ok) {
        setHistoryList((prev) => prev.filter((h) => h.id !== id));
        addToast("Search log removed.", "info");
        fetchDashboardData();
      }
    } catch {
      addToast("Failed to delete search log.", "error");
    }
  };

  const buildLinkedInSearchLink = (role: string, location: string, openOnly: boolean) => {
    const parts = ["site:linkedin.com/in"];
    if (role.trim()) parts.push(`"${role.trim()}"`);
    if (location.trim()) parts.push(`"${location.trim()}"`);
    if (openOnly) {
      parts.push(
        '("Open to work" OR "Open to opportunities" OR "Seeking new" OR "Available for" OR "Mencari kerja" OR "Siap bekerja")'
      );
    }
    return `https://www.google.com/search?q=${encodeURIComponent(parts.join(" "))}`;
  };

  const handleLinkedInSearch = async (
    e?: React.FormEvent,
    overrideQuery?: string,
    overrideLocation?: string
  ) => {
    if (e) e.preventDefault();
    const activeRole = (overrideQuery ?? searchPrompt).trim();
    const activeLocation = (overrideLocation ?? searchLocation).trim();

    if (!activeRole) {
      addToast("Enter a target role or candidate profile first.", "error");
      return;
    }

    setShowAutocomplete(false);
    setActiveSuggestionIdx(-1);
    setLinkedInLoading(true);
    setLinkedInHasSearched(true);
    setLinkedInError("");
    setLinkedInNotice(null);
    setLinkedInXRayUrl("");
    setLinkedInSources([]);

    const clientXRayUrl = buildLinkedInSearchLink(activeRole, activeLocation, openToWorkOnly);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;

      const res = await fetch("/api/linkedin/search", {
        method: "POST",
        headers,
        body: JSON.stringify({
          jobTitle: activeRole,
          location: activeLocation,
          openToWorkOnly,
          userId: user?.id || "u_demo"
        })
      });

      const data = await res.json().catch(() => ({}));
      if (data?.quota) {
        setDemoQuota(data.quota);
      }

      if (res.status === 429 && data?.quotaExceeded) {
        setLinkedInResults([]);
        setLinkedInSources([]);
        setLinkedInXRayUrl(clientXRayUrl);
        setLinkedInNotice(
          data?.error ||
            "Daily demo search limit reached. Please return tomorrow when your quota resets."
        );
        setLinkedInError("");
        addToast("Daily demo search limit reached.", "info");
        return;
      }

      if (res.status === 429 || data?.rateLimited) {
        const profiles: LinkedInProfile[] = Array.isArray(data?.profiles) ? data.profiles : [];
        const sources: Array<{ url: string; title?: string }> = Array.isArray(data?.sources)
          ? data.sources
          : [];
        const noticeMsg =
          data?.fallbackNotice ||
          "Match scores were calculated locally because the temporary AI quota was reached.";
        setLinkedInResults(profiles);
        setLinkedInSources(sources);
        setLinkedInXRayUrl(data?.xRayUrl || clientXRayUrl);
        setLinkedInNotice(noticeMsg);
        setLinkedInError("");
        addToast(
          profiles.length > 0
            ? `Found ${profiles.length} matching candidates.`
            : "Temporary AI quota reached.",
          "info"
        );
        if (profiles.length > 0) fetchDashboardData();
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to fetch candidate results.");
      }

      const profiles: LinkedInProfile[] = Array.isArray(data.profiles) ? data.profiles : [];
      const sources: Array<{ url: string; title?: string }> = Array.isArray(data.sources)
        ? data.sources
        : [];
      setLinkedInResults(profiles);
      setLinkedInSources(sources);
      setLinkedInXRayUrl(data.xRayUrl || clientXRayUrl);
      setLinkedInNotice(data.fallbackNotice || null);

      if (profiles.length === 0) {
        addToast("No matching candidates found for this query.", "info");
      } else {
        addToast(`Found ${profiles.length} matching candidates.`, "success");
        fetchDashboardData();
      }
    } catch (err: any) {
      const msg = err?.message || "Could not connect to the candidate search server.";
      const isRateLimit = /429|resource_exhausted|quota|rate.?limit/i.test(msg);
      if (isRateLimit) {
        setLinkedInError("");
        setLinkedInXRayUrl(clientXRayUrl);
        setLinkedInNotice(
          "Search service is temporarily busy. Retry shortly or open LinkedIn results directly."
        );
        addToast("Search service is temporarily busy.", "info");
      } else {
        setLinkedInError(msg);
        setLinkedInNotice(null);
        setLinkedInXRayUrl(clientXRayUrl);
        addToast(msg, "error");
      }
      setLinkedInResults([]);
      setLinkedInSources([]);
    } finally {
      setLinkedInLoading(false);
    }
  };

  const runHistoryQuery = (query: string) => {
    setSearchPrompt(query);
    setSearchLocation("");
    setActiveTab("search");
    handleLinkedInSearch(undefined, query, "");
  };

  const runPresetSearch = (role: string, location: string) => {
    setSearchPrompt(role);
    setSearchLocation(location);
    handleLinkedInSearch(undefined, role, location);
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    addToast(`${label} copied to clipboard.`, "success");
  };

  const getContactDisplay = (candidate: CandidateResult) => {
    const contacts = [];
    if (candidate.email) contacts.push({ type: "Email", value: candidate.email, icon: Mail });
    if (candidate.phone) contacts.push({ type: "WhatsApp", value: candidate.phone, icon: Phone });
    if (candidate.telegram)
      contacts.push({ type: "Telegram", value: candidate.telegram, icon: MessageCircle });
    return contacts;
  };

  const suggestionItems = Array.from(
    new Map(
      [
        ...historyList.map((h) => ({
          label: h.query,
          role: h.query,
          location: "",
          isHistory: true
        })),
        ...CURATED_SUGGESTIONS.map((s) => ({
          label: `${s.role} · ${s.location}`,
          role: s.role,
          location: s.location,
          isHistory: false
        }))
      ].map((item) => [item.label.toLowerCase(), item])
    ).values()
  );

  const filteredSuggestions = searchPrompt.trim()
    ? suggestionItems.filter((item) =>
        item.label.toLowerCase().includes(searchPrompt.trim().toLowerCase())
      )
    : suggestionItems.slice(0, 6);

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: Grid },
    { id: "search", label: "Candidate Search", icon: Search },
    {
      id: "favorites",
      label: "Saved Favorites",
      icon: Heart,
      count: favoritesList.length
    },
    {
      id: "history",
      label: "Sourcing History",
      icon: History,
      count: historyList.length
    },
    { id: "cv_bulk_screening", label: "CV Screening & Rank", icon: FileSearch }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 ambient-canvas transition-colors duration-200">
      {/* Toast Notification Stack */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={`pointer-events-auto px-4 py-3 rounded-xl border backdrop-blur-md shadow-xl flex items-center gap-3 ${
                toast.type === "success"
                  ? "bg-white/95 border-emerald-200 text-emerald-900 dark:bg-zinc-900/95 dark:border-emerald-500/35 dark:text-emerald-200"
                  : toast.type === "error"
                  ? "bg-white/95 border-rose-200 text-rose-900 dark:bg-zinc-900/95 dark:border-rose-500/35 dark:text-rose-200"
                  : "bg-white/95 border-zinc-200 text-zinc-800 dark:bg-zinc-900/95 dark:border-zinc-700/80 dark:text-zinc-200"
              }`}
            >
              {toast.type === "success" && (
                <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
              )}
              {toast.type === "error" && (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
              )}
              {toast.type === "info" && (
                <Info className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" />
              )}
              <span className="text-xs font-medium leading-snug">{toast.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-[#09090B]/80 backdrop-blur-xl border-b border-zinc-200/80 dark:border-zinc-800/80 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 flex items-center justify-center text-white font-bold text-sm shadow-lg shadow-indigo-500/20 shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-[15px] font-semibold text-zinc-950 dark:text-white tracking-tight truncate">
                TalentAI Discovery
              </h1>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Talent Sourcing & Screening Workspace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              aria-label="Toggle color theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && (
              <div className="flex items-center gap-3 border-l border-zinc-200 dark:border-zinc-800 pl-3">
                <div className="hidden sm:block text-right leading-tight">
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                    {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-lg text-zinc-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!user ? (
        /* Protected Recruiter Sign In Screen */
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md rounded-2xl surface-card p-8 space-y-6"
          >
            <div className="text-center space-y-2.5">
              <div className="inline-flex h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-emerald-500 items-center justify-center text-white shadow-lg shadow-indigo-500/20 mb-1">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                Recruiter Sign In
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Discover Open to Work talent, analyze public footprints, and screen resumes in one
                workspace.
              </p>
            </div>

            {autoLoginPending ? (
              <div className="py-6 flex flex-col items-center justify-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-500 dark:text-indigo-400" />
                <span>Verifying your recruiter access link...</span>
              </div>
            ) : (
              <>
                {/* 1-Click Recruiter Demo Entry */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleDemoLogin}
                    disabled={demoLoading || loginLoading}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20 transition-all cursor-pointer disabled:opacity-60"
                  >
                    {demoLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Entering Demo Workspace...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 text-emerald-200" />
                        Enter Recruiter Demo (1-Click)
                      </>
                    )}
                  </button>
                  <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-400">
                    Instant access · Protected daily quota (8 live searches/day)
                  </p>
                </div>

                {/* Divider */}
                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
                  <span className="px-3 text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    or use access code
                  </span>
                  <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
                </div>

                {/* Standard Work Email / Access Code Form */}
                <form onSubmit={handleLogin} className="space-y-3.5">
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                      Work Email <span className="normal-case text-zinc-400">(optional for access code)</span>
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500/60 transition-all text-sm"
                        placeholder="you@company.com"
                        autoComplete="email"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                      Access Code / Password
                    </label>
                    <input
                      type="password"
                      required
                      value={loginAccessCode}
                      onChange={(e) => setLoginAccessCode(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500/60 transition-all text-sm"
                      placeholder="Enter recruiter access code"
                      autoComplete="current-password"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loginLoading || demoLoading}
                    className="w-full py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 font-medium rounded-xl transition-colors flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-50"
                  >
                    {loginLoading ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        Sign In
                        <ChevronRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </main>
      ) : (
        /* Authenticated SaaS Portal */
        <div className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 gap-7">
          {/* Sidebar Navigation */}
          <aside className="w-full lg:w-60 shrink-0">
            <nav className="p-2 rounded-2xl surface-card flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex-1 lg:flex-initial flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                        : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-zinc-100"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.count === "number" && (
                      <span
                        className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Main Workspace Area */}
          <main className="flex-1 min-w-0">
            {/* DASHBOARD */}
            {activeTab === "dashboard" && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-7"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                      Overview
                    </h2>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                      Track your active sourcing activity, saved prospects, and screening tools.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("search")}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors shadow-md shadow-indigo-600/20 cursor-pointer shrink-0"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Find Talent
                  </button>
                </div>

                {/* KPI Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl surface-card flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Total Searches
                      </p>
                      <h3 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-1.5 font-mono tabular-nums">
                        {stats.totalSearches}
                      </h3>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <Search className="h-5 w-5" />
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl surface-card flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Saved Candidates
                      </p>
                      <h3 className="text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white mt-1.5 font-mono tabular-nums">
                        {stats.totalFavorites}
                      </h3>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                      <Heart className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                {/* Preview Panels */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Favorites Preview */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                        <Heart className="h-4 w-4 text-emerald-500" />
                        Saved Candidates
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab("favorites")}
                        className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>

                    {favoritesList.length === 0 ? (
                      <div className="p-10 text-center rounded-2xl surface-card border-dashed">
                        <Heart className="h-7 w-7 text-zinc-300 dark:text-zinc-700 mx-auto mb-2" />
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          No saved candidates yet.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {favoritesList.slice(0, 3).map((fav) => (
                          <div
                            key={fav.id}
                            className="p-4 rounded-xl surface-card flex items-start justify-between gap-3 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                          >
                            <div className="min-w-0">
                              <h4 className="text-sm font-semibold text-zinc-950 dark:text-white truncate">
                                {fav.candidateData.name}
                              </h4>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                {fav.candidateData.jobTitle}
                              </p>
                              <div className="flex items-center gap-2 mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {fav.candidateData.location}
                                </span>
                                <span>·</span>
                                <span>{fav.candidateData.sourceName}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedCandidate(fav.candidateData)}
                              className="px-2.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium rounded-lg shrink-0 cursor-pointer transition-colors"
                            >
                              Details
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent History Preview */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                        <History className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
                        Recent Searches
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab("history")}
                        className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        View log
                      </button>
                    </div>

                    {historyList.length === 0 ? (
                      <div className="p-10 text-center rounded-2xl surface-card border-dashed">
                        <Search className="h-7 w-7 text-zinc-300 dark:text-zinc-700 mx-auto mb-2" />
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Your recent sourcing queries will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {historyList.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className="p-4 rounded-xl surface-card flex items-center justify-between gap-3 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-zinc-900 dark:text-zinc-100 text-sm truncate">
                                {item.query}
                              </p>
                              <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {new Date(item.searchedAt).toLocaleDateString()}
                                </span>
                                <span>·</span>
                                <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                                  {item.candidateCount} found
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => runHistoryQuery(item.query)}
                              className="p-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-indigo-600 dark:text-indigo-400 rounded-lg cursor-pointer transition-colors shrink-0"
                              title="Run search again"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* FLAGSHIP AI CANDIDATE SEARCH */}
            {activeTab === "search" && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                {/* Hero Header */}
                <div className="space-y-2 pt-1">
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                    Find Open to Work Talent
                  </h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-2xl">
                    Search by role and location to discover verified candidate profiles, analyze
                    their public footprint, and prepare tailored interview outreach.
                  </p>
                </div>

                {/* Unified Command Search Bar */}
                <div ref={searchContainerRef} className="relative z-20 space-y-3">
                  <form
                    onSubmit={handleLinkedInSearch}
                    className="command-bar-shell rounded-2xl bg-white dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 p-4 backdrop-blur-xl shadow-lg dark:shadow-black/40 space-y-3.5"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-[1.45fr_1fr_auto] gap-3">
                      {/* Segmented Input 1: Role / Target Profile */}
                      <div className="relative min-w-0">
                        <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                          Role / Target Profile
                        </label>
                        <div className="relative flex items-center">
                          <Briefcase className="h-4 w-4 text-zinc-400 ml-3.5 shrink-0 pointer-events-none absolute left-0" />
                          <input
                            type="text"
                            value={searchPrompt}
                            onFocus={() => setShowAutocomplete(true)}
                            onChange={(e) => {
                              setSearchPrompt(e.target.value);
                              setShowAutocomplete(true);
                              setActiveSuggestionIdx(-1);
                            }}
                            onKeyDown={(e) => {
                              if (!showAutocomplete || filteredSuggestions.length === 0) return;
                              if (e.key === "ArrowDown") {
                                e.preventDefault();
                                setActiveSuggestionIdx((prev) =>
                                  prev < filteredSuggestions.length - 1 ? prev + 1 : 0
                                );
                              } else if (e.key === "ArrowUp") {
                                e.preventDefault();
                                setActiveSuggestionIdx((prev) =>
                                  prev > 0 ? prev - 1 : filteredSuggestions.length - 1
                                );
                              } else if (e.key === "Escape") {
                                setShowAutocomplete(false);
                                setActiveSuggestionIdx(-1);
                              } else if (e.key === "Enter" && activeSuggestionIdx >= 0) {
                                e.preventDefault();
                                const picked = filteredSuggestions[activeSuggestionIdx];
                                setSearchPrompt(picked.role);
                                setSearchLocation(picked.location);
                                handleLinkedInSearch(undefined, picked.role, picked.location);
                              }
                            }}
                            placeholder="e.g., HR Recruitment Specialist, Product Designer"
                            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/90 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500/60 transition-colors"
                            autoComplete="off"
                          />
                          {searchPrompt && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchPrompt("");
                                setShowAutocomplete(true);
                                setActiveSuggestionIdx(-1);
                              }}
                              className="p-1 mr-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer absolute right-0"
                              aria-label="Clear role"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Autocomplete Suggestions */}
                        {showAutocomplete && filteredSuggestions.length > 0 && (
                          <div className="absolute left-0 right-0 mt-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden py-1.5 z-30">
                            <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                              Suggested Searches
                            </div>
                            {filteredSuggestions.map((item, idx) => {
                              const isActive = idx === activeSuggestionIdx;
                              return (
                                <button
                                  key={item.label}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setSearchPrompt(item.role);
                                    setSearchLocation(item.location);
                                    handleLinkedInSearch(undefined, item.role, item.location);
                                  }}
                                  onMouseEnter={() => setActiveSuggestionIdx(idx)}
                                  className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                    isActive
                                      ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white"
                                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80"
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    {item.isHistory ? (
                                      <Clock className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                                    ) : (
                                      <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                    )}
                                    <span className="truncate">{item.label}</span>
                                  </span>
                                  <span className="text-[10px] text-zinc-400 shrink-0">
                                    {item.isHistory ? "Recent" : "Preset"}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Segmented Input 2: Location */}
                      <div className="min-w-0">
                        <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                          Location
                        </label>
                        <div className="relative flex items-center">
                          <MapPin className="h-4 w-4 text-zinc-400 ml-3.5 shrink-0 pointer-events-none absolute left-0" />
                          <input
                            type="text"
                            value={searchLocation}
                            onChange={(e) => setSearchLocation(e.target.value)}
                            placeholder="e.g., Jakarta, Singapore, Remote"
                            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/90 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-indigo-500/60 transition-colors"
                            autoComplete="off"
                          />
                          {searchLocation && (
                            <button
                              type="button"
                              onClick={() => setSearchLocation("")}
                              className="p-1 mr-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer absolute right-0"
                              aria-label="Clear location"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Action Button */}
                      <div className="flex items-end">
                        <button
                          type="submit"
                          disabled={linkedInLoading}
                          className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 h-[42px] shadow-md shadow-indigo-600/25"
                        >
                          {linkedInLoading ? (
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
                    </div>

                    {/* Sleek Open to Work Only Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={openToWorkOnly}
                        onClick={() => setOpenToWorkOnly((prev) => !prev)}
                        className="inline-flex items-center gap-2.5 cursor-pointer select-none group"
                      >
                        <span
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                            openToWorkOnly
                              ? "bg-emerald-500"
                              : "bg-zinc-300 dark:bg-zinc-700"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              openToWorkOnly ? "translate-x-4.5" : "translate-x-1"
                            }`}
                          />
                        </span>
                        <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors">
                          Open to Work Only
                        </span>
                        {openToWorkOnly && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"
                            />
                            Prioritized
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-3">
                        {demoQuota?.isLimited && (
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium font-mono tabular-nums ${
                              demoQuota.remaining === 0
                                ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300"
                                : demoQuota.remaining <= 2
                                ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                                : "bg-zinc-100 dark:bg-zinc-800/80 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300"
                            }`}
                            title="Protects shared API quota on the recruiter demo workspace"
                          >
                            {demoQuota.remaining}/{demoQuota.limit} demo searches left today
                          </span>
                        )}
                      </div>
                    </div>
                  </form>

                  {/* 1-Click Quick-Try Suggestion Pills */}
                  <div className="flex flex-wrap items-center gap-2 px-1">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mr-1">
                      Quick try:
                    </span>
                    {QUICK_TRY_PRESETS.map((preset) => (
                      <button
                        key={`${preset.role}-${preset.location}`}
                        type="button"
                        onClick={() => runPresetSearch(preset.role, preset.location)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 hover:bg-white dark:bg-zinc-900/70 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-all cursor-pointer"
                      >
                        <span>{preset.role}</span>
                        <span className="text-zinc-400">·</span>
                        <span className="text-zinc-500 dark:text-zinc-400">{preset.location}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Error State */}
                {linkedInError && !linkedInLoading && (
                  <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold">Candidate search failed</p>
                      <p className="text-xs text-rose-700/80 dark:text-rose-200/80 mt-0.5">
                        {linkedInError}
                      </p>
                    </div>
                  </div>
                )}

                {/* Results List */}
                <CandidateResultsList
                  candidates={linkedInResults}
                  isLoading={linkedInLoading}
                  hasSearched={linkedInHasSearched}
                  searchJobTitle={searchPrompt}
                  sources={linkedInSources}
                  xRayUrl={linkedInXRayUrl}
                  notice={linkedInNotice}
                  addToast={addToast}
                />
              </motion.div>
            )}

            {/* SAVED FAVORITES */}
            {activeTab === "favorites" && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                    Saved Favorites
                  </h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                    Manage and reach out to candidates you pinned during sourcing.
                  </p>
                </div>

                {favoritesList.length === 0 ? (
                  <div className="py-16 text-center rounded-2xl surface-card">
                    <Heart className="h-10 w-10 text-zinc-300 dark:text-zinc-700 mx-auto mb-3" />
                    <h3 className="font-semibold text-zinc-900 dark:text-white text-sm">
                      No saved candidates yet
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Pin strong matches during sourcing to keep their details organized here.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("search")}
                      className="mt-5 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs rounded-xl cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Search className="h-3.5 w-3.5" />
                      Find Talent
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {favoritesList.map((fav) => {
                      const candidate = fav.candidateData;
                      const hasContact = candidate.email || candidate.phone || candidate.telegram;

                      return (
                        <div
                          key={fav.id}
                          className="rounded-2xl surface-card p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-all flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="font-semibold text-zinc-950 dark:text-white text-base truncate">
                                  {candidate.name}
                                </h4>
                                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 truncate mt-0.5">
                                  {candidate.jobTitle}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleFavorite(candidate)}
                                className="p-1.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 rounded-lg cursor-pointer hover:bg-rose-500/10 hover:border-rose-500/30 hover:text-rose-500 transition-colors"
                                title="Remove from favorites"
                              >
                                <Heart className="h-4 w-4 fill-current" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                                <MapPin className="h-3 w-3" />
                                {candidate.location}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-medium">
                                {candidate.sourceName}
                              </span>
                            </div>

                            <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-3 leading-relaxed">
                              {candidate.summary}
                            </p>

                            <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                                Public Contact
                              </p>
                              {hasContact ? (
                                <div className="space-y-1.5">
                                  {getContactDisplay(candidate).map((contact, i) => (
                                    <div
                                      key={i}
                                      className="flex items-center justify-between text-xs font-mono bg-zinc-50 dark:bg-zinc-950/70 px-2.5 py-1.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800"
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <contact.icon className="h-3 w-3 text-zinc-400 shrink-0" />
                                        <span className="text-zinc-700 dark:text-zinc-200 truncate select-all">
                                          {contact.value}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => copyToClipboard(contact.value || "", contact.type)}
                                        className="p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                                        title="Copy contact"
                                      >
                                        <Copy className="h-3 w-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-zinc-400 italic">
                                  No public contact details disclosed
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-3">
                            <span className="text-[11px] text-zinc-400">
                              Saved {new Date(fav.savedAt).toLocaleDateString()}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedCandidate(candidate)}
                                className="px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-lg cursor-pointer transition-colors"
                              >
                                Details
                              </button>
                              <a
                                href={candidate.sourceUrl}
                                target="_blank"
                                referrerPolicy="no-referrer"
                                rel="noopener noreferrer"
                                className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                Profile
                                <ArrowUpRight className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* SOURCING HISTORY */}
            {activeTab === "history" && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                    Sourcing History
                  </h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                    Review, re-run, or remove your previous candidate searches.
                  </p>
                </div>

                {historyList.length === 0 ? (
                  <div className="py-16 text-center rounded-2xl surface-card">
                    <History className="h-10 w-10 text-zinc-300 dark:text-zinc-700 mx-auto mb-3" />
                    <h3 className="font-semibold text-zinc-900 dark:text-white text-sm">
                      No sourcing history yet
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      Completed searches are logged here automatically for quick re-runs.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl surface-card overflow-hidden divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                    {historyList.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-zinc-900 dark:text-white text-sm truncate">
                              {item.query}
                            </p>
                            <span className="text-[11px] px-2 py-0.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono tabular-nums rounded-full">
                              {item.candidateCount} found
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5 items-center">
                            {item.keywords?.map((kw, i) => (
                              <span
                                key={i}
                                className="text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 px-2 py-0.5 rounded-md"
                              >
                                {kw}
                              </span>
                            ))}
                          </div>
                          <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {new Date(item.searchedAt).toLocaleString()}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => runHistoryQuery(item.query)}
                            className="px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-medium text-xs rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Re-run
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteHistoryItem(item.id)}
                            className="p-2 text-zinc-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg cursor-pointer transition-colors"
                            title="Delete log"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {/* BULK CV SCREENING & RANK */}
            {activeTab === "cv_bulk_screening" && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <CVBulkAnalyzer
                  userId={user?.id || ""}
                  addToast={addToast}
                  darkMode={darkMode}
                />
              </motion.div>
            )}
          </main>
        </div>
      )}

      {/* Minimal Footer */}
      <footer className="mt-auto py-5 border-t border-zinc-200/80 dark:border-zinc-800/70 text-center text-[11px] text-zinc-500 dark:text-zinc-500">
        <p>
          &copy; {new Date().getFullYear()} TalentAI Discovery. Built for compliant, real-data
          candidate sourcing and screening.
        </p>
      </footer>

      {/* Candidate Detail Modal */}
      <AnimatePresence>
        {selectedCandidate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedCandidate(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative w-full max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl p-6 overflow-y-auto max-h-[90vh] space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-xl font-semibold text-zinc-950 dark:text-white">
                    {selectedCandidate.name}
                  </h3>
                  <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">
                    {selectedCandidate.jobTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-3 text-[11px]">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                      <MapPin className="h-3 w-3" />
                      {selectedCandidate.location}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-medium">
                      {selectedCandidate.sourceName}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCandidate(null)}
                  className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-white rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Summary
                  </h4>
                  <div className="p-4 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                    <p className="text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap">
                      {selectedCandidate.summary}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Public Contact Information
                  </h4>
                  {selectedCandidate.email ||
                  selectedCandidate.phone ||
                  selectedCandidate.telegram ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {selectedCandidate.email && (
                        <div className="p-3 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2 min-w-0">
                            <Mail className="h-4 w-4 text-indigo-500 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[10px] font-medium text-zinc-400 uppercase">
                                Email
                              </p>
                              <p className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate select-all">
                                {selectedCandidate.email}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(selectedCandidate.email || "", "Email")}
                            className="p-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {selectedCandidate.phone && (
                        <div className="p-3 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2 min-w-0">
                            <Phone className="h-4 w-4 text-emerald-500 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[10px] font-medium text-zinc-400 uppercase">
                                WhatsApp / Phone
                              </p>
                              <p className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate select-all">
                                {selectedCandidate.phone}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              copyToClipboard(selectedCandidate.phone || "", "Phone/WhatsApp")
                            }
                            className="p-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {selectedCandidate.telegram && (
                        <div className="p-3 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2 min-w-0">
                            <MessageCircle className="h-4 w-4 text-sky-500 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[10px] font-medium text-zinc-400 uppercase">
                                Telegram
                              </p>
                              <p className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate select-all">
                                {selectedCandidate.telegram}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              copyToClipboard(selectedCandidate.telegram || "", "Telegram")
                            }
                            className="p-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl text-center">
                      <p className="text-xs text-zinc-500 italic">
                        No public contact information disclosed in this profile.
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <span>
                    Posted:{" "}
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {new Date(selectedCandidate.postedAt).toLocaleDateString()}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(selectedCandidate)}
                      className="px-3.5 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 rounded-xl font-medium cursor-pointer transition-colors text-xs inline-flex items-center gap-1.5"
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          favoritesList.some((f) => f.candidateId === selectedCandidate.id)
                            ? "fill-current"
                            : ""
                        }`}
                      />
                      {favoritesList.some((f) => f.candidateId === selectedCandidate.id)
                        ? "Saved"
                        : "Save Candidate"}
                    </button>
                    <a
                      href={selectedCandidate.sourceUrl}
                      target="_blank"
                      referrerPolicy="no-referrer"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      Open Profile
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
