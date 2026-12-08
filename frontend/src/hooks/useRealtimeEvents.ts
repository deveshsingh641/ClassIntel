import { useEffect } from "react";
import { queryClient } from "@/lib/queryClient";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

function buildWsUrl(token: string): string | null {
  if (typeof window === "undefined") return null;
  if (API_BASE) {
    const wsBase = API_BASE.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
    return `${wsBase}/ws?token=${encodeURIComponent(token)}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
}

const EVENT_QUERY_MAP: Record<string, string[]> = {
  "attendance:session_created": ["/api/attendance/sessions", "/api/attendance/my-summary"],
  "attendance:session_closed": ["/api/attendance/sessions", "/api/attendance/my-summary"],
  "attendance:marked": ["/api/attendance/sessions", "/api/attendance/my-summary"],
  "announcement:created": ["/api/announcements"],
  "announcement:deleted": ["/api/announcements"],
  "doubt:created": ["/api/doubts/teacher", "/api/doubts/my"],
  "doubt:answered": ["/api/doubts/teacher", "/api/doubts/my"],
  "feedback:created": ["/api/feedback/received", "/api/feedback/my", "/api/stats/public", "/api/activity/recent?limit=10"],
  "feedback:replied": ["/api/feedback/received", "/api/feedback/my"],
};

export function useRealtimeEvents(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof WebSocket === "undefined") return;
    const token = localStorage.getItem("token");
    if (!token) return;
    const url = buildWsUrl(token);
    if (!url) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByEffect = false;
    let retryDelay = 2000;

    const connect = () => {
      if (closedByEffect) return;
      try {
        socket = new WebSocket(url);
      } catch {
        return;
      }

      socket.onopen = () => {
        retryDelay = 2000;
      };

      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          const keys = EVENT_QUERY_MAP[parsed?.type];
          if (Array.isArray(keys)) {
            for (const key of keys) {
              queryClient.invalidateQueries({ queryKey: [key] });
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        if (closedByEffect) return;
        reconnectTimer = setTimeout(() => {
          retryDelay = Math.min(retryDelay * 1.5, 30000);
          connect();
        }, retryDelay);
      };
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        socket.close();
      }
    };
  }, [enabled]);
}
