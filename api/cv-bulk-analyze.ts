/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { extractJobRequirements } from "./services/jobService";
import { evaluateCandidatesBulk } from "./services/scoringService";
import { generateRecommendations } from "./services/recommendationService";
import { generateExecutiveSummary } from "./services/summaryService";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { positionCriteria, candidates } = req.body;

    if (!positionCriteria || typeof positionCriteria !== "string" || positionCriteria.trim() === "") {
      return res.status(400).json({ error: "Position criteria is required." });
    }

    if (!candidates || !Array.isArray(candidates) || candidates.length === 0) {
      return res.status(400).json({ error: "At least one candidate CV is required for bulk analysis." });
    }

    if (candidates.length > 150) {
      return res.status(400).json({ error: "Maximum limit of 150 candidates exceeded." });
    }

    console.log(`[TalentAI Orchestrator] Starting screening pipeline for ${candidates.length} candidates...`);

    // Step 1: Extract Job Requirement Intelligence
    console.log("[TalentAI Orchestrator] [1/5] Extracting & mapping job requirements (JobRequirementExtractor)...");
    const hiringModel = await extractJobRequirements(positionCriteria);
    console.log(`[TalentAI Orchestrator] Job requirements mapped successfully. Required experience: ${hiringModel.minimumExperience} years.`);

    // Step 2: Extract details and perform deterministic scoring (NO AI Scoring)
    console.log("[TalentAI Orchestrator] [2/5] Extracting CV contents & calculating deterministic suitability scores (ScoringEngine)...");
    const scoredCandidates = await evaluateCandidatesBulk(hiringModel, candidates);
    console.log("[TalentAI Orchestrator] Candidate scoring calculated successfully.");

    // Step 3: Rank candidates from highest to lowest score (RankingEngine)
    console.log("[TalentAI Orchestrator] [3/5] Sorting and ranking candidate queue (RankingEngine)...");
    const sortedCandidates = [...scoredCandidates].sort((a, b) => b.score - a.score);

    // Step 4: Generate top-tier recommendations and STAR interview questions (RecommendationService)
    console.log("[TalentAI Orchestrator] [4/5] Formulating custom behavioral STAR questions for top candidates (RecommendationService)...");
    const recommendations = await generateRecommendations(hiringModel, sortedCandidates);

    // Step 5: Generate overall Executive Summary (ExecutiveSummaryService)
    console.log("[TalentAI Orchestrator] [5/5] Generating final executive sourcing summary (ExecutiveSummaryService)...");
    const analysisSummary = await generateExecutiveSummary(hiringModel, positionCriteria, sortedCandidates);

    console.log("[TalentAI Orchestrator] Screening pipeline completed successfully!");

    // Construct response matching frontend expectation
    const finalResult = {
      analysisSummary,
      rankings: sortedCandidates.map(c => ({
        candidateId: c.candidateId,
        name: c.name,
        score: c.score,
        fitSummary: c.fitSummary,
        strengths: c.strengths,
        gaps: c.gaps
      })),
      top3: recommendations.map(r => ({
        candidateId: r.candidateId,
        name: r.name,
        score: r.score,
        suitabilitySummary: r.suitabilitySummary,
        beiQuestions: r.beiQuestions
      }))
    };

    return res.json({
      success: true,
      data: finalResult
    });

  } catch (err: any) {
    console.error("[TalentAI Orchestrator] FAILED execution:", err);
    return res.status(500).json({ 
      error: "Failed to perform AI Sourcing Analysis. Please verify your credentials and try again.", 
      details: err.message 
    });
  }
}
