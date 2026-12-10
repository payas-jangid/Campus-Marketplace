import { Router, type Response } from "express";
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { getIO } from "../config/socket.js";
import { invalidateCachePattern } from "../utils/cacheInvalidator.js";

const router = Router();

const chatDetailInclude = {
  item: {
    select: {
      id: true,
      title: true,
      price: true,
      images: true,
      status: true,
      sellerId: true,
    },
  },
  seller: {
    select: { id: true, name: true, email: true, avatarUrl: true },
  },
  buyer: {
    select: { id: true, name: true, email: true, avatarUrl: true },
  },
};

// 1. UPDATE OFFER STATUS
router.patch(
  "/messages/:messageId/offer-status",
  requireAuthUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawMessageId = req.params.messageId;
      const messageId = Array.isArray(rawMessageId)
        ? rawMessageId[0]
        : rawMessageId;
      const { status } = req.body;
      const user = req.user as { id: string; name: string };

      if (!messageId) {
        return res.status(400).json({ error: "Invalid message ID" });
      }

      if (!["ACCEPTED", "REJECTED"].includes(status)) {
        return res.status(400).json({ error: "Invalid status value" });
      }

      const existingMessage = await prisma.message.findUnique({
        where: { id: messageId },
        include: {
          chat: {
            include: {
              item: { select: { id: true, status: true } },
            },
          },
        },
      });

      if (!existingMessage) {
        return res.status(404).json({ error: "Offer message not found" });
      }

      const { chat } = existingMessage;
      const isParticipant =
        chat.buyerId === user.id || chat.sellerId === user.id;
      if (!isParticipant) {
        return res
          .status(403)
          .json({ error: "You do not have access to this conversation" });
      }

      if (existingMessage.senderId === user.id) {
        return res
          .status(400)
          .json({ error: "You cannot respond to your own offer" });
      }

      if (existingMessage.type !== "OFFER") {
        return res
          .status(400)
          .json({ error: "This message is not a price offer" });
      }

      if (existingMessage.offerStatus !== "PENDING") {
        return res.status(400).json({
          error: `This offer has already been ${existingMessage.offerStatus?.toLowerCase()}`,
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedMessage = await tx.message.update({
          where: { id: messageId },
          data: { offerStatus: status },
          include: {
            sender: {
              select: { id: true, name: true, avatarUrl: true },
            },
          },
        });

        const amountLabel =
          existingMessage.offerAmount !== null
            ? `₹${existingMessage.offerAmount}`
            : "price";

        const systemMessage = await tx.message.create({
          data: {
            chatId: chat.id,
            senderId: user.id,
            type: "SYSTEM",
            content:
              status === "ACCEPTED"
                ? `${user.name} accepted the ${amountLabel} offer`
                : `${user.name} declined the ${amountLabel} offer`,
          },
          include: {
            sender: {
              select: { id: true, name: true, avatarUrl: true },
            },
          },
        });

        let itemStatusUpdated = false;
        if (status === "ACCEPTED" && chat.item.status === "AVAILABLE") {
          await tx.item.update({
            where: { id: chat.item.id },
            data: { status: "NEGOTIATING" },
          });
          itemStatusUpdated = true;
        }

        return { updatedMessage, systemMessage, itemStatusUpdated };
      });

      if (result.itemStatusUpdated) {
        await invalidateCachePattern("cache:/api/items*");
      }

      const io = getIO();
      if (io) {
        io.to(chat.id).emit("offer_updated", result.updatedMessage);
        io.to(chat.id).emit("receive_message", result.systemMessage);
        io.to(`user:${chat.buyerId}`).emit("inbox_updated", {
          chatId: chat.id,
        });
        io.to(`user:${chat.sellerId}`).emit("inbox_updated", {
          chatId: chat.id,
        });
      }

      return res.status(200).json({
        ...result.updatedMessage,
        systemMessage: result.systemMessage,
        itemStatus:
          result.itemStatusUpdated ? "NEGOTIATING" : chat.item.status,
      });
    } catch (error) {
      console.error("Error updating offer status:", error);
      return res.status(500).json({ error: "Failed to update offer status" });
    }
  },
);

// 2. CREATE OR FETCH A CHAT THREAD
router.post(
  "/",
  requireAuthUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { itemId } = req.body;
      const user = req.user as { id: string };
      const buyerId = user.id;

      if (!itemId || typeof itemId !== "string") {
        return res
          .status(400)
          .json({ error: "Missing required field: itemId" });
      }

      const item = await prisma.item.findUnique({
        where: { id: itemId },
        select: { id: true, sellerId: true, status: true },
      });

      if (!item) {
        return res.status(404).json({ error: "Listing not found" });
      }

      const sellerId = item.sellerId;

      if (buyerId === sellerId) {
        return res
          .status(400)
          .json({ error: "You cannot start a chat thread with yourself." });
      }

      let chat = await prisma.chat.findUnique({
        where: {
          itemId_buyerId: { itemId, buyerId },
        },
        include: chatDetailInclude,
      });

      if (!chat) {
        if (item.status === "SOLD") {
          return res
            .status(400)
            .json({ error: "This item has already been sold." });
        }

        chat = await prisma.chat.create({
          data: {
            itemId,
            buyerId,
            sellerId,
          },
          include: chatDetailInclude,
        });

        const io = getIO();
        if (io) {
          io.to(`user:${sellerId}`).emit("inbox_updated", {
            chatId: chat.id,
          });
        }
      }

      return res.status(200).json(chat);
    } catch (error) {
      console.error("Error creating/fetching chat thread:", error);
      return res
        .status(500)
        .json({ error: "Internal server error starting chat." });
    }
  },
);

// 3. GET ALL CHATS FOR INBOX
router.get(
  "/",
  requireAuthUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user as { id: string };
      const userId = user.id;

      const chats = await prisma.chat.findMany({
        where: {
          OR: [{ buyerId: userId }, { sellerId: userId }],
        },
        include: {
          item: {
            select: {
              id: true,
              title: true,
              price: true,
              images: true,
              status: true,
              sellerId: true,
            },
          },
          seller: {
            select: { id: true, name: true, avatarUrl: true },
          },
          buyer: {
            select: { id: true, name: true, avatarUrl: true },
          },
          messages: {
            take: 1,
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              content: true,
              type: true,
              offerAmount: true,
              offerStatus: true,
              senderId: true,
              createdAt: true,
            },
          },
        },
      });

      const sortedChats = chats.sort((a, b) => {
        const aTime = new Date(
          a.messages[0]?.createdAt ?? a.createdAt,
        ).getTime();
        const bTime = new Date(
          b.messages[0]?.createdAt ?? b.createdAt,
        ).getTime();
        return bTime - aTime;
      });

      return res.status(200).json(sortedChats);
    } catch (error) {
      console.error("Error fetching user chats:", error);
      return res.status(500).json({ error: "Failed to fetch inbox." });
    }
  },
);

// 4. GET SINGLE CHAT METADATA
router.get(
  "/:chatId",
  requireAuthUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawChatId = req.params.chatId;
      const chatId = Array.isArray(rawChatId) ? rawChatId[0] : rawChatId;
      const user = req.user as { id: string };

      if (!chatId) {
        return res.status(400).json({ error: "Invalid chatId parameter." });
      }

      const chat = await prisma.chat.findUnique({
        where: { id: chatId },
        include: chatDetailInclude,
      });

      if (!chat) {
        return res.status(404).json({ error: "Chat thread not found." });
      }

      if (chat.buyerId !== user.id && chat.sellerId !== user.id) {
        return res
          .status(403)
          .json({ error: "You do not have access to this chat." });
      }

      return res.status(200).json(chat);
    } catch (error) {
      console.error("Error fetching chat details:", error);
      return res.status(500).json({ error: "Failed to fetch chat details." });
    }
  },
);

// 5. GET MESSAGES FOR A CHAT
router.get(
  "/:chatId/messages",
  requireAuthUser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawChatId = req.params.chatId;
      const chatId = Array.isArray(rawChatId) ? rawChatId[0] : rawChatId;
      const user = req.user as { id: string };

      if (!chatId) {
        return res.status(400).json({ error: "Invalid chatId parameter." });
      }

      const chat = await prisma.chat.findUnique({
        where: { id: chatId },
        select: { buyerId: true, sellerId: true },
      });

      if (!chat) {
        return res.status(404).json({ error: "Chat thread not found." });
      }

      if (chat.buyerId !== user.id && chat.sellerId !== user.id) {
        return res
          .status(403)
          .json({ error: "You do not have access to these messages." });
      }

      const messages = await prisma.message.findMany({
        where: { chatId },
        orderBy: { createdAt: "desc" },
        include: {
          sender: {
            select: { id: true, name: true, avatarUrl: true },
          },
        },
      });

      return res.status(200).json(messages);
    } catch (error) {
      console.error("Error fetching messages:", error);
      return res.status(500).json({ error: "Failed to fetch chat messages." });
    }
  },
);

export default router;
