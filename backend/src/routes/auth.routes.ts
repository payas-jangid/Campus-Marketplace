import { Router, type Response } from "express";
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { prisma } from "../config/db.js";

const router = Router();

/**
 * GET /api/auth/me
 * Returns the logged-in user's PostgreSQL record along with marketplace summary stats.
 */
router.get(
  "/me",
  requireAuthUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user.id as string;

      const [activeListings, soldListings, totalChats] = await Promise.all([
        prisma.item.count({
          where: {
            sellerId: userId,
            status: { in: ["AVAILABLE", "NEGOTIATING"] },
          },
        }),
        prisma.item.count({
          where: {
            sellerId: userId,
            status: "SOLD",
          },
        }),
        prisma.chat.count({
          where: {
            OR: [{ buyerId: userId }, { sellerId: userId }],
          },
        }),
      ]);

      return res.json({
        message: "Authenticated successfully",
        user: req.user,
        stats: {
          activeListings,
          soldListings,
          totalChats,
        },
      });
    } catch (error) {
      console.error("Error fetching /api/auth/me:", error);
      return res.json({
        message: "Authenticated successfully",
        user: req.user,
        stats: {
          activeListings: 0,
          soldListings: 0,
          totalChats: 0,
        },
      });
    }
  },
);

export default router;
