import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { type Request, type Response, type NextFunction } from "express";
import jwt from "jsonwebtoken";
import multer from "multer";
import crypto from "crypto";
import fs from "fs";
import mongoose from "mongoose";
import { storage } from "../storage";
import { AuditLogModel, UserModel, AttendanceSessionModel, AttendanceRecordModel, RevokedTokenModel } from "../shared/schema";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envCandidates = [
  path.resolve(__dirname, "..", "..", ".env"),
  path.resolve(__dirname, "..", ".env"),
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "..", ".env"),
];
const envPath = envCandidates.find((p) => fs.existsSync(p));
if (envPath) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const rawJwtSecret = process.env.JWT_SECRET || process.env.SESSION_SECRET;
if (!rawJwtSecret && process.env.NODE_ENV === "production") {
  throw new Error("JWT_SECRET (or SESSION_SECRET) environment variable is required in production.");
}
export const JWT_SECRET =
  rawJwtSecret || crypto.randomBytes(32).toString("hex");

export const revokedTokenJtis = new Map<string, number>();

// Periodically prune expired revoked JTIs to prevent unbounded memory growth
setInterval(() => {
  const now = Date.now();
  revokedTokenJtis.forEach((expiresAt, jti) => {
    if (expiresAt <= now) {
      revokedTokenJtis.delete(jti);
    }
  });
}, 15 * 60 * 1000).unref();

export async function isTokenRevoked(jti: string): Promise<boolean> {
  const now = Date.now();
  const expiresAt = revokedTokenJtis.get(jti);
  if (expiresAt) {
    if (expiresAt <= now) {
      revokedTokenJtis.delete(jti);
      return false;
    }
    return true;
  }

  if (mongoose.connection.readyState === 1) {
    try {
      const persisted = await RevokedTokenModel.findOne({ jti }).select("expiresAt").lean();
      if (persisted?.expiresAt) {
        const expMs = new Date(persisted.expiresAt).getTime();
        if (expMs > now) {
          revokedTokenJtis.set(jti, expMs);
          return true;
        }
      }
    } catch {
      // Fall back safely if lookup fails
    }
  }
  return false;
}

export async function revokeTokenJti(jti: string, expiresAtMs: number): Promise<void> {
  revokedTokenJtis.set(jti, expiresAtMs);
  if (mongoose.connection.readyState === 1) {
    try {
      await RevokedTokenModel.findOneAndUpdate(
        { jti },
        { jti, expiresAt: new Date(expiresAtMs) },
        { upsert: true }
      );
    } catch {
      // In-memory map still enforces revocation immediately
    }
  }
}

export function isCastError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as any).name === "CastError");
}

export const DEFAULT_ABUSIVE_WORDS = ["idiot", "stupid", "dumb", "bastard", "bloody", "fuck", "shit"];
const ENV_ABUSE_WORDS = process.env.ABUSE_WORDS
  ? process.env.ABUSE_WORDS.split(",").map((w) => w.trim().toLowerCase()).filter(Boolean)
  : [];
export const ABUSIVE_WORDS = ENV_ABUSE_WORDS.length > 0 ? ENV_ABUSE_WORDS : DEFAULT_ABUSIVE_WORDS;

export const upload = multer({
  limits: { fileSize: 25 * 1024 * 1024 },
});

export function escapeRegex(input: string) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parsePositiveInt(value: unknown, fallback: number) {
  const n = typeof value === "string" ? parseInt(value, 10) : NaN;
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return n;
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function stripUtf8Bom(text: string): string {
  return text.replace(/^\uFEFF/, "");
}

export async function computeStudentAttendanceStats(studentId: string) {
  const [records, allSessions] = await Promise.all([
    AttendanceRecordModel.find({ studentId }).lean(),
    AttendanceSessionModel.find({}).lean(),
  ]);
  const attendedSessionIds = new Set(records.map((r: any) => r.sessionId?.toString?.() ?? r.sessionId));

  const sessionToSubject = new Map<string, string>();
  for (const session of allSessions) {
    sessionToSubject.set((session as any)._id.toString(), (session as any).subject || "Unknown");
  }

  const attendedSubjects = new Set<string>();
  for (const rec of records) {
    const subj = sessionToSubject.get((rec as any).sessionId?.toString?.() ?? (rec as any).sessionId);
    if (subj) attendedSubjects.add(subj);
  }

  const relevantSessions = allSessions.filter((session) => {
    const subj = (session as any).subject || "Unknown";
    return attendedSubjects.size === 0 || attendedSubjects.has(subj);
  });

  const subjectMap = new Map<string, { total: number; attended: number }>();
  let validAttended = 0;

  for (const session of relevantSessions) {
    const sid = (session as any)._id.toString();
    const subj = (session as any).subject || "Unknown";
    if (!subjectMap.has(subj)) subjectMap.set(subj, { total: 0, attended: 0 });
    subjectMap.get(subj)!.total++;
    if (attendedSessionIds.has(sid)) {
      subjectMap.get(subj)!.attended++;
      validAttended++;
    }
  }

  const total = relevantSessions.length;
  const percentage = total > 0 ? Math.min(100, Math.round((validAttended / total) * 100)) : 0;

  const subjects = Array.from(subjectMap.entries()).map(([subject, data]) => ({
    subject,
    totalClasses: data.total,
    attended: data.attended,
    percentage: data.total > 0 ? Math.min(100, Math.round((data.attended / data.total) * 100)) : 0,
  }));

  return {
    attended: validAttended,
    total,
    percentage,
    subjects,
    records: records.map((r: any) => ({ ...r, id: r._id })),
  };
}

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    name: string;
  };
  tokenJti?: string;
  tokenExp?: number;
  file?: any;
}

type RateLimitOptions = {
  windowMs: number;
  max: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
};

export function createRateLimiter(options: RateLimitOptions) {
  const { windowMs, max, keyGenerator, message } = options;
  const hits = new Map<string, { count: number; resetAt: number }>();

  setInterval(() => {
    const now = Date.now();
    hits.forEach((entry, key) => {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    });
  }, Math.max(windowMs, 60 * 1000)).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = keyGenerator ? keyGenerator(req) : req.ip || "unknown";

    const existing = hits.get(key);
    if (!existing || existing.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader("X-RateLimit-Limit", String(max));
      res.setHeader("X-RateLimit-Remaining", String(max - 1));
      res.setHeader("X-RateLimit-Reset", String(now + windowMs));
      return next();
    }

    existing.count += 1;
    hits.set(key, existing);

    const remaining = Math.max(0, max - existing.count);
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(existing.resetAt));

    if (existing.count > max) {
      return res.status(429).json({
        error: message || "Too many requests. Please try again later.",
      });
    }

    return next();
  };
}

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyGenerator: (req) => {
    const rawEmail = (req.body as any)?.email;
    const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
    const ip = req.ip || "unknown";
    return email ? `${ip}:${email}` : ip;
  },
  message: "Too many login attempts. Please try again later.",
});

export const qrFeedbackRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many QR feedback submissions. Please try again later.",
});

export const attendanceRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: "Too many attendance attempts. Please wait a moment.",
});

export async function authenticateToken(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Access token required" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    const jti = typeof decoded?.jti === "string" ? decoded.jti : "";
    if (jti && (await isTokenRevoked(jti))) {
      return res.status(401).json({ error: "Token has been revoked" });
    }
    const tokenUserId = decoded?.id || decoded?._id || decoded?.userId || "";
    const tokenEmail = decoded?.email || "";

    const dbUser = tokenUserId
      ? await UserModel.findById(tokenUserId).select("_id email role name status").lean()
      : tokenEmail
        ? await UserModel.findOne({ email: tokenEmail }).select("_id email role name status").lean()
        : null;

    if (!dbUser) {
      return res.status(401).json({ error: "User account no longer exists" });
    }

    if ((dbUser as any).status && (dbUser as any).status !== "active") {
      return res.status(403).json({ error: "Your account has been suspended or deactivated" });
    }

    req.user = {
      id: (dbUser as any)._id.toString(),
      email: (dbUser as any).email,
      role: (dbUser as any).role,
      name: (dbUser as any).name,
    };
    req.tokenJti = jti || undefined;
    req.tokenExp = typeof decoded?.exp === "number" ? decoded.exp : undefined;
    next();
  } catch (error) {
    console.error("Token verification error:", error instanceof Error ? error.message : String(error));
    return res.status(403).json({ error: "Invalid or expired token" });
  }
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    next();
  };
}

export async function getTeacherId(user: { id: string; name: string; role?: string }): Promise<string | null> {
  const teacherRow =
    (await storage.getTeacher(user.id)) ||
    (await storage.getTeacherByName(user.name)) ||
    (await storage.getTeacherByLooseName(user.name));
  if (teacherRow?.id) return teacherRow.id;
  return user.role === "teacher" ? user.id : null;
}

export async function recordAuditLog(
  userId: string,
  userName: string,
  userRole: string,
  action: string,
  details?: { target?: string; targetId?: string; detail?: string; ip?: string }
) {
  try {
    await AuditLogModel.create({
      userId,
      userName,
      userRole,
      action,
      target: details?.target,
      targetId: details?.targetId,
      detail: details?.detail,
      ip: details?.ip,
    });
  } catch (err) {
    console.error("[audit] Failed to write audit log:", err);
  }
}
