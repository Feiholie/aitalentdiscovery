/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Type } from "@google/genai";
import { getAIClient, callGeminiWithProtections } from "./gemini";
import { JobRequirements } from "./jobService";
import { CandidateScoringResult } from "./scoringService";

export interface BEIQuestion {
  question: string;
  whatToLookFor: string;
}

export interface RecommendedCandidate {
  candidateId: string;
  name: string;
  score: number;
  suitabilitySummary: string;
  beiQuestions: BEIQuestion[];
}

export async function generateRecommendations(
  hiringModel: JobRequirements,
  scoredCandidates: CandidateScoringResult[]
): Promise<RecommendedCandidate[]> {
  // Take only the top 3 scored candidates for deep recommendation & interview guide formulation
  const sortedCandidates = [...scoredCandidates].sort((a, b) => b.score - a.score);
  const topCandidates = sortedCandidates.slice(0, 3);

  if (topCandidates.length === 0) {
    return [];
  }

  const ai = getAIClient();

  const prompt = `You are a Senior Executive Talent Acquisition Partner and Lead Recruiter.
Generate customized Behavioral Event Interview (BEI) questions and suitability deep-dives for our top candidates.

Target Requirements:
${JSON.stringify(hiringModel, null, 2)}

Top Candidate Details:
${topCandidates.map((c, idx) => `
Rank #${idx + 1}
ID: ${c.candidateId}
Name: ${c.name}
Deterministic Score: ${c.score}/100
Fit Description: ${c.fitSummary}
Key Strengths: ${c.strengths.join(", ")}
Gaps Identified: ${c.gaps.join(", ")}
CV Raw Details:
${c.cvText.substring(0, 4000)} // Truncated slightly if extremely long to save context space
---------------------`).join("\n")}
`;

  const systemInstruction = `Analyze the top candidates' CV contents against the target hiring model requirements.
For each candidate:
1. Generate a 'suitabilitySummary' (2-4 sentences) outlining exactly why this candidate stands out as a top contender, highlighting transferable experience or specific project ownership.
2. Generate 3 custom-crafted, highly specific, non-generic Behavioral Event Interview (BEI) / STAR (Situation, Task, Action, Result) questions.
3. Crucially, these questions must NOT be generic. They must directly reference specific companies, technologies, achievements, projects, or metrics extracted from the candidate's actual CV details.
4. For each question, provide a detailed STAR rubric under 'whatToLookFor', explaining what actions, results, or technical answers the interviewer should probe for to verify their capability.`;

  return callGeminiWithProtections(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              candidateId: { type: Type.STRING },
              name: { type: Type.STRING },
              score: { type: Type.NUMBER },
              suitabilitySummary: { type: Type.STRING },
              beiQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING, description: "STAR question referencing concrete CV timeline events, projects, or metrics." },
                    whatToLookFor: { type: Type.STRING, description: "Interviewer evaluation criteria explaining exactly what evidence of Action and Result to look for." }
                  },
                  required: ["question", "whatToLookFor"]
                }
              }
            },
            required: ["candidateId", "name", "score", "suitabilitySummary", "beiQuestions"]
          }
        }
      }
    });

    const text = response.text || "[]";
    const parsed: RecommendedCandidate[] = JSON.parse(text);

    // Map back to ensure candidate IDs and scores are perfectly synchronized with the deterministic scoring results
    return topCandidates.map((original) => {
      const match = parsed.find(item => item.candidateId === original.candidateId || item.name === original.name);
      return {
        candidateId: original.candidateId,
        name: original.name,
        score: original.score,
        suitabilitySummary: match?.suitabilitySummary || original.fitSummary || "Highly recommended candidate matching requirements.",
        beiQuestions: match?.beiQuestions && match.beiQuestions.length > 0 ? match.beiQuestions : [
          {
            question: `Can you describe a challenging project where you utilized your skills in a high-pressure environment?`,
            whatToLookFor: `Look for specific examples of task prioritization, obstacle resolution, and quantifiable business outcomes.`
          },
          {
            question: `How do you approach team collaboration and technical alignment when starting a new project?`,
            whatToLookFor: `Evaluate their communication skills, conflict resolution strategies, and commitment to project quality.`
          }
        ]
      };
    });
  });
}
