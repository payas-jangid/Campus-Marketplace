import { RateLimiterRedis } from "rate-limiter-flexible";
import { getAuth } from "@clerk/express";
import { redis } from "../config/redis.js";
import type { Request, Response, NextFunction } from "express";

export const generalLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: "rl_general",
  points: 100,
  duration: 60,
});

export const createListingLimiter = new RateLimiterRedis({
  storeClient: redis,
  keyPrefix: "rl_create_item",
  points: 10,
  duration: 600,
  blockDuration: 300,
});

export const rateLimitMiddleware = (limiter: RateLimiterRedis) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (redis.status !== "ready") {
      return next();
    }

    let authUserId: string | null | undefined;
    try {
      authUserId = getAuth(req)?.userId;
    } catch {
      authUserId = undefined;
    }

    const key = authUserId || (req as any).user?.id || req.ip || "anonymous";

    try {
      await limiter.consume(key);
      next();
    } catch (rejRes: any) {
      if (rejRes && typeof rejRes === "object" && "msBeforeNext" in rejRes) {
        const retrySecs = Math.max(1, Math.round(rejRes.msBeforeNext / 1000));
        res.set("Retry-After", String(retrySecs));
        return res.status(429).json({
          error: "Too Many Requests",
          message: `Rate limit exceeded. Please try again in ${retrySecs} seconds.`,
        });
      }

      console.error("Rate limiter store error, allowing request:", rejRes);
      next();
    }
  };
};
