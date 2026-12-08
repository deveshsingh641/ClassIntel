import { Router } from "express";
import { AssignmentModel, AssignmentSubmissionModel } from "@shared/schema";
import { authenticateToken, requireRole, AuthRequest, getTeacherId } from "./common";

const router = Router();

// POST /api/assignments — teacher creates assignment
router.post("/assignments", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { title, description, subject, dueDate, maxMarks } = req.body as {
      title?: string; description?: string; subject?: string; dueDate?: string; maxMarks?: number;
    };
    if (typeof title !== "string" || typeof description !== "string" || typeof subject !== "string" || !title.trim() || !description.trim() || !subject.trim() || !dueDate) {
      return res.status(400).json({ error: "Title, description, subject, and dueDate are required" });
    }
    const parsedDue = new Date(dueDate);
    if (isNaN(parsedDue.getTime())) {
      return res.status(400).json({ error: "Invalid dueDate" });
    }
    const safeMaxMarks = maxMarks !== undefined ? Number(maxMarks) : 100;
    if (!Number.isFinite(safeMaxMarks) || safeMaxMarks < 1 || safeMaxMarks > 1000) {
      return res.status(400).json({ error: "maxMarks must be between 1 and 1000" });
    }
    const teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    const doc = await AssignmentModel.create({
      teacherId,
      teacherName: req.user!.name || "Unknown",
      title: title.trim(),
      description: description.trim(),
      subject: subject.trim(),
      dueDate: parsedDue,
      maxMarks: safeMaxMarks,
    });
    res.status(201).json({ ...doc.toObject(), id: doc._id });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to create assignment" });
  }
});

// GET /api/assignments — list assignments (student sees active, teacher sees own, admin sees all)
router.get("/assignments", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const role = req.user!.role;
    let query: Record<string, unknown> = { isActive: true };

    if (role === "teacher") {
      const teacherId = await getTeacherId(req.user!);
      query = teacherId ? { teacherId } : { teacherId: req.user!.id };
    } else if (role === "admin") {
      query = {};
    }

    const docs = await AssignmentModel.find(query).sort({ dueDate: 1 }).lean();
    res.json(docs.map((d: any) => ({ ...d, id: d._id })));
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to fetch assignments" });
  }
});

// PATCH /api/assignments/:id/toggle — teacher/admin toggles assignment
router.patch("/assignments/:id/toggle", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const filter: Record<string, any> = { _id: req.params.id };
    if (req.user!.role === "teacher") {
      filter.teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    }
    const doc = await AssignmentModel.findOne(filter);
    if (!doc) return res.status(404).json({ error: "Assignment not found" });
    doc.isActive = !doc.isActive;
    await doc.save();
    res.json({ ...doc.toObject(), id: doc._id });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to toggle assignment" });
  }
});

// POST /api/assignments/:id/submit — student submits
router.post("/assignments/:id/submit", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const { text } = req.body as { text?: string };
    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Submission text is required" });
    }

    const assignment = await AssignmentModel.findById(req.params.id);
    if (!assignment || !assignment.isActive) {
      return res.status(404).json({ error: "Assignment not found or closed" });
    }
    if (new Date() > assignment.dueDate) {
      return res.status(400).json({ error: "Submission deadline has passed" });
    }

    const existingSub = await AssignmentSubmissionModel.findOne({
      assignmentId: req.params.id,
      studentId: req.user!.id,
    }).lean();
    if (existingSub && (existingSub as any).gradedAt) {
      return res.status(400).json({ error: "This submission has already been graded and cannot be edited" });
    }

    const submission = await AssignmentSubmissionModel.findOneAndUpdate(
      { assignmentId: req.params.id, studentId: req.user!.id },
      {
        assignmentId: req.params.id,
        studentId: req.user!.id,
        studentName: req.user!.name || "Unknown",
        text: text.trim(),
        submittedAt: new Date(),
      },
      { upsert: true, new: true }
    );
    res.status(201).json({ ...submission.toObject(), id: submission._id });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to submit assignment" });
  }
});

// GET /api/assignments/:id/submissions — teacher/admin views all submissions
router.get("/assignments/:id/submissions", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const assignment = await AssignmentModel.findById(req.params.id).lean();
    if (!assignment) return res.status(404).json({ error: "Assignment not found" });
    if (req.user!.role === "teacher") {
      const myTeacherId = (await getTeacherId(req.user!)) || req.user!.id;
      if ((assignment as any).teacherId !== myTeacherId) {
        return res.status(403).json({ error: "You can only view submissions for your own assignments" });
      }
    }
    const submissions = await AssignmentSubmissionModel.find({ assignmentId: req.params.id }).sort({ submittedAt: 1 }).lean();
    res.json(submissions.map((s: any) => ({ ...s, id: s._id })));
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to fetch submissions" });
  }
});

// GET /api/assignments/my-submissions — student views their own submissions
router.get("/assignments/my-submissions/all", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const submissions = await AssignmentSubmissionModel.find({ studentId: req.user!.id }).lean();
    res.json(submissions.map((s: any) => ({ ...s, id: s._id })));
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to fetch submissions" });
  }
});

// PUT /api/assignments/:id/submissions/:subId/grade — teacher/admin grades
router.put("/assignments/:id/submissions/:subId/grade", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const assignment = await AssignmentModel.findById(req.params.id).lean();
    if (!assignment) return res.status(404).json({ error: "Assignment not found" });
    if (req.user!.role === "teacher") {
      const myTeacherId = (await getTeacherId(req.user!)) || req.user!.id;
      if ((assignment as any).teacherId !== myTeacherId) {
        return res.status(403).json({ error: "You can only grade submissions for your own assignments" });
      }
    }

    const { grade, gradeFeedback } = req.body as { grade?: number; gradeFeedback?: string };
    const maxMarks = (assignment as any).maxMarks ?? 100;
    if (typeof grade !== "number" || !Number.isFinite(grade) || grade < 0 || grade > maxMarks) {
      return res.status(400).json({ error: `Grade must be a number between 0 and ${maxMarks}` });
    }

    const submission = await AssignmentSubmissionModel.findOneAndUpdate(
      { _id: req.params.subId, assignmentId: req.params.id },
      { grade, gradeFeedback: typeof gradeFeedback === "string" ? gradeFeedback.trim() : "", gradedAt: new Date() },
      { new: true }
    );
    if (!submission) return res.status(404).json({ error: "Submission not found" });
    res.json({ ...submission.toObject(), id: submission._id });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to grade submission" });
  }
});

export default router;
