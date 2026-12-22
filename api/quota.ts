/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDemoQuotaStatus, isOwnerRequest } from "./services/quota";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  try {
    if (isOwnerRequest(req)) {
      return res.status(200).json({
        success: true,
        quota: {
          used: 0,
          limit: 999,
          remaining: 999,
          resetDate: new Date().toISOString().slice(0, 10),
          isLimited: false
        }
      });
    }

    const quota = await getDemoQuotaStatus("u_demo");
    return res.status(200).json({ success: true, quota });
  } catch (err: any) {
    console.error("Quota API failed:", err);
    return res.status(500).json({ error: "Failed to read search quota." });
  }
}
