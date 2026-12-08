import { Router, type Request, type Response } from "express";
import { z } from "zod";
import crypto from "crypto";
import { storage } from "../storage";
import {
  FeedbackModel,
  FeedbackFlagModel,
  ReplyModel,
  insertFeedbackSchema,
  insertReplySchema
} from "@shared/schema";
import {
  authenticateToken,
  requireRole,
  AuthRequest,
  ABUSIVE_WORDS,
  escapeRegex,
  parsePositiveInt,
  getTeacherId,
  qrFeedbackRateLimiter,
} from "./common";
import { broadcastRealtimeEvent } from "../realtime";

const router = Router();

router.get("/feedback/teacher/:teacherId/summary", async (req, res) => {
  try {
    const { teacherId } = req.params;

    const [total, avgAgg, distAgg, commentAgg, unreadCount, resolvedCount, teacherRepliedAgg] = await Promise.all([
      FeedbackModel.countDocuments({ teacherId }),
      FeedbackModel.aggregate([
        { $match: { teacherId } },
        {
          $group: {
            _id: null,
            averageRating: { $avg: "$rating" },
            positiveCount: {
              $sum: {
                $cond: [{ $gte: ["$rating", 4] }, 1, 0],
              },
            },
            students: { $addToSet: "$studentId" },
          },
        },
        {
          $project: {
            _id: 0,
            averageRating: { $ifNull: ["$averageRating", 0] },
            positiveCount: { $ifNull: ["$positiveCount", 0] },
            uniqueStudents: { $size: { $ifNull: ["$students", []] } },
          },
        },
      ]),
      FeedbackModel.aggregate([
        { $match: { teacherId } },
        { $group: { _id: "$rating", count: { $sum: 1 } } },
      ]),
      FeedbackModel.aggregate([
        { $match: { teacherId, comment: { $type: "string", $ne: "" } } },
        { $project: { len: { $strLenCP: "$comment" } } },
        { $group: { _id: null, avgCommentLength: { $avg: "$len" } } },
        { $project: { _id: 0, avgCommentLength: { $ifNull: ["$avgCommentLength", 0] } } },
      ]),
      FeedbackModel.countDocuments({
        teacherId,
        $or: [{ readAt: { $exists: false } }, { readAt: null }],
      }),
      FeedbackModel.countDocuments({ teacherId, resolvedAt: { $exists: true, $ne: null } }),
      FeedbackModel.find({ teacherId }).select("_id readAt resolvedAt").lean().then(async (fbs: any[]) => {
        if (fbs.length === 0) return 0;
        const fbIds = fbs.map((f) => f._id.toString());
        const repliedIds = new Set(
          (await ReplyModel.distinct("feedbackId", { feedbackId: { $in: fbIds }, userRole: { $in: ["teacher", "admin"] } }))
            .map((id: any) => id?.toString?.() ?? String(id)),
        );
        return fbs.filter((f) => f.readAt || f.resolvedAt || repliedIds.has(f._id.toString())).length;
      }),
    ]);

    const avgRow = (avgAgg?.[0] || {}) as {
      averageRating?: number;
      positiveCount?: number;
      uniqueStudents?: number;
    };

    const distMap = new Map<number, number>(
      (distAgg || [])
        .filter((r: any) => typeof r?._id === "number")
        .map((r: any) => [r._id as number, r.count as number]),
    );
    const ratingDistribution = [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: distMap.get(rating) ?? 0,
    }));

    const avgCommentLength = Number((commentAgg?.[0] as any)?.avgCommentLength ?? 0);

    const [recentRows, olderRows] = await Promise.all([
      FeedbackModel.find({ teacherId }).sort({ createdAt: -1 }).limit(20).select("rating").lean(),
      FeedbackModel.find({ teacherId }).sort({ createdAt: -1 }).skip(20).limit(20).select("rating").lean(),
    ]);
    const recentAvg =
      recentRows.length > 0
        ? recentRows.reduce((sum: number, r: any) => sum + (r.rating ?? 0), 0) / recentRows.length
        : 0;
    const olderAvg =
      olderRows.length > 0
        ? olderRows.reduce((sum: number, r: any) => sum + (r.rating ?? 0), 0) / olderRows.length
        : 0;
    const ratingTrend = recentRows.length > 0 && olderRows.length > 0 ? recentAvg - olderAvg : 0;

    const responseRate = total > 0 ? Math.min(100, Math.round((teacherRepliedAgg / total) * 100)) : 0;

    const rubricDocs = await FeedbackModel.find({
      teacherId,
      $or: [
        { "rubric.clarity": { $gte: 1 } },
        { "rubric.pacing": { $gte: 1 } },
        { "rubric.examples": { $gte: 1 } },
        { "rubric.support": { $gte: 1 } },
      ],
    })
      .select("rubric")
      .lean();

    const avgDim = (key: "clarity" | "pacing" | "examples" | "support") => {
      const vals = rubricDocs
        .map((d: any) => d?.rubric?.[key])
        .filter((v: unknown): v is number => typeof v === "number" && v >= 1 && v <= 5);
      return vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;
    };

    const rubricAverages = {
      clarity: avgDim("clarity"),
      pacing: avgDim("pacing"),
      examples: avgDim("examples"),
      support: avgDim("support"),
      sampleCount: rubricDocs.length,
    };

    res.json({
      total,
      averageRating: Number(avgRow.averageRating ?? 0),
      positiveCount: Number(avgRow.positiveCount ?? 0),
      uniqueStudents: Number(avgRow.uniqueStudents ?? 0),
      unreadCount,
      resolvedCount,
      respondedCount: teacherRepliedAgg,
      responseRate,
      avgCommentLength,
      ratingDistribution,
      ratingTrend,
      rubricAverages,
    });
  } catch (error) {
    console.error("Get teacher feedback summary error:", error);
    res.status(500).json({ error: "Failed to get teacher feedback summary" });
  }
});

router.get("/feedback/teacher/:teacherId/paged", async (req, res) => {
  try {
    const { teacherId } = req.params;
    const page = parsePositiveInt(req.query.page, 1);
    const limit = Math.min(100, parsePositiveInt(req.query.limit, 20));
    const minRating = typeof req.query.minRating === "string" ? parseFloat(req.query.minRating) : 0;
    const maxRating = typeof req.query.maxRating === "string" ? parseFloat(req.query.maxRating) : 5;
    const subject = typeof req.query.subject === "string" ? req.query.subject.trim() : "";
    const hasComment = req.query.hasComment === "true";
    const sortBy = typeof req.query.sortBy === "string" ? req.query.sortBy : "newest";

    const query: any = { teacherId };
    if (Number.isFinite(minRating) || Number.isFinite(maxRating)) {
       query.rating = {
         $gte: Number.isFinite(minRating) ? minRating : 0,
         $lte: Number.isFinite(maxRating) ? maxRating : 5,
       };
    }
    if (subject && subject !== "all") {
      query.subject = subject;
    }
    if (hasComment) {
      query.comment = { $exists: true, $ne: "" };
    }

    const sortOptions: any = {};
    switch (sortBy) {
      case "oldest": sortOptions.createdAt = 1; break;
      case "rating-desc": sortOptions.rating = -1; break;
      case "rating-asc": sortOptions.rating = 1; break;
      case "newest": default: sortOptions.createdAt = -1; break;
    }

    const skip = (page - 1) * limit;

    const [itemsRaw, total] = await Promise.all([
      FeedbackModel.find(query).sort(sortOptions).skip(skip).limit(limit).lean(),
      FeedbackModel.countDocuments(query),
    ]);

    const items = itemsRaw.map((item: any) => {
      const commentLen = (item.comment || "").length;
      const qualityScore = Math.min(5, Math.max(1, Math.round((commentLen / 50) + item.rating / 2)));
      const hasComment = commentLen > 0;
      const isAnon = !!item.isAnonymous;
      return {
        ...item,
        studentId: isAnon ? undefined : item.studentId,
        studentName: isAnon ? "Anonymous Student" : item.studentName,
        id: (item.id ?? item._id)?.toString?.() ?? item._id ?? item.id,
        qualityScore,
        commentLength: commentLen,
        hasComment,
      };
    });

    res.json({ items, total, page, limit });
  } catch (error) {
    console.error("Get teacher feedback paged error:", error);
    res.status(500).json({ error: "Failed to get teacher feedback" });
  }
});

router.get("/feedback/my-submissions", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const teacherIds = await storage.getStudentFeedbackTeachers(req.user!.id);
    res.json(teacherIds);
  } catch (error) {
    console.error("Get submissions error:", error);
    res.status(500).json({ error: "Failed to get submissions" });
  }
});

router.get("/feedback/my", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const [feedbackList, teachersList] = await Promise.all([
      storage.getFeedbackByStudent(req.user!.id),
      storage.getTeachers(),
    ]);

    const teacherMap = new Map<string, typeof teachersList[number]>();
    for (const t of teachersList) {
      const id = (t as any).id;
      const _id = (t as any)._id;
      if (id) teacherMap.set(id, t);
      if (_id) teacherMap.set(_id, t);
    }

    const result = feedbackList.map((fb) => {
      const teacher = teacherMap.get(fb.teacherId);
      return {
        ...fb,
        teacherName: teacher?.name || "Unknown Teacher",
        department: teacher?.department || null,
        subject: teacher?.subject || null,
      };
    });

    res.json(result);
  } catch (error) {
    console.error("Get my feedback error:", error);
    res.status(500).json({ error: "Failed to get your feedback" });
  }
});

router.post("/feedback/:feedbackId/read", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { feedbackId } = req.params;
    const existing = await storage.getFeedbackById(feedbackId);
    if (!existing) {
      return res.status(404).json({ error: "Feedback not found" });
    }
    if (req.user!.role === "teacher") {
      const myTeacherId = await getTeacherId(req.user!);
      if (!myTeacherId || existing.teacherId !== myTeacherId) {
        return res.status(403).json({ error: "You can only mark your own feedback as read" });
      }
    }
    const updated = await storage.markFeedbackRead(feedbackId);
    res.json({ feedback: updated || existing });
  } catch (error) {
    console.error("Mark feedback read error:", error);
    res.status(500).json({ error: "Failed to mark feedback as read" });
  }
});

router.post("/feedback/:feedbackId/flag", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { feedbackId } = req.params;
    const existing = await storage.getFeedbackById(feedbackId);
    if (!existing) {
      return res.status(404).json({ error: "Feedback not found" });
    }
    const { reason } = (req.body || {}) as { reason?: string };
    await storage.createFeedbackFlag({
      feedbackId,
      userId: req.user!.id,
      reason: typeof reason === "string" ? reason.trim().slice(0, 500) : null,
    });
    res.json({ ok: true });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(400).json({ error: "You have already flagged this feedback" });
    }
    console.error("Flag feedback error:", error);
    res.status(500).json({ error: "Failed to flag feedback" });
  }
});

router.get("/feedback/flags", authenticateToken, requireRole("admin"), async (req: AuthRequest, res) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const flags = await storage.getFeedbackFlagsDetailed(status);
    res.json(flags);
  } catch (error) {
    console.error("Get feedback flags error:", error);
    res.status(500).json({ error: "Failed to get feedback flags" });
  }
});

router.post("/feedback/flags/:flagId/status", authenticateToken, requireRole("admin"), async (req: AuthRequest, res) => {
  try {
    const { flagId } = req.params;
    const { status } = (req.body || {}) as { status?: string };
    const validStatuses = ["open", "reviewed", "dismissed", "resolved"];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ error: "Valid flag status is required (open, reviewed, dismissed, resolved)" });
    }
    const existingFlag = await FeedbackFlagModel.findById(flagId).lean();
    if (!existingFlag) {
      return res.status(404).json({ error: "Flag not found" });
    }
    await storage.updateFeedbackFlagStatus(flagId, status);
    res.json({ ok: true });
  } catch (error) {
    console.error("Update feedback flag status error:", error);
    res.status(500).json({ error: "Failed to update flag status" });
  }
});

router.post("/feedback/:feedbackId/resolve", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const { feedbackId } = req.params;
    const updated = await storage.markFeedbackResolved(feedbackId, req.user!.id);
    if (!updated) {
      return res.status(404).json({ error: "Feedback not found" });
    }
    res.json({ feedback: updated });
  } catch (error) {
    console.error("Mark feedback resolved error:", error);
    res.status(500).json({ error: "Failed to mark feedback as resolved" });
  }
});

router.post("/feedback", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const rawComment = req.body?.comment;
    const rawDoubt = req.body?.doubt;
    const body = {
      ...req.body,
      comment: typeof rawComment === "string" && rawComment.trim() ? rawComment.trim() : undefined,
      doubt: typeof rawDoubt === "string" && rawDoubt.trim() ? rawDoubt.trim() : undefined,
    };

    const data = insertFeedbackSchema.parse(body);
    const studentId = req.user?.id || (req.user as any)?._id || (req.user as any)?.userId;
    if (!studentId) {
      return res.status(401).json({ error: "User context missing. Please log in again." });
    }

    if (data.comment) {
      const lower = data.comment.toLowerCase();
      const hasAbuse = ABUSIVE_WORDS.some((w) => lower.includes(w));
      if (hasAbuse) {
        return res.status(400).json({ error: "Please remove inappropriate language from your feedback before submitting." });
      }
    }
    
    const teacher = await storage.getTeacher(data.teacherId);
    if (!teacher) {
      return res.status(404).json({ error: "Teacher not found" });
    }

    const teacherId = (teacher as any).id || (teacher as any)._id || data.teacherId;

    const hasExisting = await storage.hasFeedback(teacherId, studentId);
    if (hasExisting) {
      return res.status(400).json({ error: "You have already submitted feedback for this teacher" });
    }

    const anonymous = !!((body as any).isAnonymous ?? (body as any).anonymous);

    const feedbackData: Parameters<typeof storage.createFeedback>[0] = {
      teacherId,
      rating: data.rating,
      rubric: data.rubric,
      comment: data.comment || undefined,
      studentId,
      studentName: anonymous ? "Anonymous Student" : req.user!.name,
      isAnonymous: anonymous,
      subject: teacher.subject,
    };
    
    const newFeedback = await storage.createFeedback(feedbackData);

    if (body.doubt) {
      await storage.createDoubt({
        teacherId,
        studentId,
        studentName: anonymous ? "Anonymous Student" : req.user!.name,
        question: body.doubt,
      });
    }

    broadcastRealtimeEvent("feedback:created", { teacherId, feedbackId: newFeedback.id });
    res.status(201).json(newFeedback);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message, details: error.errors });
    }
    console.error("Create feedback error:", error);
    res.status(500).json({ error: "Failed to submit feedback", message: error instanceof Error ? error.message : "Unknown error" });
  }
});

router.post("/qr-feedback/:teacherId", qrFeedbackRateLimiter, async (req: Request, res: Response) => {
  try {
    const { teacherId } = req.params;
    const { rating: rawRating, comment } = (req.body || {}) as { rating?: number | string; comment?: string };
    const rating =
      typeof rawRating === "number"
        ? rawRating
        : typeof rawRating === "string" && /^[1-5]$/.test(rawRating.trim())
          ? Number(rawRating.trim())
          : NaN;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "Rating must be a whole number between 1 and 5" });
    }

    const safeComment = typeof comment === "string" && comment.trim() ? comment.trim() : undefined;

    if (safeComment) {
      const lower = safeComment.toLowerCase();
      const hasAbuse = ABUSIVE_WORDS.some((w) => lower.includes(w));
      if (hasAbuse) {
        return res.status(400).json({ error: "Please remove inappropriate language from your feedback before submitting." });
      }
    }

    const teacher = await storage.getTeacher(teacherId);
    if (!teacher) {
      return res.status(404).json({ error: "Teacher not found" });
    }

    const feedbackData: Parameters<typeof storage.createFeedback>[0] = {
      teacherId,
      studentId: `qr:${crypto.randomUUID()}`,
      studentName: "QR Student",
      isAnonymous: true,
      isQrFeedback: true,
      rating,
      comment: safeComment,
      subject: teacher.subject,
    };

    const newFeedback = await storage.createFeedback(feedbackData);
    res.status(201).json({ ...newFeedback, studentId: undefined });
  } catch (error) {
    console.error("QR feedback error:", error);
    res.status(500).json({ error: "Failed to submit QR feedback" });
  }
});

router.get("/feedback/received", authenticateToken, requireRole("teacher"), async (req: AuthRequest, res) => {
  try {
    const teacherRow =
      (await storage.getTeacher(req.user!.id)) ||
      (await storage.getTeacherByName(req.user!.name)) ||
      (await storage.getTeacherByLooseName(req.user!.name));
    if (!teacherRow) {
      return res.json({ items: [], total: 0, page: 1, limit: 20 });
    }

    const page = parsePositiveInt(req.query.page, 1);
    const limit = Math.min(100, parsePositiveInt(req.query.limit, 20));
    const minRating = typeof req.query.minRating === "string" ? parseFloat(req.query.minRating) : 0;
    const subject = typeof req.query.subject === "string" ? req.query.subject.trim() : "";
    const sortBy = typeof req.query.sortBy === "string" ? req.query.sortBy : "recent";
    const searchQuery = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const query: any = { teacherId: teacherRow.id };

    if (minRating > 0) {
      query.rating = { $gte: minRating };
    }

    if (subject) {
      const safeSub = escapeRegex(subject);
      query.subject = { $regex: safeSub, $options: "i" };
    }

    if (searchQuery) {
      const safeQuery = escapeRegex(searchQuery);
      query.$or = [
        { comment: { $regex: safeQuery, $options: "i" } },
        { studentName: { $regex: safeQuery, $options: "i" } },
        { subject: { $regex: safeQuery, $options: "i" } },
      ];
    }

    const sortOptions: any = {};
    switch (sortBy) {
      case "oldest": sortOptions.createdAt = 1; break;
      case "rating-high": sortOptions.rating = -1; break;
      case "rating-low": sortOptions.rating = 1; break;
      case "recent": default: sortOptions.createdAt = -1; break;
    }

    const skip = (page - 1) * limit;

    const [feedbackList, total] = await Promise.all([
      FeedbackModel.find(query).sort(sortOptions).skip(skip).limit(limit).lean(),
      FeedbackModel.countDocuments(query),
    ]);

    const withInsights = feedbackList.map((item) => {
      const commentLen = (item.comment || "").length;
      const qualityScore = Math.min(5, Math.max(1, Math.round((commentLen / 50) + item.rating / 2)));
      const hasComment = commentLen > 0;
      const isAnon = !!item.isAnonymous;
      return {
        ...item,
        studentId: isAnon ? undefined : item.studentId,
        studentName: isAnon ? "Anonymous Student" : item.studentName,
        id: (item as any)._id?.toString() || (item as any).id,
        qualityScore,
        commentLength: commentLen,
        hasComment,
      };
    });

    res.json({ items: withInsights, total, page, limit });
  } catch (error) {
    console.error("Get teacher feedback error:", error);
    res.status(500).json({ error: "Failed to get teacher feedback" });
  }
});

// Reply Routes
router.get("/feedback/:feedbackId/replies", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const [fb, replies] = await Promise.all([
      storage.getFeedbackById(req.params.feedbackId),
      storage.getRepliesByFeedback(req.params.feedbackId),
    ]);
    if (!fb) {
      return res.status(404).json({ error: "Feedback not found" });
    }
    const sanitized = replies.map((r) => {
      if (fb.isAnonymous && r.userId === fb.studentId && req.user!.id !== fb.studentId) {
        return {
          ...r,
          userId: "",
          userName: "Anonymous Student",
        };
      }
      return r;
    });
    res.json(sanitized);
  } catch (error) {
    console.error("Get replies error:", error);
    res.status(500).json({ error: "Failed to get replies" });
  }
});

router.post("/feedback/:feedbackId/replies", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const fb = await storage.getFeedbackById(req.params.feedbackId);
    if (!fb) {
      return res.status(404).json({ error: "Feedback not found" });
    }
    if (req.user!.role === "student" && fb.studentId !== req.user!.id) {
      return res.status(403).json({ error: "You can only reply to your own feedback" });
    }
    if (req.user!.role === "teacher") {
      const myTeacherId = await getTeacherId(req.user!);
      if (!myTeacherId || fb.teacherId !== myTeacherId) {
        return res.status(403).json({ error: "You can only reply to feedback addressed to you" });
      }
    }

    const maskAnonAuthor = fb.isAnonymous && req.user!.id === fb.studentId;
    const data = insertReplySchema.parse({
      ...req.body,
      feedbackId: req.params.feedbackId,
      userId: req.user!.id,
      userName: maskAnonAuthor ? "Anonymous Student" : req.user!.name,
      userRole: req.user!.role,
    });
    
    const reply = await storage.createReply(data);
    broadcastRealtimeEvent("feedback:replied", { feedbackId: req.params.feedbackId });
    res.status(201).json(reply);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message });
    }
    console.error("Create reply error:", error);
    res.status(500).json({ error: "Failed to create reply" });
  }
});

router.delete("/replies/:replyId", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const deleted = await storage.deleteReply(
      req.params.replyId,
      req.user!.id,
      req.user!.role === "admin",
    );
    if (!deleted) {
      return res.status(404).json({ error: "Reply not found or not authorized" });
    }
    res.json({ message: "Reply deleted successfully" });
  } catch (error) {
    console.error("Delete reply error:", error);
    res.status(500).json({ error: "Failed to delete reply" });
  }
});

// Favorites Routes
router.get("/favorites/my", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const items = await storage.getFavoritesByStudent(req.user!.id);
    res.json(items.map((f) => f.teacherId));
  } catch (error) {
    console.error("Get favorites error:", error);
    res.status(500).json({ error: "Failed to get favorites" });
  }
});

router.post("/favorites/:teacherId", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    const teacher = await storage.getTeacher(teacherId);
    if (!teacher) {
      return res.status(404).json({ error: "Teacher not found" });
    }
    const favorite = await storage.addFavorite(req.user!.id, teacherId);
    res.status(201).json(favorite);
  } catch (error) {
    console.error("Add favorite error:", error);
    res.status(500).json({ error: "Failed to add favorite" });
  }
});

router.delete("/favorites/:teacherId", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    await storage.removeFavorite(req.user!.id, teacherId);
    res.json({ success: true });
  } catch (error) {
    console.error("Remove favorite error:", error);
    res.status(500).json({ error: "Failed to remove favorite" });
  }
});

export default router;
