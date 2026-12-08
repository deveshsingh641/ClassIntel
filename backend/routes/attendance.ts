import { Router } from "express";
import {
  AttendanceSessionModel,
  AttendanceRecordModel,
} from "@shared/schema";
import {
  authenticateToken,
  requireRole,
  AuthRequest,
  getTeacherId,
  attendanceRateLimiter,
} from "./common";

const router = Router();

function isSessionExpired(session: any): boolean {
  if (!session || session.status !== "active") return false;
  const start = new Date(session.startTime || session.date || session.createdAt).getTime();
  const durationMs = ((session.durationMinutes as number) || 60) * 60 * 1000;
  return Number.isFinite(start) && Date.now() > start + durationMs;
}

router.post("/attendance/sessions", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    const { subject, durationMinutes } = req.body as { subject?: string; durationMinutes?: number };
    if (typeof subject !== "string" || !subject.trim()) {
      return res.status(400).json({ error: "Subject is required" });
    }
    const safeDuration =
      typeof durationMinutes === "number" && Number.isFinite(durationMinutes)
        ? Math.min(240, Math.max(5, Math.round(durationMinutes)))
        : 60;

    // Generate a random 6-digit passcode for checking in
    const sessionCode = Math.floor(100000 + Math.random() * 900000).toString();

    const session = await AttendanceSessionModel.create({
      teacherId,
      teacherName: req.user!.name,
      subject: subject.trim(),
      date: new Date(),
      startTime: new Date(),
      durationMinutes: safeDuration,
      code: sessionCode,
      status: "active",
    });
    res.status(201).json({ ...session.toObject(), id: session._id });
  } catch (error) {
    console.error("Create session error:", error);
    res.status(500).json({ error: "Failed to create session" });
  }
});

router.patch("/attendance/sessions/:sessionId/close", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const existing = await AttendanceSessionModel.findById(req.params.sessionId);
    if (!existing) return res.status(404).json({ error: "Session not found" });

    if (req.user!.role === "teacher") {
      const myTeacherId = await getTeacherId(req.user!);
      if (!myTeacherId || existing.teacherId !== myTeacherId) {
        return res.status(403).json({ error: "You can only close your own attendance sessions" });
      }
    }

    existing.status = "closed";
    existing.endTime = new Date();
    await existing.save();
    res.json({ ...existing.toObject(), id: existing._id });
  } catch (error) {
    res.status(500).json({ error: "Failed to close session" });
  }
});

router.get("/attendance/sessions", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const query: any = {};
    if (req.user!.role === "teacher") {
      query.teacherId = await getTeacherId(req.user!);
    }
    const sessions = await AttendanceSessionModel.find(query).sort({ date: -1 }).limit(50).lean();

    // Auto-close any expired sessions cleanly
    const expiredIds = sessions.filter((s: any) => isSessionExpired(s)).map((s: any) => s._id);
    if (expiredIds.length > 0) {
      await AttendanceSessionModel.updateMany(
        { _id: { $in: expiredIds }, status: "active" },
        { $set: { status: "closed", endTime: new Date() } },
      ).catch(() => {});
    }

    let markedSessionIds = new Set<string>();
    if (req.user!.role === "student") {
      const myRecords = await AttendanceRecordModel.find({ studentId: req.user!.id })
        .select("sessionId")
        .lean();
      markedSessionIds = new Set(myRecords.map((r: any) => r.sessionId?.toString?.() ?? r.sessionId));
    }

    res.json(
      sessions.map((s: any) => {
        const id = s._id?.toString?.() ?? s._id;
        const effectiveStatus = expiredIds.includes(s._id) ? "closed" : s.status;
        if (req.user!.role === "student") {
          const { code: _hiddenCode, ...rest } = s;
          return {
            ...rest,
            id,
            status: effectiveStatus,
            alreadyMarked: markedSessionIds.has(id),
          };
        }
        return { ...s, id, status: effectiveStatus };
      }),
    );
  } catch (error) {
    res.status(500).json({ error: "Failed to list sessions" });
  }
});

router.post("/attendance/mark", authenticateToken, requireRole("student"), attendanceRateLimiter, async (req: AuthRequest, res) => {
  try {
    const { sessionId, code } = req.body as { sessionId?: string; code?: string };
    if (typeof sessionId !== "string" || !sessionId.trim()) {
      return res.status(400).json({ error: "sessionId is required" });
    }
    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "Verification code is required" });
    }

    const session = await AttendanceSessionModel.findById(sessionId.trim()).lean();
    if (!session) return res.status(404).json({ error: "Session not found" });
    if ((session as any).status !== "active") return res.status(400).json({ error: "Session is closed" });
    if (isSessionExpired(session)) {
      await AttendanceSessionModel.updateOne(
        { _id: sessionId.trim() },
        { $set: { status: "closed", endTime: new Date() } },
      ).catch(() => {});
      return res.status(400).json({ error: "Session has expired" });
    }

    if ((session as any).code !== code.trim()) {
      return res.status(400).json({ error: "Invalid check-in code" });
    }

    const existing = await AttendanceRecordModel.findOne({ sessionId: sessionId.trim(), studentId: req.user!.id }).lean();
    if (existing) return res.status(400).json({ error: "Attendance already marked" });

    const ip = String(req.ip || req.socket.remoteAddress || "").trim();
    const isLoopback = ip === "127.0.0.1" || ip === "::1" || ip.includes("127.0.0.1") || ip.includes("localhost");

    let isProxy = false;
    let proxyDetails = "";

    if (!isLoopback && ip) {
      const duplicateIpRecord = await AttendanceRecordModel.findOne({ sessionId: sessionId.trim(), proxyDetails: ip }).lean();
      if (duplicateIpRecord) {
        isProxy = true;
      }
      proxyDetails = ip;
    } else {
      proxyDetails = ip ? `Localhost: ${ip}` : "";
    }

    const record = await AttendanceRecordModel.create({
      sessionId: sessionId.trim(),
      studentId: req.user!.id,
      studentName: req.user!.name,
      markedAt: new Date(),
      method: "passcode",
      isProxy,
      proxyDetails,
    });
    res.status(201).json({ ...record.toObject(), id: record._id });
  } catch (error: any) {
    if (error?.code === 11000) return res.status(400).json({ error: "Attendance already marked" });
    console.error("Mark attendance error:", error);
    res.status(500).json({ error: "Failed to mark attendance" });
  }
});

router.get("/attendance/sessions/:sessionId/records", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const session = await AttendanceSessionModel.findById(req.params.sessionId).lean();
    if (!session) return res.status(404).json({ error: "Session not found" });

    if (req.user!.role === "teacher") {
      const myTeacherId = await getTeacherId(req.user!);
      if (!myTeacherId || (session as any).teacherId !== myTeacherId) {
        return res.status(403).json({ error: "You can only view attendance records for your own sessions" });
      }
    }

    const records = await AttendanceRecordModel.find({ sessionId: req.params.sessionId }).sort({ markedAt: 1 }).lean();
    res.json(records.map((r: any) => ({ ...r, id: r._id })));
  } catch (error) {
    res.status(500).json({ error: "Failed to get records" });
  }
});

router.get("/attendance/my-summary", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const records = await AttendanceRecordModel.find({ studentId: req.user!.id }).lean();
    const allSessions = await AttendanceSessionModel.find({}).lean();
    const attendedSessionIds = new Set(records.map((r: any) => r.sessionId?.toString?.() ?? r.sessionId));

    const sessionToSubject = new Map<string, string>();
    for (const session of allSessions) {
      sessionToSubject.set((session as any)._id.toString(), (session as any).subject || "Unknown");
    }

    const attendedSubjects = new Set<string>();
    for (const rec of records) {
      const subj = sessionToSubject.get(rec.sessionId?.toString?.() ?? rec.sessionId);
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

    res.json({
      attended: validAttended,
      total,
      percentage,
      subjects,
      records: records.map((r: any) => ({ ...r, id: r._id })),
    });
  } catch (error) {
    console.error("Attendance summary error:", error);
    res.status(500).json({ error: "Failed to get attendance summary" });
  }
});

export default router;
