import { io, Socket } from "socket.io-client";
import { API_BASE_URL } from "./api";

export const socket: Socket = io(API_BASE_URL, {
  autoConnect: false,
  transports: ["websocket", "polling"],
  extraHeaders: {
    "ngrok-skip-browser-warning": "true",
  },
});

let lastToken: string | null = null;

export function ensureSocketConnected(token: string | null) {
  if (!token) return;

  if (socket.connected && lastToken === token) {
    return;
  }

  lastToken = token;
  socket.auth = { token };

  if (socket.connected) {
    socket.disconnect();
  }
  socket.connect();
}

export function disconnectSocket() {
  lastToken = null;
  if (socket.connected) {
    socket.disconnect();
  }
}
