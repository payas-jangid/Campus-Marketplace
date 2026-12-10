import { redis } from "../config/redis.js";

/**
 * Purges all Redis keys matching a specific pattern.
 * Waits for the scan stream and all pipeline deletions to finish before resolving.
 */
export const invalidateCachePattern = async (pattern: string): Promise<void> => {
  if (redis.status !== "ready") {
    return;
  }

  return new Promise((resolve) => {
    try {
      const stream = redis.scanStream({
        match: pattern,
        count: 100,
      });

      const pendingDeletions: Promise<unknown>[] = [];

      stream.on("data", (keys: string[]) => {
        if (keys.length > 0) {
          const pipeline = redis.pipeline();
          keys.forEach((key) => pipeline.del(key));
          pendingDeletions.push(
            pipeline.exec().catch((err) => {
              console.error("Redis pipeline delete error:", err);
            }),
          );
        }
      });

      stream.on("end", async () => {
        await Promise.all(pendingDeletions);
        resolve();
      });

      stream.on("error", (err) => {
        console.error("Redis cache scan error:", err);
        resolve();
      });
    } catch (error) {
      console.error("Failed to invalidate cache pattern:", error);
      resolve();
    }
  });
};
