/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from "crypto";
import { readDB, writeDB } from "../../src/utils/db";

export const DAILY_DEMO_SEARCH_LIMIT = 8;

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");

export interface QuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  resetDate: string;
  isLimited: boolean;
}

function getTodayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

// In-memory backup so quota survives even if filesystem write fails
const memoryCounts = new Map<string, number>();

export function signSessionToken(payload: { userId: string; role: "owner" | "demo" }): string {
  const exp = Date.now() + 1000 * 60 * 60 * 24; // 24 hours
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null
): { userId: string; role: "owner" | "demo" } | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof parsed?.exp !== "number" || Date.now() > parsed.exp) return null;
    if (parsed?.role !== "owner" && parsed?.role !== "demo") return null;
    return { userId: String(parsed.userId || "u_demo"), role: parsed.role };
  } catch {
    return null;
  }
}

export function extractBearerToken(req: any): string | null {
  const header = req?.headers?.authorization || req?.headers?.Authorization;
  if (typeof header !== "string") return null;
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function isOwnerRequest(req: any): boolean {
  const verified = verifySessionToken(extractBearerToken(req));
  return verified?.role === "owner";
}

function normalizeQuotaBucket(rawKey: string): string {
  const safe = rawKey.replace(/[^a-zA-Z0-9_.:-]/g, "").slice(0, 64);
  return safe || "u_demo";
}

export async function getDemoQuotaStatus(bucketKey = "u_demo"): Promise<QuotaStatus> {
  const dayKey = getTodayUtcKey();
  const safeBucket = normalizeQuotaBucket(bucketKey);
  const compositeKey = `${dayKey}:${safeBucket}`;

  let persistedCount = 0;
  try {
    const db = await readDB();
    persistedCount = Number(db?.demoQuota?.[compositeKey] || 0);
  } catch {
    persistedCount = 0;
  }

  const memCount = memoryCounts.get(compositeKey) || 0;
  const used = Math.max(persistedCount, memCount);
  const remaining = Math.max(0, DAILY_DEMO_SEARCH_LIMIT - used);

  return {
    used,
    limit: DAILY_DEMO_SEARCH_LIMIT,
    remaining,
    resetDate: dayKey,
    isLimited: true
  };
}

export async function consumeDemoQuota(
  bucketKey = "u_demo"
): Promise<{ allowed: boolean; quota: QuotaStatus }> {
  const dayKey = getTodayUtcKey();
  const safeBucket = normalizeQuotaBucket(bucketKey);
  const compositeKey = `${dayKey}:${safeBucket}`;

  const current = await getDemoQuotaStatus(safeBucket);
  if (current.used >= DAILY_DEMO_SEARCH_LIMIT) {
    return { allowed: false, quota: current };
  }

  const nextUsed = current.used + 1;
  memoryCounts.set(compositeKey, nextUsed);

  try {
    const db = await readDB();
    if (!db.demoQuota || typeof db.demoQuota !== "object") {
      db.demoQuota = {};
    }
    db.demoQuota[compositeKey] = nextUsed;
    // Prune stale days to keep db.json compact
    for (const k of Object.keys(db.demoQuota)) {
      if (!k.startsWith(`${dayKey}:`)) {
        delete db.demoQuota[k];
      }
    }
    await writeDB(db);
  } catch (err) {
    console.warn("[Quota] Failed to persist demo quota:", err);
  }

  return {
    allowed: true,
    quota: {
      used: nextUsed,
      limit: DAILY_DEMO_SEARCH_LIMIT,
      remaining: Math.max(0, DAILY_DEMO_SEARCH_LIMIT - nextUsed),
      resetDate: dayKey,
      isLimited: true
    }
  };
}
