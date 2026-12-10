import dotenv from "dotenv";
dotenv.config();
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import { clerkMiddleware } from "@clerk/express";
import { verifyToken } from "@clerk/backend";
import "./config/redis.js";

import authRoutes from "./routes/auth.routes.js";
import webhookRoutes from "./routes/webhook.routes.js";
import itemRoutes from "./routes/item.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import { prisma } from "./config/db.js";
import { setIO } from "./config/socket.js";
import { invalidateCachePattern } from "./utils/cacheInvalidator.js";

const app = express();
const httpServer = createServer(app);

export const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});
setIO(io);

app.use(cors());

app.use("/api/webhooks", webhookRoutes);

app.use(express.json());
app.use(clerkMiddleware());
app.use("/api/items", itemRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/chat", chatRoutes);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error("Authentication error: Token missing"));

    const decoded = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY,
    });

    const dbUser = await prisma.user.findUnique({
      where: { clerkId: decoded.sub },
      select: { id: true, name: true },
    });

    if (!dbUser) return next(new Error("User not found in database"));

    socket.data.userId = dbUser.id;
    socket.data.userName = dbUser.name;
    next();
  } catch (error) {
    console.error("Socket Auth Error:", error);
    next(new Error("Authentication error: Invalid token"));
  }
});

io.on("connection", (socket) => {
  const userId = socket.data.userId as string;
  socket.join(`user:${userId}`);

  socket.on("join_room", async (chatId: string) => {
    try {
      if (!chatId || typeof chatId !== "string") return;

      const chat = await prisma.chat.findUnique({
        where: { id: chatId },
        select: { buyerId: true, sellerId: true },
      });

      if (!chat) return;
      if (chat.buyerId !== userId && chat.sellerId !== userId) return;

      socket.join(chatId);
    } catch (err) {
      console.error("Error joining room:", err);
    }
  });

  socket.on("typing_start", (chatId: string) => {
    if (!chatId || typeof chatId !== "string") return;
    if (socket.rooms.has(chatId)) {
      socket.to(chatId).emit("user_typing", {
        chatId,
        userId,
        name: socket.data.userName,
      });
    }
  });

  socket.on("typing_stop", (chatId: string) => {
    if (!chatId || typeof chatId !== "string") return;
    if (socket.rooms.has(chatId)) {
      socket.to(chatId).emit("user_stop_typing", {
        chatId,
        userId,
      });
    }
  });

  socket.on("send_message", async (data) => {
    const { chatId, content, type, offerAmount } = data ?? {};
    const verifiedSenderId = userId;

    try {
      if (!chatId || typeof chatId !== "string") return;

      const chat = await prisma.chat.findUnique({
        where: { id: chatId },
        include: {
          item: { select: { id: true, status: true } },
        },
      });

      if (!chat) return;
      if (chat.buyerId !== verifiedSenderId && chat.sellerId !== verifiedSenderId) {
        return;
      }

      const msgType = type === "OFFER" ? "OFFER" : "TEXT";
      const cleanContent =
        typeof content === "string" ? content.trim() : "";

      if (msgType === "TEXT" && !cleanContent) return;

      let parsedAmount: number | null = null;
      if (msgType === "OFFER") {
        parsedAmount = Number(offerAmount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
      }

      const savedMessage = await prisma.message.create({
        data: {
          chatId,
          senderId: verifiedSenderId,
          content:
            msgType === "OFFER"
              ? cleanContent || `Offered ₹${parsedAmount}`
              : cleanContent,
          type: msgType,
          offerAmount: parsedAmount,
          offerStatus: msgType === "OFFER" ? "PENDING" : null,
        },
        include: {
          sender: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
            },
          },
        },
      });

      if (msgType === "OFFER" && chat.item.status === "AVAILABLE") {
        await prisma.item.update({
          where: { id: chat.item.id },
          data: { status: "NEGOTIATING" },
        });
        await invalidateCachePattern("cache:/api/items*");
      }

      io.to(chatId).emit("receive_message", savedMessage);
      io.to(`user:${chat.buyerId}`).emit("inbox_updated", { chatId });
      io.to(`user:${chat.sellerId}`).emit("inbox_updated", { chatId });
    } catch (err) {
      console.error("Failed to save message via socket:", err);
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err);
  if (!res.headersSent) {
    res.status(500).json({ error: err.message || "Server error" });
  }
});

const PORT = process.env.PORT || 5000;

httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
