/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Type } from "@google/genai";
import { getAIClient, callGeminiWithProtections } from "./gemini";
import { JobRequirements } from "./jobService";
import { CandidateScoringResult } from "./scoringService";

export async function generateExecutiveSummary(
  hiringModel: JobRequirements,
  originalCriteria: string,
  scoredCandidates: CandidateScoringResult[]
): Promise<string> {
  const ai = getAIClient();

  // Sort candidates so we pass ranked results to Gemini
  const ranked = [...scoredCandidates].sort((a, b) => b.score - a.score);
  
  // Only include top 5 candidates in the summary prompt context to save tokens and optimize cost/speed
  const summaryCandidates = ranked.slice(0, 5);

  const prompt = `Generate the Executive Summary for the recruitment outcome.

Target Position Criteria:
"${originalCriteria}"

Extracted Job Requirements:
${JSON.stringify(hiringModel, null, 2)}

Ranked Candidate Outcomes (Top 5):
${summaryCandidates.map((c, idx) => `Rank #${idx + 1}: ${c.name} (Deterministic Suitability Score: ${c.score}/100)
- Suitability Fit Summary: ${c.fitSummary}
- Key Strengths: ${c.strengths.join(", ")}
- Gaps/Risks: ${c.gaps.join(", ")}
---------------------`).join("\n")}
`;

  const systemInstruction = `You are an elite talent acquisition executive. Your task is to generate a pristine, formal executive summary summarizing the hiring outcome.

=========================================================
EXECUTIVE SUMMARY GENERATION (MANDATORY RULES)
=========================================================
1. The Executive Summary MUST always be written from the perspective of the TARGET JOB POSITION.
2. The Executive Summary must summarize the recruitment/hiring outcome, NOT describe the candidate population or dominant profession of the applicant pool.
3. Never summarize candidates by their current profession or describe dominant professions.
4. Never start with or mention sentences such as:
   - "The candidate pool consists of..."
   - "The candidate pool consists of Software Developers..."
   - "The candidates are mostly Marketing..."
   - "The applicants are mostly Engineers..."
5. Instead, ALWAYS start with the hiring objective.
   - Formulate the first sentence strictly like: "This screening evaluates candidate suitability for the [Target Job Position] position." (Insert the actual target job position or criteria provided in the input, e.g. 'Senior React Developer').
6. After the mandatory first sentence, you must explain:
   - Overall suitability of the candidates for the target role
   - Major strengths relative to target role demands
   - Major gaps relative to target role requirements
   - Transferable capabilities / transferable experience discovered
   - Overall hiring recommendation
7. The Job Position is always the main subject. The candidates are supporting evidence only.`;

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
            analysisSummary: {
              type: Type.STRING,
              description: "The complete formatted Executive Summary following all requested rules. Always written in high-density, crisp formal business English."
            }
          },
          required: ["analysisSummary"]
        }
      }
    });

    const text = response.text || "{}";
    const parsed = JSON.parse(text);
    return parsed.analysisSummary || "";
  });
}
