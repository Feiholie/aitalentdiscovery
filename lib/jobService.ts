/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Type } from "@google/genai";
import { getAIClient, callGeminiWithProtections } from "./gemini";

export interface JobRequirements {
  requiredSkills: string[];
  optionalSkills: string[];
  minimumExperience: number;
  industry: string;
  education: string;
  certifications: string[];
  leadership: boolean;
  english: string;
}

// In-memory cache to store extracted job requirements by position criteria string.
// Since serverless/container instances can process multiple requests, this completely avoids
// calling Gemini again if the same search criteria are used within the session.
const jobRequirementsCache = new Map<string, JobRequirements>();

export async function extractJobRequirements(positionCriteria: string): Promise<JobRequirements> {
  const cacheKey = positionCriteria.trim();
  if (jobRequirementsCache.has(cacheKey)) {
    console.log("[JobService] Returning cached Job Requirements for criteria:", cacheKey.substring(0, 60) + "...");
    return jobRequirementsCache.get(cacheKey)!;
  }

  console.log("[JobService] Cache miss. Extracting job requirements via Gemini...");
  
  const ai = getAIClient();
  const prompt = `Analyze the target position/criteria below and transform it into a structured job requirement model.

Position/Criteria:
"${positionCriteria}"`;

  const systemInstruction = `You are an elite, highly precise recruiter assistant.
Extract the target position specifications into the exact JSON format requested.
Ensure 'minimumExperience' is a number (use 0 if not specified).
Ensure 'leadership' is a boolean flag indicating if leadership, management, or mentorship experience is required.`;

  const jobRequirements = await callGeminiWithProtections(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            requiredSkills: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING }, 
              description: "Core required technical or functional skills (e.g., 'React', 'NodeJS', 'Recruitment')." 
            },
            optionalSkills: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING }, 
              description: "Optional, nice-to-have, or preferred skills mentioned." 
            },
            minimumExperience: { 
              type: Type.INTEGER, 
              description: "Minimum years of professional experience required. Extract the number (e.g. 5 for '5+ years'). Default to 0." 
            },
            industry: { 
              type: Type.STRING, 
              description: "Target industry of the job description if specified (e.g. 'FinTech', 'E-commerce')." 
            },
            education: { 
              type: Type.STRING, 
              description: "Minimum or preferred education level required (e.g. 'Bachelor', 'Master')." 
            },
            certifications: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING }, 
              description: "Required or preferred certifications (e.g., 'PMP', 'AWS Certified')." 
            },
            leadership: { 
              type: Type.BOOLEAN, 
              description: "Whether the position requires leadership, management, lead roles, or mentorship (true/false)." 
            },
            english: { 
              type: Type.STRING, 
              description: "English level required if mentioned, or standard level (e.g., 'Intermediate', 'Fluent', 'Not Specified')." 
            }
          },
          required: [
            "requiredSkills",
            "optionalSkills",
            "minimumExperience",
            "industry",
            "education",
            "certifications",
            "leadership",
            "english"
          ]
        }
      }
    });

    const text = response.text || "{}";
    const parsed = JSON.parse(text);

    // Validation & defaults layer
    return {
      requiredSkills: Array.isArray(parsed.requiredSkills) ? parsed.requiredSkills : [],
      optionalSkills: Array.isArray(parsed.optionalSkills) ? parsed.optionalSkills : [],
      minimumExperience: typeof parsed.minimumExperience === "number" ? parsed.minimumExperience : 0,
      industry: typeof parsed.industry === "string" ? parsed.industry : "",
      education: typeof parsed.education === "string" ? parsed.education : "",
      certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
      leadership: typeof parsed.leadership === "boolean" ? parsed.leadership : false,
      english: typeof parsed.english === "string" ? parsed.english : "Not Specified"
    };
  });

  // Save to cache
  jobRequirementsCache.set(cacheKey, jobRequirements);
  return jobRequirements;
}
