/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

function parseRequestBody(rawBody: any): Record<string, any> {
  if (!rawBody) return {};
  if (typeof rawBody === "object" && !Buffer.isBuffer(rawBody)) return rawBody;
  try {
    const text = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody);
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default function handler(req: any, res: any) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Method not allowed" });
  }

  try {
    const body = parseRequestBody(req.body);
    const query = req.query || {};

    const expectedCode = String(process.env.DEMO_ACCESS_CODE || "RECRUITERDEMO2026").trim();
    const isDemoRequest =
      body.isDemo === true ||
      body.mode === "demo" ||
      String(query.demo || "").trim().toLowerCase() === "true";

    const submittedCode = String(
      body.accessCode || body.password || query.key || ""
    ).trim();

    if (isDemoRequest || (submittedCode && submittedCode === expectedCode)) {
      const today = new Date().toISOString().slice(0, 10);
      return res.status(200).json({
        success: true,
        user: {
          id: "u_demo",
          email: "demo@talentai.workspace",
          name: "Recruiter Guest",
          role: "recruiter",
          isDemo: true
        },
        token: "demo-session-token",
        sessionToken: "demo-session-token",
        quota: {
          used: 0,
          limit: 8,
          remaining: 8,
          resetDate: today,
          isLimited: true
        }
      });
    }

    return res.status(401).json({
      success: false,
      message: "Invalid access code. Use the 1-Click Demo button or enter the invited access code."
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to process sign-in request."
    });
  }
}
