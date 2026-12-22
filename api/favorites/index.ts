/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { readDB, writeDB } from "../../src/utils/db";
import { FavoriteCandidate } from "../../src/types";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    if (req.method === "GET") {
      const userId = (req.query.userId as string) || "u_default";
      const db = await readDB();
      const userFavorites = db.favorites.filter((f: FavoriteCandidate) => f.userId === userId);
      return res.json(userFavorites);
    } 
    
    if (req.method === "POST") {
      const { userId = "u_default", candidate } = req.body;
      if (!candidate || !candidate.id) {
        return res.status(400).json({ error: "Candidate object is required" });
      }

      const db = await readDB();
      const exists = db.favorites.some((f: FavoriteCandidate) => f.userId === userId && f.candidateId === candidate.id);
      
      if (!exists) {
        const newFavorite: FavoriteCandidate = {
          id: `f_${Date.now()}`,
          userId,
          candidateId: candidate.id,
          candidateData: candidate,
          savedAt: new Date().toISOString()
        };
        db.favorites.push(newFavorite);
        await writeDB(db);
        return res.json({ success: true, favorite: newFavorite });
      } else {
        return res.json({ success: true, message: "Already favorited" });
      }
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err: any) {
    console.error("Favorites API failed:", err);
    return res.status(500).json({ error: "Internal server error", details: err.message });
  }
}
