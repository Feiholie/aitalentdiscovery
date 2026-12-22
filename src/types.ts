/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CandidateResult {
  id: string;
  name: string;
  jobTitle: string;
  location: string;
  summary: string;
  email?: string;
  phone?: string;
  telegram?: string;
  linkedin?: string;
  skills?: string[];
  sourceName: string;
  sourceUrl: string;
  postedAt: string; // ISO date or formatted date string
  rawPostText?: string;
}

export interface SearchHistoryItem {
  id: string;
  userId: string;
  query: string;
  keywords: string[];
  candidateCount: number;
  searchedAt: string; // ISO date
}

export interface FavoriteCandidate {
  id: string;
  userId: string;
  candidateId: string; // maps to CandidateResult.id or a unique combination
  candidateData: CandidateResult;
  savedAt: string; // ISO date
}

export interface UserSession {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface DashboardStats {
  totalSearches: number;
  totalFavorites: number;
  recentSearchesCount: number;
  supportedConnectors: string[];
}

export interface LinkedInProfile {
  id: string;
  fullName: string;
  name?: string;
  jobTitle: string;
  headline?: string;
  location: string;
  company: string;
  experience: string;
  skills: string[];
  linkedinUrl: string;
  profileUrl?: string;
  email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  matchScore?: number;
  potentialReason?: string;
  outreachNote?: string;
  portfolioUrl?: string | null;
  twitterUrl?: string | null;
  twitterHandle?: string | null;
  githubUrl?: string | null;
  avatarUrl?: string | null;
  sourcePlatform?: "github" | "devto" | "linkedin" | "manual";
  isLiveSource?: boolean;
  isOpenToWork?: boolean;
  sourcedAt: string;
}

export interface PersonalityInsight {
  communicationStyle: string;
  personalitySummary: string;
  interviewApproachTip: string;
}

export interface SocialBackgroundCheck {
  candidateName: string;
  checkedAt: string;
  overallSentiment: "Positive" | "Neutral" | "Needs Verification";
  summary: string;
  digitalSignals: string[];
  socialLinks: Array<{ platform: string; url: string; handle?: string }>;
  personalityInsight: PersonalityInsight;
  notice?: string | null;
}
