/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from "crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readDB } from "../src/utils/db";
import { getDemoQuotaStatus, signSessionToken } from "../lib/quota";

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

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

function defaultQuotaStatus() {
  return {
    used: 0,
    limit: 8,
    remaining: 8,
    resetDate: new Date().toISOString().slice(0, 10),
    isLimited: true
  };
}

async function safeGetDemoQuota() {
  try {
    return await getDemoQuotaStatus("u_demo");
  } catch (err) {
    console.warn("[Login] Quota read fallback used:", err);
    return defaultQuotaStatus();
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, message: "Method not allowed" });
  }

  try {
    const body = parseRequestBody(req.body);
    const {
      mode = "",
      email = "",
      password = "",
      accessCode = ""
    } = body;

    const demoQueryParam = String(req.query?.demo ?? "").trim().toLowerCase();
    const keyQueryParam = String(req.query?.key ?? "").trim();

    const expectedAccessCode =
      process.env.DEMO_ACCESS_CODE?.trim() || "RECRUITER2026";

    // 1. 1-Click Recruiter Demo Mode or ?demo=true auto-login (capped at 8 live searches/day)
    if (mode === "demo" || demoQueryParam === "true") {
      const demoUser = {
        id: "u_demo",
        email: "demo@talentai.workspace",
        name: "Recruiter Demo",
        isDemo: true
      };
      const sessionToken = signSessionToken({ userId: demoUser.id, role: "demo" });
      const quota = await safeGetDemoQuota();
      return res.status(200).json({
        success: true,
        token: sessionToken,
        sessionToken,
        user: demoUser,
        quota
      });
    }

    // 2. Access Code Sign In (works for ?key=... URL auto-login or manual form entry)
    const trimmedCode = String(accessCode || keyQueryParam || password || "").trim();
    if (trimmedCode && safeCompareStrings(trimmedCode, expectedAccessCode)) {
      const cleanEmail = String(email || "").trim().toLowerCase();
      const invitedUser = {
        id: "u_demo",
        email: cleanEmail || "invited@talentai.workspace",
        name: cleanEmail ? cleanEmail.split("@")[0] : "Invited Recruiter",
        isDemo: true
      };
      const sessionToken = signSessionToken({ userId: invitedUser.id, role: "demo" });
      const quota = await safeGetDemoQuota();
      return res.status(200).json({
        success: true,
        token: sessionToken,
        sessionToken,
        user: invitedUser,
        quota
      });
    }

    // 3. Standard Work Email + Password verification against server DB
    const trimmedEmail = String(email || "").trim();
    const trimmedPassword = String(password || "").trim();
    if (trimmedEmail && trimmedPassword) {
      const db = await readDB();
      const user = (db.users || []).find(
        (u: any) =>
          typeof u.email === "string" &&
          typeof u.password === "string" &&
          safeCompareStrings(u.email.toLowerCase(), trimmedEmail.toLowerCase()) &&
          safeCompareStrings(u.password, trimmedPassword)
      );

      if (user) {
        const sessionToken = signSessionToken({ userId: user.id, role: "owner" });
        return res.status(200).json({
          success: true,
          token: sessionToken,
          sessionToken,
          user: { id: user.id, email: user.email, name: user.name, isDemo: false },
          quota: {
            used: 0,
            limit: 999,
            remaining: 999,
            resetDate: new Date().toISOString().slice(0, 10),
            isLimited: false
          }
        });
      }
    }

    return res.status(401).json({
      success: false,
      message: "Invalid work email or access code."
    });
  } catch (err: any) {
    console.error("Login API failed:", err);
    return res.status(500).json({
      success: false,
      message: "Authentication service error. Please try again."
    });
  }
}
