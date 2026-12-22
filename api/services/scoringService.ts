/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Type } from "@google/genai";
import { getAIClient, callGeminiWithProtections } from "./gemini";
import { JobRequirements } from "./jobService";

export interface ExtractedCandidate {
  name: string;
  yearsExperience: number;
  education: string[];
  technicalSkills: string[];
  softSkills: string[];
  verifiedSkills: string[]; // only those with evidence in experience
  unsupportedClaims: string[]; // skills listed but no experience evidence
  companies: string[];
  positions: string[];
  industries: string[];
  certifications: string[];
  leadershipLevel: string; // "Manager", "Lead", "Senior", "Junior", "None"
  ownershipLevel: string; // "High", "Medium", "Low"
  businessImpact: string; // description of achievements/metrics
  careerProgression: string; // description
  employmentGap: number; // in months
  jobStability: string; // "High", "Medium", "Low"
  languages: string[];
}

export interface CandidateScoringResult {
  candidateId: string;
  name: string;
  score: number;
  fitSummary: string;
  strengths: string[];
  gaps: string[];
  cvText: string;
  confidence: number; // calculated extraction confidence (0-100)
}

/**
 * Functional Equivalence Engine mapping common technology and business terms
 * to allow loose matching instead of naive exact keyword matching.
 */
const SKILL_EQUIVALENCE_MAP: Record<string, string[]> = {
  "react": ["react", "react.js", "reactjs", "react-native", "frontend", "front-end", "spa"],
  "node": ["node", "node.js", "nodejs", "backend", "back-end", "express", "koa", "nest", "nestjs"],
  "typescript": ["typescript", "ts"],
  "javascript": ["javascript", "js", "es6", "ecmascript"],
  "postgresql": ["postgresql", "postgres", "sql", "relational", "rdbms"],
  "mysql": ["mysql", "sql", "relational", "rdbms"],
  "mongodb": ["mongodb", "mongo", "nosql", "document database"],
  "recruitment": ["recruitment", "talent acquisition", "hiring", "sourcing", "screening", "interviews", "candidate screening", "recruiting"],
  "employer branding": ["employer branding", "recruitment marketing"],
  "crm": ["crm", "customer relationship management", "candidate relationship management", "salesforce", "hubspot"],
  "leadership": ["leadership", "management", "mentoring", "mentorship", "coaching", "lead", "managing", "supervisor", "hiring manager"],
  "kubernetes": ["kubernetes", "k8s", "docker", "devops", "cloud", "orchestration"],
  "docker": ["docker", "k8s", "kubernetes", "devops", "containers", "containerization"],
  "aws": ["aws", "amazon web services", "cloud", "s3", "ec2", "rds", "lambda"],
  "golang": ["golang", "go", "go lang"],
  "python": ["python", "django", "flask", "fastapi", "pandas", "numpy"],
  "java": ["java", "spring", "springboot", "jpa"],
  "nest": ["nestjs", "nest", "node", "typescript"],
  "next": ["nextjs", "next.js", "react"],
  "vue": ["vue", "vuejs", "vue.js", "frontend"],
  "angular": ["angular", "angularjs", "frontend"],
  "git": ["git", "github", "gitlab", "bitbucket", "version control"],
  "project management": ["project management", "pmp", "agile", "scrum", "kanban", "product delivery", "planning"]
};

/**
 * Helper to normalize and check skill match using functional equivalences
 */
function isSkillMatched(candidateSkills: string[], targetSkill: string): boolean {
  const normTarget = targetSkill.toLowerCase().trim();
  if (normTarget === "") return true;

  // 1. Direct lowercase match
  if (candidateSkills.some(s => s.toLowerCase().trim() === normTarget)) {
    return true;
  }

  // 2. Loose word boundary / inclusion match (e.g. "Node.js Developer" matches "Node")
  if (candidateSkills.some(s => {
    const sNorm = s.toLowerCase().trim();
    return sNorm.includes(normTarget) || normTarget.includes(sNorm);
  })) {
    return true;
  }

  // 3. Equivalence mapping match
  for (const [key, equivalents] of Object.entries(SKILL_EQUIVALENCE_MAP)) {
    const isTargetEquivalent = key === normTarget || equivalents.includes(normTarget);
    if (isTargetEquivalent) {
      // Check if any of candidate's skills are also equivalents
      const isMatched = candidateSkills.some(s => {
        const sNorm = s.toLowerCase().trim();
        return sNorm === key || equivalents.includes(sNorm);
      });
      if (isMatched) return true;
    }
  }

  return false;
}

/**
 * Stage 2: CandidateExtractor (Gemini-powered structured extraction with NO scoring)
 */
export async function extractCandidateProfile(
  candidate: { id: string; name: string; cvText: string }
): Promise<ExtractedCandidate> {
  const ai = getAIClient();

  const prompt = `Perform objective semantic parsing and extract candidate profile information from the CV text below.

Candidate Name: "${candidate.name}"
CV Content:
${candidate.cvText}`;

  const systemInstruction = `You are a world-class AI Extraction Engine. Your ONLY role is to extract factual, structured details from CV texts.
Do NOT score, rank, or evaluate candidates.
Only extract what is verified by evidence. If a candidate claims a skill (e.g. under a "Skills" section) but has no corresponding evidence or project context in their work experience, place it under "unsupportedClaims" and NOT in "verifiedSkills".
Convert employment dates into a numeric 'employmentGap' in months (estimate total gap time if gaps exist).
Provide objective fields matching the response schema.`;

  return callGeminiWithProtections(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            yearsExperience: { type: Type.INTEGER, description: "Total professional years of experience as verified in the CV." },
            education: { type: Type.ARRAY, items: { type: Type.STRING } },
            technicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            softSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            verifiedSkills: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Skills explicitly backed by work tasks or projects." },
            unsupportedClaims: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Skills claimed but with zero work context/details." },
            companies: { type: Type.ARRAY, items: { type: Type.STRING } },
            positions: { type: Type.ARRAY, items: { type: Type.STRING } },
            industries: { type: Type.ARRAY, items: { type: Type.STRING } },
            certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
            leadershipLevel: { type: Type.STRING, description: "Must be 'Manager', 'Lead', 'Senior', 'Junior', or 'None'." },
            ownershipLevel: { type: Type.STRING, description: "Must be 'High', 'Medium', or 'Low' based on direct project lead roles." },
            businessImpact: { type: Type.STRING, description: "Factual descriptions of business outcomes (metrics, growth, savings)." },
            careerProgression: { type: Type.STRING, description: "Summary of career trajectory (e.g. promotional growth, lateral moves)." },
            employmentGap: { type: Type.INTEGER, description: "Estimated total duration of employment gaps in months. Defaults to 0." },
            jobStability: { type: Type.STRING, description: "Factual assessment of job stability (e.g. 'High' for long tenures, 'Low' for job hopping)." },
            languages: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: [
            "name",
            "yearsExperience",
            "education",
            "technicalSkills",
            "softSkills",
            "verifiedSkills",
            "unsupportedClaims",
            "companies",
            "positions",
            "industries",
            "certifications",
            "leadershipLevel",
            "ownershipLevel",
            "businessImpact",
            "careerProgression",
            "employmentGap",
            "jobStability",
            "languages"
          ]
        }
      }
    });

    const text = response.text || "{}";
    const parsed = JSON.parse(text);

    // Validation & Safe Defaults Layer
    return {
      name: typeof parsed.name === "string" && parsed.name ? parsed.name : candidate.name,
      yearsExperience: typeof parsed.yearsExperience === "number" ? parsed.yearsExperience : 0,
      education: Array.isArray(parsed.education) ? parsed.education : [],
      technicalSkills: Array.isArray(parsed.technicalSkills) ? parsed.technicalSkills : [],
      softSkills: Array.isArray(parsed.softSkills) ? parsed.softSkills : [],
      verifiedSkills: Array.isArray(parsed.verifiedSkills) ? parsed.verifiedSkills : [],
      unsupportedClaims: Array.isArray(parsed.unsupportedClaims) ? parsed.unsupportedClaims : [],
      companies: Array.isArray(parsed.companies) ? parsed.companies : [],
      positions: Array.isArray(parsed.positions) ? parsed.positions : [],
      industries: Array.isArray(parsed.industries) ? parsed.industries : [],
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
      leadershipLevel: ["Manager", "Lead", "Senior", "Junior", "None"].includes(parsed.leadershipLevel) ? parsed.leadershipLevel : "None",
      ownershipLevel: ["High", "Medium", "Low"].includes(parsed.ownershipLevel) ? parsed.ownershipLevel : "Low",
      businessImpact: typeof parsed.businessImpact === "string" ? parsed.businessImpact : "",
      careerProgression: typeof parsed.careerProgression === "string" ? parsed.careerProgression : "",
      employmentGap: typeof parsed.employmentGap === "number" ? parsed.employmentGap : 0,
      jobStability: ["High", "Medium", "Low"].includes(parsed.jobStability) ? parsed.jobStability : "Medium",
      languages: Array.isArray(parsed.languages) ? parsed.languages : []
    };
  });
}

/**
 * Stage 3: ScoringEngine & Skill Match Engine (Pure deterministic TypeScript)
 */
export function calculateDeterministicScore(
  hiringModel: JobRequirements,
  candidateProfile: ExtractedCandidate
): Omit<CandidateScoringResult, "candidateId" | "cvText"> {
  let score = 0;
  const strengths: string[] = [];
  const gaps: string[] = [];

  // All candidates' combined skills for matching
  const allCandidateSkills = [...candidateProfile.verifiedSkills, ...candidateProfile.technicalSkills];

  // 1. Experience Match (30%)
  let experienceScore = 0;
  if (hiringModel.minimumExperience <= 0) {
    experienceScore = 30;
    strengths.push(`Matches experience requirements (Entry/Mid level specified)`);
  } else {
    const ratio = candidateProfile.yearsExperience / hiringModel.minimumExperience;
    if (ratio >= 1.0) {
      experienceScore = 30;
      strengths.push(`Exceeds or meets minimum experience: ${candidateProfile.yearsExperience} years vs. ${hiringModel.minimumExperience} required`);
    } else {
      experienceScore = Math.round(ratio * 30);
      gaps.push(`Fewer years of experience than requested: ${candidateProfile.yearsExperience} years vs. ${hiringModel.minimumExperience} required`);
    }
  }
  score += experienceScore;

  // 2. Technical Skill Match (30%)
  let skillScore = 0;
  if (hiringModel.requiredSkills.length === 0) {
    skillScore = 30;
    strengths.push("Possesses solid versatile general software or functional skills");
  } else {
    // Check required skills using the Functional Equivalence Engine
    let matchedRequiredCount = 0;
    const missingRequired: string[] = [];

    for (const reqSkill of hiringModel.requiredSkills) {
      if (isSkillMatched(allCandidateSkills, reqSkill)) {
        matchedRequiredCount++;
      } else {
        missingRequired.push(reqSkill);
      }
    }

    const requiredRatio = matchedRequiredCount / hiringModel.requiredSkills.length;
    // 20 points out of 30 are for core required skills
    const coreSkillPoints = Math.round(requiredRatio * 20);

    // 10 points out of 30 are for optional/nice-to-have skills
    let optionalSkillPoints = 0;
    if (hiringModel.optionalSkills.length > 0) {
      let matchedOptionalCount = 0;
      for (const optSkill of hiringModel.optionalSkills) {
        if (isSkillMatched(allCandidateSkills, optSkill)) {
          matchedOptionalCount++;
        }
      }
      const optionalRatio = matchedOptionalCount / hiringModel.optionalSkills.length;
      optionalSkillPoints = Math.round(optionalRatio * 10);
    } else {
      // If no optional skills specified, allocate whole 30 points to core required skills
      optionalSkillPoints = Math.round(requiredRatio * 10);
    }

    skillScore = coreSkillPoints + optionalSkillPoints;

    if (requiredRatio >= 0.7) {
      strengths.push(`Strong skills alignment, matching core tech stack (${matchedRequiredCount}/${hiringModel.requiredSkills.length} required skills)`);
    } else {
      gaps.push(`Missing critical core technical competencies: ${missingRequired.slice(0, 3).join(", ")}`);
    }
  }
  score += skillScore;

  // 3. Industry Match (10%)
  let industryScore = 0;
  if (!hiringModel.industry || hiringModel.industry.toLowerCase().trim() === "" || hiringModel.industry.toLowerCase() === "any") {
    industryScore = 10;
    // Industry is neutral, responsibilities are weighted
  } else {
    const targetInd = hiringModel.industry.toLowerCase().trim();
    const hasMatch = candidateProfile.industries.some(ind => {
      const indLower = ind.toLowerCase().trim();
      return indLower.includes(targetInd) || targetInd.includes(indLower) ||
        (targetInd === "fintech" && indLower.includes("finance")) ||
        (targetInd === "e-commerce" && indLower.includes("retail"));
    });

    if (hasMatch) {
      industryScore = 10;
      strengths.push(`Direct experience in target industry: ${hiringModel.industry}`);
    } else {
      // If industry doesn't match but skills are highly relevant (>70%), we award a transferable experience score of 7
      if (skillScore >= 21) {
        industryScore = 7;
        strengths.push(`Highly transferable capabilities matching industry functional responsibilities`);
      } else {
        industryScore = 4;
        gaps.push(`Previous background is in a different industry domain (${candidateProfile.industries[0] || "Other"})`);
      }
    }
  }
  score += industryScore;

  // 4. Education Match (10%)
  let eduScore = 0;
  if (!hiringModel.education || hiringModel.education.toLowerCase().trim() === "") {
    eduScore = 10;
  } else {
    const reqEdu = hiringModel.education.toLowerCase();
    const hasDegree = candidateProfile.education.some(edu => {
      const eduLower = edu.toLowerCase();
      return eduLower.includes("bachelor") || eduLower.includes("degree") || eduLower.includes("s1") ||
        eduLower.includes("master") || eduLower.includes("s2") || eduLower.includes("phd") || eduLower.includes("doctorate") ||
        eduLower.includes(reqEdu);
    });

    if (hasDegree) {
      eduScore = 10;
    } else {
      eduScore = 6;
      gaps.push(`Formal degree matching "${hiringModel.education}" not explicitly verified (self-taught or bootcamp background)`);
    }
  }
  score += eduScore;

  // 5. Leadership Match (10%)
  let leadScore = 0;
  if (!hiringModel.leadership) {
    // If job does not request leadership, candidate gets full points (or senior gains extra feedback)
    leadScore = 10;
  } else {
    const leadLvl = candidateProfile.leadershipLevel;
    if (["Manager", "Lead", "Director"].includes(leadLvl)) {
      leadScore = 10;
      strengths.push(`Verified leadership/mentorship track record: ${leadLvl} level`);
    } else if (leadLvl === "Senior") {
      leadScore = 8;
      strengths.push(`Senior technical candidate with solid scope for mentorship`);
    } else {
      leadScore = 3;
      gaps.push(`Lacks explicit project lead, management, or organizational leadership experience`);
    }
  }
  score += leadScore;

  // 6. Stability & Ownership Match (10%)
  let stabilityScore = 0;
  const isHighStability = candidateProfile.jobStability === "High" && candidateProfile.employmentGap <= 3;
  const isMediumStability = candidateProfile.jobStability !== "Low" && candidateProfile.employmentGap <= 12;

  if (isHighStability) {
    stabilityScore = 10;
    if (candidateProfile.ownershipLevel === "High") {
      strengths.push("High candidate ownership; evidence of driving end-to-end features with low churn risk");
    }
  } else if (isMediumStability) {
    stabilityScore = 7;
  } else {
    stabilityScore = 4;
    gaps.push("Employment stability flags detected (frequent job hopping or substantial gaps)");
  }
  score += stabilityScore;

  // Enforce rigid range boundary (0-100)
  score = Math.max(0, Math.min(100, score));

  // Determine an automated fit summary
  let fitSummary = "";
  if (score >= 85) {
    fitSummary = `Excellent, highly aligned candidate with strong functional capability matching ${candidateProfile.yearsExperience} years of experience.`;
  } else if (score >= 70) {
    fitSummary = `Solid matching candidate demonstrating relevant core competencies, with minor technical gaps or industry divergence.`;
  } else if (score >= 50) {
    fitSummary = `Average candidate showing general capabilities but missing significant core technical stack alignment.`;
  } else {
    fitSummary = `Low alignment candidate. Key target responsibilities or minimum experience criteria not met.`;
  }

  // Calculate Extraction Confidence Score based on structural coverage
  let confidenceVal = 80; // base confidence
  if (candidateProfile.name && candidateProfile.name !== "Unknown") confidenceVal += 5;
  if (candidateProfile.verifiedSkills.length > 0) confidenceVal += 5;
  if (candidateProfile.companies.length > 0) confidenceVal += 5;
  if (candidateProfile.education.length > 0) confidenceVal += 5;
  if (candidateProfile.unsupportedClaims.length > 3) confidenceVal -= 10; // penalty for high unverified claim ratio

  const confidence = Math.max(10, Math.min(100, confidenceVal));

  return {
    name: candidateProfile.name,
    score,
    fitSummary,
    strengths: strengths.slice(0, 3),
    gaps: gaps.slice(0, 3),
    confidence
  };
}

/**
 * High-performance orchestrator that analyzes all candidate CVs in parallel batches.
 */
export async function evaluateCandidatesBulk(
  hiringModel: JobRequirements,
  candidates: Array<{ id: string; name: string; cvText: string }>
): Promise<CandidateScoringResult[]> {
  const results: CandidateScoringResult[] = [];
  const batchSize = 5; // Parallelize in small batches to respect rate limits

  for (let i = 0; i < candidates.length; i += batchSize) {
    const currentBatch = candidates.slice(i, i + batchSize);
    
    console.log(`[ScoringService] Processing candidate batch ${Math.floor(i / batchSize) + 1} (${currentBatch.length} candidates)...`);
    
    const batchPromises = currentBatch.map(async (candidate) => {
      try {
        console.log(`[ScoringService] Extracting candidate details: ${candidate.name}...`);
        const profile = await extractCandidateProfile(candidate);
        
        console.log(`[ScoringService] Applying deterministic scoring rules: ${candidate.name}...`);
        const scoreDetails = calculateDeterministicScore(hiringModel, profile);

        return {
          candidateId: candidate.id,
          name: scoreDetails.name,
          score: scoreDetails.score,
          fitSummary: scoreDetails.fitSummary,
          strengths: scoreDetails.strengths,
          gaps: scoreDetails.gaps,
          cvText: candidate.cvText,
          confidence: scoreDetails.confidence
        };
      } catch (err: any) {
        console.error(`[ScoringService] FAILED to process candidate ${candidate.name}:`, err);
        // Clean fallback to keep whole pipeline from crashing
        return {
          candidateId: candidate.id,
          name: candidate.name,
          score: 10,
          fitSummary: `Technical error during profile extraction: ${err.message}`,
          strengths: [],
          gaps: ["Parsing/Extraction Failed"],
          cvText: candidate.cvText,
          confidence: 10
        };
      }
    });

    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
  }

  return results;
}
