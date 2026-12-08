import { type Server, type IncomingMessage } from "http";
import WebSocket, { WebSocketServer, type RawData } from "ws";
import jwt from "jsonwebtoken";
import { JWT_SECRET, isTokenRevoked } from "./routes/common";

interface ClientMeta {
  userId?: string;
  role?: string;
}

let wss: WebSocketServer | null = null;
const clientMeta = new WeakMap<WebSocket, ClientMeta>();

export function initRealtimeWebSocket(httpServer: Server): WebSocketServer {
  if (wss) return wss;

  wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", async (socket: WebSocket, req: IncomingMessage) => {
    try {
      const reqUrl = new URL(req.url || "/ws", "http://localhost");
      const token = reqUrl.searchParams.get("token");
      if (token) {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        const jti = typeof decoded?.jti === "string" ? decoded.jti : "";
        if (jti && (await isTokenRevoked(jti))) {
          socket.close(4001, "Token revoked");
          return;
        }
        clientMeta.set(socket, {
          userId: decoded?.id || decoded?._id || decoded?.userId,
          role: decoded?.role,
        });
      }
    } catch {
      // Allow anonymous/public listener without crashing socket
    }

    socket.on("message", (_data: RawData) => {
      // Keep-alive / client messages handled gracefully
    });

    socket.on("error", () => {
      // Prevent unhandled socket error crashes
    });
  });

  return wss;
}

export function broadcastRealtimeEvent(
  type: string,
  data: Record<string, unknown> = {},
  filter?: { roles?: string[]; userIds?: string[] }
): void {
  if (!wss) return;
  const payload = JSON.stringify({
    type,
    data,
    timestamp: new Date().toISOString(),
  });

  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    if (filter) {
      const meta = clientMeta.get(client);
      const roleMatch = !filter.roles || (meta?.role ? filter.roles.includes(meta.role) : false);
      const userMatch = !filter.userIds || (meta?.userId ? filter.userIds.includes(meta.userId) : false);
      if (!roleMatch && !userMatch) continue;
    }
    try {
      client.send(payload);
    } catch {
      // Ignore closed/broken socket sends
    }
  }
}

export function closeRealtimeWebSocket(): void {
  if (!wss) return;
  for (const client of wss.clients) {
    try {
      client.terminate();
    } catch {
      // ignore
    }
  }
  wss.close();
  wss = null;
}
