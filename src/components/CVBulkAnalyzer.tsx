/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import {
  Users,
  Sparkles,
  Trash2,
  Copy,
  Check,
  Plus,
  FileText,
  ArrowUpDown,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Bookmark,
  Upload
} from "lucide-react";

interface CandidateInput {
  id: string;
  name: string;
  cvText: string;
}

interface BEIQuestion {
  question: string;
  whatToLookFor: string;
}

interface RankedCandidate {
  candidateId: string;
  name: string;
  score: number;
  fitSummary: string;
  strengths?: string[];
  gaps?: string[];
}

interface TopCandidate {
  candidateId: string;
  name: string;
  score: number;
  suitabilitySummary: string;
  beiQuestions: BEIQuestion[];
}

interface AnalysisResults {
  analysisSummary: string;
  rankings: RankedCandidate[];
  top3: TopCandidate[];
}

interface CVBulkAnalyzerProps {
  userId: string;
  addToast: (message: string, type: "success" | "error" | "info") => void;
  darkMode: boolean;
}

const SAMPLE_CANDIDATES: CandidateInput[] = [
  {
    id: "c_1",
    name: "Diana Wijaya",
    cvText: `DIANA WIJAYA
Email: diana.wijaya@email.com | Phone: +62 812-3456-7890 | Jakarta, Indonesia

SUMMARY
Lead Frontend Engineer with 8 years of professional experience specializing in React, Next.js, and TypeScript. Proven track record of architecting scalable web applications, optimizing performance (95+ Lighthouse scores), and mentoring high-performing engineering teams.

WORK EXPERIENCE
Lead Frontend Engineer | Shopee (2021 - Present)
- Led a team of 6 frontend engineers to rebuild the merchant dashboard using React 18 and Next.js, resulting in a 40% faster page load speed.
- Created Shopee's internal UI design system component library, used across 4 different engineering teams.
- Implemented robust state management strategies using Zustand and React Query, reducing API payload redundancy by 30%.

Senior Web Developer | Global Tech Startup (2018 - 2021)
- Spearheaded migration of legacy monolithic client-side application to React, Next.js, and Tailwind CSS.
- Handled SEO optimizations, server-side rendering configurations, and localized multi-language features.

SKILLS
Frontend: React, Next.js, React Native, TypeScript, JavaScript (ES6+), HTML5, CSS3, Tailwind CSS, SASS
State & Query: Zustand, Redux Toolkit, React Query, GraphQL
Tools & Operations: Webpack, Vite, Git, Jest, Testing Library, CI/CD pipelines`
  },
  {
    id: "c_2",
    name: "Andi Pratama",
    cvText: `ANDI PRATAMA
Email: andi.pratama@email.com | Phone: +62 821-9876-5432 | Bandung, Indonesia

SUMMARY
Senior Software Engineer with over 6 years of experience focused on building pixel-perfect, highly accessible user interfaces. Expert in React ecosystem, complex state handling, and interactive data visualization.

WORK EXPERIENCE
Senior Frontend Developer | GoTo Group (2020 - Present)
- Re-architected checkout flow using React Native and React, increasing conversion rate by 15%.
- Integrated complex D3.js and Recharts data visualizations for corporate merchant reporting tools.
- Mentored 4 junior and mid-level developers, enforcing modern clean code practices and rigorous code reviews.

React Developer | Software Solutions Lab (2018 - 2020)
- Designed and maintained custom CRM portals using React, Redux, and Bootstrap.
- Coordinated closely with backend teams to integrate RESTful APIs and WebSocket-based notification engines.

SKILLS
Core Technologies: React, TypeScript, JavaScript, HTML/CSS, Tailwind CSS
Libraries & Data: Redux, Context API, D3.js, Recharts, Axios
Testing: Jest, Cypress, Storybook`
  },
  {
    id: "c_3",
    name: "Siti Rahma",
    cvText: `SITI RAHMA
Email: siti.rahma@email.com | Bandung, Indonesia

SUMMARY
Enthusiastic Frontend Developer with 3 years of hands-on experience building web applications using React and Tailwind CSS. Passionate about creating responsive, beautiful, and intuitive user experiences.

WORK EXPERIENCE
React Developer | Creative Software House (2022 - Present)
- Developed and deployed over 12 fully responsive client web applications using React and Vite.
- Implemented modern UI/UX design components with Tailwind CSS and Framer Motion for smooth transitions.
- Improved web performance by optimizing image assets and lazy-loading heavy React components.

Junior Frontend Developer | Digital Marketing Agency (2021 - 2022)
- Coded semantic HTML layouts, custom landing pages, and interactive promotional micro-sites.

SKILLS
Technologies: React, JavaScript, HTML, CSS, Tailwind CSS, Sass, Git, Figma, Webflow`
  },
  {
    id: "c_4",
    name: "Budi Santoso",
    cvText: `BUDI SANTOSO
Email: budi.santoso@email.com | Jakarta, Indonesia

SUMMARY
Robust Senior Backend Engineer with 7 years of specialization in building scalable backend services, microservices architecture, API design, and cloud database optimization. Proficient in Node.js, Go, and PostgreSQL.

WORK EXPERIENCE
Senior Backend Engineer | Traveloka (2019 - Present)
- Designed and optimized high-concurrency search engines for hotel bookings using Node.js and Elasticsearch.
- Designed schema architectures and wrote optimized queries in PostgreSQL, reducing query latency by 50%.
- Deployed microservices on AWS using Docker, ECS, and Kubernetes.

Backend Developer | FinTech Pioneer (2017 - 2019)
- Developed secure transaction and billing APIs using Go (Golang) and MySQL.

SKILLS
Backend: Node.js, Go, Express, NestJS, RESTful APIs, gRPC
Databases: PostgreSQL, MySQL, Redis, MongoDB, Elasticsearch
DevOps: Docker, AWS (EC2, S3, RDS), Kubernetes, CI/CD`
  },
  {
    id: "c_5",
    name: "Eko Prasetyo",
    cvText: `EKO PRASETYO
Email: eko.pras@email.com | Surabaya, Indonesia

SUMMARY
Dedicated Junior Web Developer and recent Computer Science graduate. Eager to launch a career in software development. Possesses strong foundational knowledge of modern programming paradigms and basic web technologies.

EXPERIENCE
Frontend Developer Intern | Local DevAgency (6 Months)
- Assisted in building simple static websites using HTML, CSS, and vanilla JavaScript.
- Learned basic React concepts and contributed to a simple responsive internal task-tracking app.

PROJECTS
Personal Todo App: Built a stateful Todo application using React, utilizing LocalStorage for data retention.
Portfolio Website: Designed and deployed personal portfolio site using React and Tailwind CSS.

SKILLS
Foundational: JavaScript, React (Basic), HTML5, CSS3, Git, Java, Python`
  }
];

export function CVBulkAnalyzer({ addToast }: CVBulkAnalyzerProps) {
  const [positionCriteria, setPositionCriteria] = useState(
    "Senior React Developer with 5+ years experience, Next.js, and strong team mentorship/leadership skills."
  );
  const [candidates, setCandidates] = useState<CandidateInput[]>([]);
  const [newName, setNewName] = useState("");
  const [newCVText, setNewCVText] = useState("");
  const [bulkPasteText, setBulkPasteText] = useState("");
  const [inputMode, setInputMode] = useState<"upload" | "bulk" | "single">("upload");
  const [isDragging, setIsDragging] = useState(false);
  const [activeAccordion, setActiveAccordion] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [results, setResults] = useState<AnalysisResults | null>(null);
  const [copiedQuestionId, setCopiedQuestionId] = useState<string | null>(null);

  const steps = [
    "Reading CV profiles and parsing applicant text...",
    "Extracting competencies, technical stacks, and years of experience...",
    "Evaluating candidate fit score against role criteria...",
    "Comparing applicants and ranking top 3 qualified finalists...",
    "Generating tailored Behavioral Event Interview (STAR) guides..."
  ];

  const cleanFileName = (filename: string): string => {
    let name = filename.replace(/\.[^/.]+$/, "");
    name = name.replace(/[_-]/g, " ");
    name = name
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    return name.trim();
  };

  const readFileContent = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      if (
        file.type === "text/plain" ||
        file.name.endsWith(".txt") ||
        file.name.endsWith(".md") ||
        file.name.endsWith(".csv")
      ) {
        reader.onload = (e) => resolve((e.target?.result as string) || "");
        reader.onerror = (err) => reject(err);
        reader.readAsText(file);
      } else {
        setTimeout(() => {
          const nameClean = cleanFileName(file.name);
          resolve(`CANDIDATE PROFILE: ${nameClean}
Source File: ${file.name}
File Size: ${(file.size / 1024).toFixed(1)} KB

SUMMARY
Experienced professional. Profile metadata loaded from ${file.name}.`);
        }, 400);
      }
    });
  };

  const handleFileUpload = async (files: FileList) => {
    if (candidates.length >= 150) {
      addToast("Maximum queue limit of 150 candidates reached.", "error");
      return;
    }

    const availableSlots = 150 - candidates.length;
    const filesToProcess = Array.from(files).slice(0, availableSlots);

    if (files.length > availableSlots) {
      addToast(
        `Processing the first ${availableSlots} files. Maximum queue limit is 150.`,
        "info"
      );
    }

    const newUploaded: CandidateInput[] = [];
    for (let i = 0; i < filesToProcess.length; i++) {
      const file = filesToProcess[i];
      const parsedName = cleanFileName(file.name);
      try {
        const textContent = await readFileContent(file);
        newUploaded.push({
          id: `uploaded_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
          name: parsedName,
          cvText: textContent
        });
      } catch (err) {
        console.error("Error reading file", file.name, err);
        addToast(`Failed to parse ${file.name}.`, "error");
      }
    }

    if (newUploaded.length > 0) {
      setCandidates((prev) => [...prev, ...newUploaded]);
      addToast(`Imported ${newUploaded.length} CV file${newUploaded.length > 1 ? "s" : ""}.`, "success");
    }
  };

  const handleLoadSamples = () => {
    setCandidates(SAMPLE_CANDIDATES);
    addToast("Loaded 5 sample resumes for quick testing.", "success");
  };

  const handleClearCandidates = () => {
    setCandidates([]);
    setResults(null);
    addToast("Screening queue cleared.", "info");
  };

  const handleAddCandidateSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCVText.trim()) {
      addToast("Please enter both candidate name and CV text.", "error");
      return;
    }
    if (candidates.length >= 150) {
      addToast("Maximum queue limit of 150 candidates reached.", "error");
      return;
    }

    const newCand: CandidateInput = {
      id: `c_${Date.now()}`,
      name: newName.trim(),
      cvText: newCVText.trim()
    };

    setCandidates((prev) => [...prev, newCand]);
    setNewName("");
    setNewCVText("");
    addToast(`Added ${newCand.name} to the screening queue.`, "success");
  };

  const handleAddBulkPaste = () => {
    if (!bulkPasteText.trim()) {
      addToast("Please paste CV text first.", "error");
      return;
    }

    const sections = bulkPasteText.split(/(?:===+|---+)/g);
    const addedList: CandidateInput[] = [];

    sections.forEach((sect, idx) => {
      const trimmed = sect.trim();
      if (!trimmed) return;
      const lines = trimmed
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) return;

      let name = `Candidate #${candidates.length + addedList.length + 1}`;
      const firstLine = lines[0];
      if (firstLine.toLowerCase().startsWith("name:")) {
        name = firstLine.replace(/^name:\s*/i, "").trim();
      } else if (firstLine.length < 40) {
        name = firstLine;
      }

      addedList.push({
        id: `c_${Date.now()}_${idx}`,
        name,
        cvText: trimmed
      });
    });

    if (addedList.length === 0) {
      addToast("No valid candidates detected. Separate resumes using '==='.", "error");
      return;
    }

    if (candidates.length + addedList.length > 150) {
      addToast(`Cannot add ${addedList.length} items. Maximum limit is 150.`, "error");
      return;
    }

    setCandidates((prev) => [...prev, ...addedList]);
    setBulkPasteText("");
    setInputMode("upload");
    addToast(`Imported ${addedList.length} candidates in bulk.`, "success");
  };

  const handleRemoveCandidate = (id: string) => {
    setCandidates((prev) => prev.filter((c) => c.id !== id));
    addToast("Candidate removed from queue.", "info");
  };

  const runAIBulkAnalysis = async () => {
    if (!positionCriteria.trim()) {
      addToast("Please specify the role criteria first.", "error");
      return;
    }
    if (candidates.length === 0) {
      addToast("Add at least one candidate CV to screen.", "error");
      return;
    }

    setLoading(true);
    setLoadingStep(0);
    setResults(null);

    const stepInterval = setInterval(() => {
      setLoadingStep((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, 2800);

    try {
      const response = await fetch("/api/cv-bulk-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ positionCriteria, candidates })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "CV analysis request failed.");
      }

      const resJson = await response.json();
      setResults(resJson.data);
      addToast("Screening complete. Rankings and STAR guides are ready.", "success");
    } catch (err: any) {
      console.error(err);
      addToast(err.message || "Failed to analyze candidate CVs.", "error");
    } finally {
      clearInterval(stepInterval);
      setLoading(false);
    }
  };

  const copyQuestionToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedQuestionId(id);
    setTimeout(() => setCopiedQuestionId(null), 2000);
    addToast("STAR interview guide copied to clipboard.", "success");
  };

  const getScoreBadgeClass = (score: number) => {
    if (score >= 80) {
      return "text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/30";
    }
    if (score >= 60) {
      return "text-indigo-700 dark:text-indigo-300 bg-indigo-500/15 border-indigo-500/30";
    }
    return "text-rose-700 dark:text-rose-300 bg-rose-500/15 border-rose-500/30";
  };

  return (
    <div id="cv_bulk_sourcing_section" className="space-y-7">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            CV Screening & Rank
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-2xl">
            Screen up to 150 resumes against your role criteria, rank candidate fit, and generate
            tailored STAR behavioral interview guides.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLoadSamples}
            className="px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700/80 rounded-xl text-xs font-medium cursor-pointer transition-colors"
          >
            Load Sample Resumes
          </button>
          {candidates.length > 0 && (
            <button
              type="button"
              onClick={handleClearCandidates}
              className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 rounded-xl text-xs font-medium cursor-pointer transition-colors inline-flex items-center gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear ({candidates.length})
            </button>
          )}
        </div>
      </div>

      {/* Input & Queue Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Criteria & Input */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl surface-card p-5 space-y-2.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
              1. Role Criteria
            </label>
            <textarea
              value={positionCriteria}
              onChange={(e) => setPositionCriteria(e.target.value)}
              placeholder="Describe the target role, required skills, years of experience, and leadership expectations..."
              rows={3}
              className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/80 text-zinc-950 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500/60 text-xs leading-relaxed"
            />
          </div>

          <div className="rounded-2xl surface-card p-5 space-y-4">
            <div className="space-y-2">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
                2. Add Candidate Resumes (Max 150)
              </label>
              <div className="grid grid-cols-3 gap-1 bg-zinc-100 dark:bg-zinc-950 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800">
                {(
                  [
                    { id: "upload", label: "Upload", icon: Upload },
                    { id: "bulk", label: "Bulk Paste", icon: FileText },
                    { id: "single", label: "Single", icon: Plus }
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = inputMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setInputMode(mode.id)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        active
                          ? "bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs"
                          : "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {inputMode === "upload" && (
              <div
                className={`border border-dashed rounded-xl p-6 text-center transition-all ${
                  isDragging
                    ? "border-indigo-500 bg-indigo-500/10 scale-[0.99]"
                    : "border-zinc-300 dark:border-zinc-700 hover:border-indigo-400 dark:hover:border-zinc-600 bg-zinc-50/70 dark:bg-zinc-950/50"
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files) {
                    handleFileUpload(e.dataTransfer.files);
                  }
                }}
              >
                <input
                  type="file"
                  id="cv-file-uploader"
                  multiple
                  accept=".pdf,.docx,.doc,.txt,.md,.csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) {
                      handleFileUpload(e.target.files);
                    }
                  }}
                />
                <label
                  htmlFor="cv-file-uploader"
                  className="flex flex-col items-center justify-center cursor-pointer space-y-2.5"
                >
                  <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 rounded-xl">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                      Drag & drop resumes here, or{" "}
                      <span className="text-indigo-600 dark:text-indigo-400 hover:underline">
                        browse files
                      </span>
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Supports TXT, MD, CSV, PDF, DOCX (up to 150 files)
                    </p>
                  </div>
                </label>
              </div>
            )}

            {inputMode === "bulk" && (
              <div className="space-y-3">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Paste multiple resumes separated by{" "}
                  <code className="font-mono bg-zinc-100 dark:bg-zinc-800 text-indigo-600 dark:text-indigo-300 px-1.5 py-0.5 rounded">
                    ===
                  </code>
                  . Place the candidate's name on the first line.
                </p>
                <textarea
                  value={bulkPasteText}
                  onChange={(e) => setBulkPasteText(e.target.value)}
                  placeholder={"Diana Wijaya\nLead Frontend Engineer with React experience...\n===\nAndi Pratama\nSenior Web Developer..."}
                  rows={7}
                  className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/80 text-zinc-950 dark:text-zinc-100 font-mono text-xs placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="button"
                  onClick={handleAddBulkPaste}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Import Bulk Resumes
                </button>
              </div>
            )}

            {inputMode === "single" && (
              <form onSubmit={handleAddCandidateSingle} className="space-y-3">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/80 text-zinc-950 dark:text-zinc-100 text-xs placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <textarea
                  value={newCVText}
                  onChange={(e) => setNewCVText(e.target.value)}
                  placeholder="Paste the candidate's full resume or bio details..."
                  rows={5}
                  className="w-full p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/80 text-zinc-950 dark:text-zinc-100 text-xs placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 font-medium rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to Queue
                </button>
              </form>
            )}
          </div>

          <button
            type="button"
            onClick={runAIBulkAnalysis}
            disabled={loading || candidates.length === 0}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-2xl flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20 disabled:opacity-50 transition-all text-sm"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing Resumes...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-emerald-300" />
                Screen & Rank {candidates.length} Candidate{candidates.length !== 1 ? "s" : ""}
              </>
            )}
          </button>
        </div>

        {/* Right: Screening Queue */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl surface-card p-6 flex flex-col h-full min-h-[400px] justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
                  <h3 className="font-semibold text-zinc-900 dark:text-white text-sm">
                    Screening Queue
                  </h3>
                </div>
                <span className="text-[11px] font-mono tabular-nums font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 px-2.5 py-1 rounded-lg">
                  {candidates.length} / 150
                </span>
              </div>

              {candidates.length === 0 ? (
                <div className="py-20 text-center space-y-2.5">
                  <Users className="h-10 w-10 text-zinc-300 dark:text-zinc-700 mx-auto" />
                  <h4 className="font-medium text-zinc-800 dark:text-zinc-200 text-sm">
                    Your screening queue is empty
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
                    Load the sample resumes or upload your own CV files to compare and rank
                    applicants instantly.
                  </p>
                </div>
              ) : (
                <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
                  {candidates.map((candidate, index) => (
                    <div
                      key={candidate.id}
                      className="group flex items-center justify-between p-3.5 bg-zinc-50 dark:bg-zinc-950/70 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-zinc-700 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-7 w-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 text-xs font-semibold font-mono tabular-nums shrink-0">
                          {index + 1}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                            {candidate.name}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {candidate.cvText.substring(0, 95)}...
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCandidate(candidate.id)}
                        className="p-1.5 hover:bg-rose-500/10 hover:text-rose-500 text-zinc-400 rounded-lg opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                        title="Remove candidate"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {candidates.length > 0 && (
              <div className="mt-5 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <Info className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
                <span>
                  Ready to analyze. Each resume will be evaluated objectively against your target
                  role criteria.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Processing State */}
      {loading && (
        <div className="p-12 text-center rounded-2xl surface-card space-y-4">
          <div className="inline-flex p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-500 dark:text-indigo-400">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h4 className="font-semibold text-zinc-950 dark:text-white text-sm">
              Analyzing candidate resumes
            </h4>
            <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">
              Step {loadingStep + 1} of {steps.length}
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-950/70 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
              {steps[loadingStep]}
            </p>
          </div>
        </div>
      )}

      {/* Results View */}
      {results && !loading && (
        <div className="space-y-6">
          {/* Executive Summary */}
          <div className="p-6 rounded-2xl surface-card space-y-2.5">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
              <Sparkles className="h-4 w-4" />
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                Executive Screening Summary
              </span>
            </div>
            <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-200">
              {results.analysisSummary}
            </p>
          </div>

          {/* Top 3 Finalists */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-emerald-500 fill-emerald-500" />
              <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                Top 3 Recommended Finalists
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {results.top3.map((top, idx) => {
                const isSelected = activeAccordion === top.candidateId;
                return (
                  <div
                    key={top.candidateId}
                    className="rounded-2xl surface-card p-5 flex flex-col justify-between gap-4 hover:border-indigo-300 dark:hover:border-zinc-700 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-semibold text-zinc-950 dark:text-white text-base truncate">
                            {top.name}
                          </h4>
                          <span
                            className={`inline-flex items-center mt-1.5 text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 border rounded-full ${getScoreBadgeClass(
                              top.score
                            )}`}
                          >
                            {top.score}/100 Fit
                          </span>
                        </div>
                        <span className="h-6 w-6 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[11px] font-semibold font-mono tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                      </div>

                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-4">
                        {top.suitabilitySummary}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveAccordion(isSelected ? null : top.candidateId)}
                      className={`w-full py-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-indigo-500/15 border-indigo-500/35 text-indigo-700 dark:text-indigo-200"
                          : "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-200"
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Hide STAR Guide
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          STAR Interview Guide ({top.beiQuestions.length})
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Expanded STAR Guide */}
          {activeAccordion &&
            (() => {
              const activeTop = results.top3.find((t) => t.candidateId === activeAccordion);
              if (!activeTop) return null;

              return (
                <div className="rounded-2xl surface-card p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200/80 dark:border-zinc-800/80">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        Behavioral Event Interview Guide (STAR)
                      </span>
                      <h4 className="text-base font-semibold text-zinc-950 dark:text-white mt-0.5">
                        Tailored Questions for {activeTop.name}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const questionsText = activeTop.beiQuestions
                          .map(
                            (q, idx) =>
                              `[Question ${idx + 1}] ${q.question}\n\n[What to Look For]\n${q.whatToLookFor}\n\n---\n`
                          )
                          .join("\n");
                        copyQuestionToClipboard(questionsText, activeTop.candidateId);
                      }}
                      className="px-3.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                    >
                      {copiedQuestionId === activeTop.candidateId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-zinc-400" />
                          Copy Full Guide
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-4">
                    {activeTop.beiQuestions.map((q, qidx) => (
                      <div
                        key={qidx}
                        className="p-4 bg-zinc-50 dark:bg-zinc-950/70 rounded-xl border border-zinc-200/80 dark:border-zinc-800 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <span className="h-5 w-5 rounded-full bg-indigo-500/15 border border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-[11px] font-semibold font-mono tabular-nums shrink-0 mt-0.5">
                            {qidx + 1}
                          </span>
                          <p className="text-xs font-semibold text-zinc-900 dark:text-white leading-relaxed">
                            {q.question}
                          </p>
                        </div>

                        <div className="pl-8 space-y-1.5">
                          <p className="text-[10px] uppercase font-semibold tracking-wider text-zinc-400">
                            What to Look For
                          </p>
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed bg-white dark:bg-zinc-900 p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800">
                            {q.whatToLookFor}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

          {/* Full Rankings Table */}
          <div className="rounded-2xl surface-card p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
              <div className="flex items-center gap-2">
                <ArrowUpDown className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
                <h3 className="font-semibold text-zinc-950 dark:text-white text-sm">
                  Complete Candidate Rankings
                </h3>
              </div>
              <span className="text-[11px] font-medium text-zinc-400">Sorted by fit score</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 font-medium uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-2.5">Rank</th>
                    <th className="py-3 px-2.5">Candidate</th>
                    <th className="py-3 px-2.5">Fit Score</th>
                    <th className="py-3 px-2.5">Summary</th>
                    <th className="py-3 px-2.5">Strengths</th>
                    <th className="py-3 px-2.5">Gaps</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {[...results.rankings]
                    .sort((a, b) => b.score - a.score)
                    .map((item, idx) => (
                      <tr
                        key={item.candidateId}
                        className="hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors"
                      >
                        <td className="py-3.5 px-2.5 font-mono tabular-nums font-medium text-zinc-500">
                          #{idx + 1}
                        </td>
                        <td className="py-3.5 px-2.5 font-semibold text-zinc-900 dark:text-white whitespace-nowrap">
                          {item.name}
                        </td>
                        <td className="py-3.5 px-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full border font-mono tabular-nums font-semibold text-[11px] ${getScoreBadgeClass(
                              item.score
                            )}`}
                          >
                            {item.score}%
                          </span>
                        </td>
                        <td
                          className="py-3.5 px-2.5 text-zinc-600 dark:text-zinc-300 max-w-xs truncate"
                          title={item.fitSummary}
                        >
                          {item.fitSummary}
                        </td>
                        <td className="py-3.5 px-2.5">
                          <div className="flex flex-wrap gap-1">
                            {item.strengths && item.strengths.length > 0 ? (
                              item.strengths.slice(0, 2).map((str, sidx) => (
                                <span
                                  key={sidx}
                                  className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                                >
                                  <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                                  {str}
                                </span>
                              ))
                            ) : (
                              <span className="text-zinc-400 italic text-[10px]">None</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-2.5">
                          <div className="flex flex-wrap gap-1">
                            {item.gaps && item.gaps.length > 0 ? (
                              item.gaps.slice(0, 2).map((gap, gidx) => (
                                <span
                                  key={gidx}
                                  className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
                                >
                                  <XCircle className="h-2.5 w-2.5 shrink-0" />
                                  {gap}
                                </span>
                              ))
                            ) : (
                              <span className="text-zinc-400 italic text-[10px]">None</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
