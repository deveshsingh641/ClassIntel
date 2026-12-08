import { Router } from "express";
import { AnnouncementModel } from "@shared/schema";
import { authenticateToken, requireRole, AuthRequest, getTeacherId } from "./common";
import { broadcastRealtimeEvent } from "../realtime";

const router = Router();

// POST /api/announcements — teacher creates announcement
router.post("/announcements", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { title, body, subject, priority, expiresAt } = (req.body || {}) as {
      title?: string; body?: string; subject?: string; priority?: string; expiresAt?: string;
    };
    if (typeof title !== "string" || typeof body !== "string" || typeof subject !== "string" || !title.trim() || !body.trim() || !subject.trim()) {
      return res.status(400).json({ error: "Title, body, and subject are required" });
    }
    const safePriority = priority || "normal";
    if (!["normal", "important", "urgent"].includes(safePriority)) {
      return res.status(400).json({ error: "Invalid priority (must be normal, important, or urgent)" });
    }
    let parsedExpiresAt: Date | undefined;
    if (expiresAt) {
      parsedExpiresAt = new Date(expiresAt);
      if (isNaN(parsedExpiresAt.getTime())) {
        return res.status(400).json({ error: "Invalid expiration date" });
      }
    }
    const teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    const teacherName = req.user!.name || "Unknown";
    const doc = await AnnouncementModel.create({
      teacherId,
      teacherName,
      title: title.trim(),
      body: body.trim(),
      subject: subject.trim(),
      priority: safePriority,
      expiresAt: parsedExpiresAt,
    });
    const payload = { ...doc.toObject(), id: doc._id };
    broadcastRealtimeEvent("announcement:created", { id: String(doc._id), priority: safePriority });
    res.status(201).json(payload);
  } catch (error: any) {
    console.error("Create announcement error:", error);
    res.status(500).json({ error: error?.message || "Failed to create announcement" });
  }
});

// GET /api/announcements — all active announcements (student/teacher)
router.get("/announcements", authenticateToken, async (_req, res) => {
  try {
    const now = new Date();
    const docs = await AnnouncementModel.find({
      $or: [{ expiresAt: { $gt: now } }, { expiresAt: { $exists: false } }, { expiresAt: null }],
    }).sort({ createdAt: -1 }).limit(50).lean();
    res.json(docs.map((d: any) => ({ ...d, id: d._id })));
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to fetch announcements" });
  }
});

// DELETE /api/announcements/:id
router.delete("/announcements/:id", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const filter: Record<string, any> = { _id: req.params.id };
    if (req.user!.role === "teacher") {
      filter.teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    }
    const doc = await AnnouncementModel.findOneAndDelete(filter);
    if (!doc) return res.status(404).json({ error: "Announcement not found or not yours" });
    broadcastRealtimeEvent("announcement:deleted", { id: req.params.id });
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to delete announcement" });
  }
});

export default router;
