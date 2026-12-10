import type { NextFunction, Request, Response } from "express";
import { redis } from "../config/redis.js";

function buildSortedQuery(query: Request["query"]): string {
  const entries = Object.entries(query).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(entries));
}

export const checkCache = (ttlSeconds = 300) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (redis.status !== "ready") {
      res.setHeader("X-Cache", "BYPASS");
      return next();
    }

    const cacheKey = `cache:${req.baseUrl || ""}${req.path}:${buildSortedQuery(req.query)}`;

    try {
      const cachedData = await redis.get(cacheKey);

      if (cachedData) {
        res.setHeader("X-Cache", "HIT");
        return res.status(200).json(JSON.parse(cachedData));
      }

      res.setHeader("X-Cache", "MISS");
      const originalJson = res.json.bind(res);

      res.json = (body: unknown) => {
        if (res.statusCode >= 200 && res.statusCode < 300 && redis.status === "ready") {
          redis
            .set(cacheKey, JSON.stringify(body), "EX", ttlSeconds)
            .catch((err) => {
              console.error("Redis set error:", err);
            });
        }
        return originalJson(body);
      };
      next();
    } catch (error) {
      console.error("Redis cache error, skipping to DB:", error);
      next(); // Degrade gracefully: proceed to database on cache failure
    }
  };
};
