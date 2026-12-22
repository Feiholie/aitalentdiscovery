/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getRegisteredConnectors } from "../services/connectors";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, X-Requested-With, Accept, Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const connectors = getRegisteredConnectors();
    const report = await Promise.all(
      connectors.map(async (connector) => {
        const startTime = Date.now();
        const isHealthy = await connector.healthCheck();
        const duration = Date.now() - startTime;
        return {
          name: connector.name,
          enabled: connector.enabled,
          healthy: isHealthy,
          latencyMs: duration,
          status: isHealthy ? "ACTIVE" : "MISSING_API_KEY",
          lastChecked: new Date().toISOString()
        };
      })
    );
    
    return res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      connectors: report
    });
  } catch (err: any) {
    console.error("Health check api failed:", err);
    return res.status(500).json({ error: "Failed to generate health report" });
  }
}
