import { Router } from "express";
import { PDFParse } from "pdf-parse";
import { storage } from "../storage";
import * as intelligence from "../intelligence";
import { generateLlmText, isLlmConfigured } from "../llm";
import {
  LectureSummaryModel,
  CourseDocumentModel,
  RagChatModel,
  StudentRiskModel,
  AlertModel,
  ActionItemModel,
  WeeklyDigestModel,
  QuizModel,
  DoubtModel,
} from "@shared/schema";
import {
  authenticateToken,
  requireRole,
  AuthRequest,
  getTeacherId,
  upload,
  ABUSIVE_WORDS,
  safeJsonParse
} from "./common";

const router = Router();

async function assertTeacherOwnershipOrAdmin(req: AuthRequest, teacherId: string): Promise<boolean> {
  if (req.user!.role === "admin") return true;
  if (req.user!.role !== "teacher") return false;
  const myTeacherId = await getTeacherId(req.user!);
  return !!myTeacherId && myTeacherId === teacherId;
}

// Feedback Analysis Routes

router.post("/ai/analyze-feedback/:id", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const feedbackId = req.params.id;
    const fb = await storage.getFeedbackById(feedbackId);

    if (!fb) {
      return res.status(404).json({ error: "Feedback not found" });
    }

    const isOwnerStudent = req.user!.role === "student" && fb.studentId === req.user!.id;
    const isOwnerTeacherOrAdmin = await assertTeacherOwnershipOrAdmin(req, fb.teacherId);
    if (!isOwnerStudent && !isOwnerTeacherOrAdmin) {
      return res.status(403).json({ error: "Insufficient permissions to analyze this feedback" });
    }
    
    const sentiment = intelligence.analyzeSentiment(fb.comment || "");
    const commentLen = (fb.comment || "").length;
    const qualityScore = Math.min(5, Math.max(1, Math.round((commentLen / 50) + fb.rating / 2)));

    await storage.saveFeedbackAnalysis({
      feedbackId: fb._id,
      sentiment: sentiment.sentiment,
      sentimentScore: sentiment.polarity,
      qualityScore,
      keywords: JSON.stringify(sentiment.keywords.map(k => k.word)),
    });

    res.json({
      sentiment: sentiment.sentiment,
      sentimentScore: sentiment.polarity,
      keywords: sentiment.keywords.map(k => k.word),
      qualityScore,
      qualityReasoning: "Feedback scored locally using comment rating and length.",
    });
  } catch (error: any) {
    console.error("Analyze feedback error:", error);
    res.status(500).json({ error: error?.message || "Failed to analyze feedback" });
  }
});

router.post("/ai/detect-toxic", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { text } = req.body as { text?: string };
    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Text is required" });
    }

    const lower = text.toLowerCase();
    const matchedWords = ABUSIVE_WORDS.filter(w => lower.includes(w));
    const isToxic = matchedWords.length > 0;

    res.json({
      isToxic,
      confidence: isToxic ? 0.98 : 0.99,
      reason: isToxic
        ? `Feedback contains potentially inappropriate language: "${matchedWords.join(", ")}".`
        : "Text verified clean.",
      categories: isToxic ? ["toxic", "insult"] : [],
    });
  } catch (error: any) {
    console.error("Toxic detection error:", error);
    res.status(500).json({ error: error?.message || "Failed to detect toxicity" });
  }
});

router.post("/ai/teacher-summary/:id", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const teacherId = req.params.id;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "You can only generate summaries for your own profile" });
    }
    const teacher = await storage.getTeacher(teacherId);
    if (!teacher) return res.status(404).json({ error: "Teacher not found" });

    const feedbackList = await storage.getFeedbackByTeacher(teacherId);
    const count = feedbackList.length;
    const avg = count > 0 ? (feedbackList.reduce((s, f) => s + f.rating, 0) / count).toFixed(1) : "0.0";

    const comments = feedbackList.map(f => f.comment || "").filter(c => c.trim());

    let summary = count > 0
      ? `Summary across ${count} feedback submissions: average rating ${avg}/5.0.`
      : "No feedback submissions received yet. Once students submit reviews, an AI summary will be generated.";
    let strengths: string[] = [];
    let improvements: string[] = [];

    if (comments.length > 0) {
      const topicLabels: Record<string, string> = {
        pace: "Teaching Pace",
        clarity: "Clarity & Explanation",
        examples: "Practical Examples",
        engagement: "Student Engagement",
        content: "Course Content",
        assessment: "Assessment & Grading",
        communication: "Communication",
        resources: "Learning Resources",
        support: "Student Support",
        organization: "Organization & Preparation"
      };

      const suggestions = intelligence.generateSuggestions(comments, teacher.name || "Teacher", teacher.subject || "General");
      summary = suggestions.summary;

      const topicStats: Record<string, { sum: number; count: number }> = {};
      for (const f of feedbackList) {
        const comment = f.comment || "";
        if (!comment.trim()) continue;
        const result = intelligence.extractTopics(comment);
        for (const t of result.topics) {
          if (!topicStats[t.topic]) {
            topicStats[t.topic] = { sum: 0, count: 0 };
          }
          topicStats[t.topic].sum += f.rating;
          topicStats[t.topic].count++;
        }
      }

      for (const [topicKey, stats] of Object.entries(topicStats)) {
        const labelName = topicLabels[topicKey] || topicKey;
        const topicAvg = stats.sum / stats.count;
        if (topicAvg >= 3.5) {
          strengths.push(labelName);
        } else {
          improvements.push(labelName);
        }
      }

      strengths = strengths.slice(0, 3);
      improvements = improvements.slice(0, 3);
      if (strengths.length === 0 && Number(avg) >= 3.5) {
        strengths = ["Consistent student satisfaction"];
      }
      if (improvements.length === 0 && Number(avg) < 3.5) {
        improvements = ["Review lecture pacing and clarity", "Add more practical examples"];
      }
    }

    await storage.saveTeacherSummary({
      teacherId,
      summary,
      strengths: JSON.stringify(strengths),
      improvements: JSON.stringify(improvements),
    });

    res.json({
      summary,
      strengths,
      improvements,
    });
  } catch (error: any) {
    console.error("Generate summary error:", error);
    res.status(500).json({ error: error?.message || "Failed to generate summary" });
  }
});

router.get("/ai/teacher-summary/:id", async (req, res) => {
  try {
    const teacherId = req.params.id;
    const summary = await storage.getLatestTeacherSummary(teacherId);

    if (!summary) {
      return res.json(null);
    }

    res.json({
      summary: summary.summary,
      strengths: safeJsonParse<string[]>(summary.strengths, []),
      improvements: safeJsonParse<string[]>(summary.improvements, []),
      generatedAt: summary.generatedAt,
    });
  } catch (error: any) {
    console.error("Get summary error:", error);
    res.status(500).json({ error: error.message || "Failed to get summary" });
  }
});

router.post("/ai/recommend-teachers", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { preferences } = (req.body || {}) as { preferences?: string };
    const prefText = typeof preferences === "string" ? preferences.trim().toLowerCase() : "";
    const prefTokens = prefText.split(/\s+/).filter((w) => w.length >= 2);

    const teachers = await storage.getTeachers();
    const dbUser = req.user ? await storage.getUser(req.user.id) : null;
    const userDept = (dbUser?.department || "").toLowerCase();

    const scored = teachers.map((t) => {
      const haystack = `${t.name} ${t.subject} ${t.department} ${t.bio || ""} ${t.teachingPhilosophy || ""}`.toLowerCase();
      let score = (t.averageRating || 0) * 2;
      if (userDept && t.department.toLowerCase() === userDept) score += 2;
      for (const tok of prefTokens) {
        if (t.subject.toLowerCase().includes(tok)) score += 6;
        else if (t.department.toLowerCase().includes(tok)) score += 4;
        else if (haystack.includes(tok)) score += 3;
      }
      return { teacher: t, score };
    });

    const recommendations = scored
      .sort((a, b) => b.score - a.score || (b.teacher.averageRating || 0) - (a.teacher.averageRating || 0))
      .slice(0, 3)
      .map(({ teacher: t }) => ({
        id: (t as any).id || (t as any)._id,
        name: t.name,
        department: t.department,
        subject: t.subject,
        averageRating: t.averageRating ?? null,
        bio: t.bio ?? null,
      }));

    res.json({ recommendations });
  } catch (error: any) {
    console.error("Recommend teachers error:", error);
    res.status(500).json({ error: error?.message || "Failed to get recommendations" });
  }
});

router.post("/ai/improve-feedback", authenticateToken, requireRole("student"), async (req: AuthRequest, res) => {
  try {
    const { comment } = req.body as { comment?: string };
    if (!comment || typeof comment !== "string" || !comment.trim()) {
      return res.status(400).json({ error: "Comment is required" });
    }
    const improvedComment = intelligence.polishFeedback(comment);
    res.json({ improvedComment });
  } catch (error: any) {
    console.error("Improve feedback error:", error);
    res.status(500).json({ error: error?.message || "Failed to improve feedback" });
  }
});

router.post("/ai/reply-templates", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { comment } = req.body as { comment?: string };
    if (!comment || typeof comment !== "string" || !comment.trim()) {
      return res.status(400).json({ error: "Comment is required" });
    }

    if (intelligence.isDoubtOrQuestion(comment)) {
      const templates = intelligence.generateDoubtReplies(comment);
      return res.json({ templates });
    }

    const sentiment = intelligence.analyzeSentiment(comment);
    let templates = [
      "Thank you for the detailed feedback. I will look into ways to incorporate this into my future class planning.",
      "I appreciate your suggestions and will review the pacing of the topics to ensure better understanding.",
      "Thank you for sharing your thoughts. I am glad to see you are enjoying the course materials.",
    ];

    if (sentiment.sentiment === "positive") {
      templates = [
        "Thank you so much for the encouraging feedback! I am glad you are finding the lectures engaging.",
        "I really appreciate the kind words. I will continue to provide structured class sessions and support.",
        "Thank you for sharing. I'm happy to hear that the teaching style and resources are working well for you."
      ];
    } else if (sentiment.sentiment === "negative") {
      templates = [
        "Thank you for the constructive feedback. I will look closely at these areas to improve the classroom pace and clarity.",
        "I appreciate your suggestions and will work on incorporating more real-world examples and practical exercises.",
        "Thank you for pointing this out. I will review the lecture structure and ensure doubts are addressed promptly."
      ];
    }

    res.json({ templates });
  } catch (error: any) {
    console.error("Reply templates error:", error);
    res.status(500).json({ error: error?.message || "Failed to generate reply templates" });
  }
});

// AI Insights, Weekly Digest, and Action Items endpoints

router.post("/ai/categorize-feedback/:feedbackId", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const feedback = await storage.getFeedbackById(req.params.feedbackId);
    if (!feedback) return res.status(404).json({ error: "Feedback not found" });

    const isOwnerStudent = req.user!.role === "student" && feedback.studentId === req.user!.id;
    const isOwnerTeacherOrAdmin = await assertTeacherOwnershipOrAdmin(req, feedback.teacherId);
    if (!isOwnerStudent && !isOwnerTeacherOrAdmin) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }

    const result = intelligence.extractTopics(feedback.comment || "");
    const categories = result.topics.map(t => t.topic);
    if (categories.length === 0) categories.push("general");

    res.json({
      categories,
      primaryCategory: categories[0],
      confidence: 0.95,
    });
  } catch (error: any) {
    console.error("Categorize feedback error:", error);
    res.status(500).json({ error: "Failed to categorize feedback" });
  }
});

router.get("/ai/weekly-digest/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const digest = await WeeklyDigestModel.findOne({ teacherId }).sort({ generatedAt: -1 }).lean();
    if (!digest) return res.json(null);

    res.json({
      ...digest,
      id: digest._id,
      topStrengths: safeJsonParse<string[]>((digest as any).topStrengths, []),
      focusAreas: safeJsonParse<string[]>((digest as any).focusAreas, []),
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to load digest" });
  }
});

router.post("/ai/weekly-digest/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const feedbackList = await storage.getFeedbackByTeacher(teacherId);
    const comments = feedbackList.map(f => f.comment || "").filter(c => c.trim());

    const sentiment = intelligence.batchSentiment(comments);
    const topics = intelligence.batchTopicExtraction(comments);
    const avgRating = feedbackList.length > 0
      ? feedbackList.reduce((s, f) => s + f.rating, 0) / feedbackList.length
      : 0;

    const headline = feedbackList.length > 0
      ? `Weekly summary: ${avgRating.toFixed(1)}/5.0 across ${feedbackList.length} review(s)`
      : "No feedback gathered yet this week";
    
    const ratingTrend = sentiment.aggregate.avgPolarity > 0.1
      ? "improving"
      : sentiment.aggregate.avgPolarity < -0.1
        ? "declining"
        : "stable";

    const topStrengths = avgRating >= 3.5
      ? topics.frequency.slice(0, 2).map(f => `${f.label} (${f.count} mentions)`)
      : [];
    const focusAreas = avgRating < 3.5
      ? topics.frequency.slice(0, 3).map(f => `${f.label} (${f.count} mentions)`)
      : topics.frequency.slice(2, 4).map(f => `${f.label} (${f.count} mentions)`);

    const studentEngagement = `${feedbackList.length} student feedback response(s) processed.`;
    const motivationalNote = avgRating >= 3.5 || feedbackList.length === 0
      ? "Keep engaging with student doubts and maintaining structured sessions."
      : "Review the focus areas above to boost clarity and student satisfaction next week.";
    const weekSummary = feedbackList.length > 0
      ? `Analyzed ${comments.length} comment(s): ${sentiment.aggregate.positivePercent}% positive, ${sentiment.aggregate.negativePercent}% negative (avg polarity ${sentiment.aggregate.avgPolarity.toFixed(2)}).`
      : "No written feedback comments submitted yet.";

    const digest = await WeeklyDigestModel.create({
      teacherId,
      headline,
      ratingTrend,
      topStrengths: JSON.stringify(topStrengths),
      focusAreas: JSON.stringify(focusAreas),
      studentEngagement,
      motivationalNote,
      weekSummary,
      weekStartDate: new Date(),
    });

    res.json({
      ...digest.toObject(),
      id: digest._id,
      topStrengths,
      focusAreas,
    });
  } catch (error: any) {
    console.error("Generate weekly digest error:", error);
    res.status(500).json({ error: error?.message || "Failed to generate weekly digest" });
  }
});

router.get("/ai/action-items/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const items = await ActionItemModel.find({ teacherId }).sort({ generatedAt: -1 }).lean();
    res.json({ items: items.map((i: any) => ({ ...i, id: i._id })) });
  } catch (error) {
    res.status(500).json({ error: "Failed to load action items" });
  }
});

router.post("/ai/action-items/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const feedbackList = await storage.getFeedbackByTeacher(teacherId);
    const comments = feedbackList.map(f => f.comment || "").filter(c => c.trim());

    await ActionItemModel.deleteMany({ teacherId, status: "pending" });
    const existingNonPending = await ActionItemModel.find({ teacherId, status: { $ne: "pending" } })
      .select("action")
      .lean();
    const seenActions = new Set(
      existingNonPending.map((item: any) => String(item.action || "").trim().toLowerCase())
    );

    const newItems: any[] = [];
    const suggestionsResult = intelligence.generateSuggestions(comments);

    for (const sug of suggestionsResult.suggestions) {
      const normalized = sug.suggestion.trim().toLowerCase();
      if (!normalized || seenActions.has(normalized)) continue;
      seenActions.add(normalized);
      const item = await ActionItemModel.create({
        teacherId,
        action: sug.suggestion,
        priority: sug.priority,
        category: sug.category === "overall" ? "general" : sug.category,
        basedOn: sug.basedOnTopic,
        status: "pending",
      });
      newItems.push({ ...item.toObject(), id: item._id });
    }

    if (newItems.length === 0 && existingNonPending.length === 0) {
      const fallbacks = [
        { action: "Introduce periodic checkpoints to gauge student understanding.", priority: "medium", category: "engagement", basedOn: "General Setup" },
        { action: "Publish lecture slides and reading references before each class.", priority: "low", category: "resources", basedOn: "General Setup" },
        { action: "Share a QR feedback link at the end of lectures for quick student pulse checks.", priority: "high", category: "communication", basedOn: "General Setup" }
      ];
      for (const f of fallbacks) {
        const normalized = f.action.trim().toLowerCase();
        if (seenActions.has(normalized)) continue;
        seenActions.add(normalized);
        const item = await ActionItemModel.create({
          teacherId,
          action: f.action,
          priority: f.priority,
          category: f.category,
          basedOn: f.basedOn,
          status: "pending",
        });
        newItems.push({ ...item.toObject(), id: item._id });
      }
    }

    res.json({ items: newItems });
  } catch (error: any) {
    console.error("Generate action items error:", error);
    res.status(500).json({ error: error?.message || "Failed to generate action items" });
  }
});

router.patch("/ai/action-items/:itemId/status", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { status } = req.body as { status?: string };
    const validStatuses = ["pending", "in-progress", "completed", "dismissed"];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ error: "Valid status is required" });
    }

    const existing = await ActionItemModel.findById(req.params.itemId).lean();
    if (!existing) return res.status(404).json({ error: "Action item not found" });
    if (!(await assertTeacherOwnershipOrAdmin(req, (existing as any).teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }

    const item = await ActionItemModel.findByIdAndUpdate(
      req.params.itemId,
      { status },
      { new: true, runValidators: true },
    );
    res.json({ ...item!.toObject(), id: item!._id });
  } catch (error) {
    res.status(500).json({ error: "Failed to update action item status" });
  }
});

router.get("/ai/predict-trend/:teacherId", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    const feedbackList = await storage.getFeedbackByTeacher(teacherId);

    if (feedbackList.length < 2) {
      return res.json({
        hasEnoughData: false,
        predictedRating: null,
        trend: "stable",
        confidence: 0,
        reasoning: feedbackList.length === 0
          ? "No feedback gathered yet to evaluate rating trends."
          : "At least 2 feedback submissions are needed to project a rating trend.",
      });
    }

    const ratings = feedbackList.map(f => f.rating);
    const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
    const predictedRating = parseFloat(avg.toFixed(1));

    const recentCount = ratings.length >= 6 ? 3 : Math.max(1, Math.floor(ratings.length / 2));
    const recent = ratings.slice(0, recentCount);
    const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
    let trend: "improving" | "declining" | "stable" = "stable";
    let reasoning = `Feedback ratings are stable around ${avg.toFixed(1)}/5.0. Classroom delivery matches expectations.`;

    if (recentAvg > avg + 0.1) {
      trend = "improving";
      reasoning = `Recent feedback ratings (${recentAvg.toFixed(1)}) show an upward trend compared to the overall average (${avg.toFixed(1)}).`;
    } else if (recentAvg < avg - 0.1) {
      trend = "declining";
      reasoning = `Recent feedback ratings (${recentAvg.toFixed(1)}) show a downward trend compared to the overall average (${avg.toFixed(1)}).`;
    }
    const confidence = Math.min(0.95, 0.55 + feedbackList.length * 0.05);

    res.json({
      hasEnoughData: true,
      predictedRating,
      trend,
      confidence,
      reasoning,
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to predict rating trend" });
  }
});

// Lecture Summarizer

router.post("/lectures/summarize", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    const { title, subject, transcript, duration, summary: reqSummary, keyTopics: reqKeyTopics, flashcards: reqFlashcards } = req.body as {
      title?: string; subject?: string; transcript?: string; duration?: number;
      summary?: string; keyTopics?: string[]; flashcards?: Array<{ question: string; answer: string }>;
    };
    if (typeof title !== "string" || typeof transcript !== "string" || !title.trim() || !transcript.trim()) {
      return res.status(400).json({ error: "Title and transcript are required" });
    }

    let summary = typeof reqSummary === "string" && reqSummary.trim()
      ? reqSummary.trim()
      : (transcript.substring(0, 300) + (transcript.length > 300 ? "..." : ""));
    let keyTopics = Array.isArray(reqKeyTopics) && reqKeyTopics.length > 0 ? reqKeyTopics : ["General Lecture"];
    let flashcards = Array.isArray(reqFlashcards) && reqFlashcards.length > 0
      ? reqFlashcards
      : [{ question: "What topic was covered?", answer: title.trim() }];

    if (isLlmConfigured() && (!reqSummary?.trim() || !Array.isArray(reqKeyTopics) || reqKeyTopics.length === 0)) {
      const llmJson = await generateLlmText(
        "You summarize university lecture transcripts. Return strict JSON: {\"summary\":\"...\",\"keyTopics\":[\"...\"],\"flashcards\":[{\"question\":\"...\",\"answer\":\"...\"}]}",
        `Title: ${title.trim()}\nSubject: ${typeof subject === "string" ? subject.trim() : "General"}\nTranscript:\n${transcript.slice(0, 6000)}`,
        600
      );
      if (llmJson) {
        const cleaned = llmJson.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
        const parsed = safeJsonParse<{ summary?: string; keyTopics?: string[]; flashcards?: Array<{ question: string; answer: string }> }>(cleaned, {});
        if (!reqSummary?.trim() && typeof parsed.summary === "string" && parsed.summary.trim()) {
          summary = parsed.summary.trim();
        }
        if ((!Array.isArray(reqKeyTopics) || reqKeyTopics.length === 0) && Array.isArray(parsed.keyTopics) && parsed.keyTopics.length > 0) {
          keyTopics = parsed.keyTopics.slice(0, 8);
        }
        if ((!Array.isArray(reqFlashcards) || reqFlashcards.length === 0) && Array.isArray(parsed.flashcards) && parsed.flashcards.length > 0) {
          flashcards = parsed.flashcards.slice(0, 8);
        }
      }
    }
    const safeDuration = typeof duration === "number" && Number.isFinite(duration) && duration >= 0
      ? Math.min(duration, 600)
      : 0;

    const lecture = await LectureSummaryModel.create({
      teacherId,
      title: title.trim(),
      subject: typeof subject === "string" && subject.trim() ? subject.trim() : "General",
      transcript,
      summary,
      keyTopics: JSON.stringify(keyTopics),
      flashcards: JSON.stringify(flashcards),
      duration: safeDuration,
    });

    res.status(201).json({
      ...lecture.toObject(),
      id: lecture._id,
      keyTopics,
      flashcards,
    });
  } catch (error) {
    console.error("Lecture summarize error:", error);
    res.status(500).json({ error: "Failed to save lecture details" });
  }
});

router.get("/lectures", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const query: any = {};
    if (typeof req.query.teacherId === "string" && req.query.teacherId.trim()) {
      query.teacherId = req.query.teacherId.trim();
    }
    if (req.user!.role === "teacher") {
      query.teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    }
    const lectures = await LectureSummaryModel.find(query).sort({ createdAt: -1 }).limit(50).lean();
    const parsed = lectures.map((l: any) => ({
      ...l,
      id: l._id,
      keyTopics: safeJsonParse<string[]>(l.keyTopics, []),
      flashcards: safeJsonParse<any[]>(l.flashcards, []),
    }));
    res.json(parsed);
  } catch (error) {
    res.status(500).json({ error: "Failed to get lectures" });
  }
});

router.delete("/lectures/:id", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const existing = await LectureSummaryModel.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: "Lecture not found" });
    }
    if (req.user!.role === "teacher") {
      const myTeacherId = (await getTeacherId(req.user!)) || req.user!.id;
      if ((existing as any).teacherId !== myTeacherId && (existing as any).teacherId !== req.user!.id) {
        return res.status(403).json({ error: "You can only delete your own lectures" });
      }
    }
    await LectureSummaryModel.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    console.error("Delete lecture error:", error);
    res.status(500).json({ error: "Failed to delete lecture" });
  }
});

router.post("/rag/documents/:id/generate-quiz", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const docId = req.params.id;
    const doc = await CourseDocumentModel.findById(docId).lean();
    if (!doc) {
      return res.status(404).json({ error: "Course document not found" });
    }

    const quizQuestions = intelligence.generateQuizFromText(doc.title, doc.content);
    
    const teacherId = (await getTeacherId(req.user!)) || req.user!.id;
    const quiz = await QuizModel.create({
      teacherId,
      title: `Generated Quiz: ${doc.title}`,
      subject: doc.subject || "General",
      questions: JSON.stringify(quizQuestions),
      duration: 15,
      isActive: true,
    });

    res.status(201).json({
      id: quiz._id,
      title: quiz.title,
      subject: quiz.subject,
      questions: quizQuestions,
      duration: quiz.duration,
      isActive: quiz.isActive,
    });
  } catch (error: any) {
    console.error("AI Quiz generation error:", error);
    res.status(500).json({ error: error?.message || "Failed to generate AI Quiz" });
  }
});

// Local Heuristics & Reports

router.get("/intelligence/risk/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const risks = await StudentRiskModel.find({ teacherId }).lean();
    
    const students = risks.map((r: any) => {
      const parsedFactors = safeJsonParse<any[]>(r.factors, []);
      const parsedRecs = safeJsonParse<string[]>(r.recommendations, []);
      
      const score = r.riskScore ?? 0;
      const level = r.riskLevel || "low";
      const color = level === "high" ? "#ef4444" : level === "medium" ? "#f59e0b" : "#10b981";
      
      return {
        studentName: r.studentName,
        studentId: r.studentId,
        riskLevel: level,
        riskScore: score,
        safetyScore: 100 - score,
        riskColor: color,
        components: {
          attendance: { value: r.attendance ?? 75 },
          marks: { value: r.marks ?? 50 },
          sentiment: { value: r.sentimentPolarity ?? 0 },
          engagement: { value: r.engagementScore ?? 50 },
        },
        factors: parsedFactors,
        recommendations: parsedRecs,
      };
    });

    const total = students.length;
    const high = students.filter(s => s.riskLevel === "high").length;
    const medium = students.filter(s => s.riskLevel === "medium").length;
    const low = students.filter(s => s.riskLevel === "low").length;

    res.json({
      students,
      summary: {
        total,
        highRisk: high,
        mediumRisk: medium,
        lowRisk: low,
        highRiskPercent: total > 0 ? Math.round((high / total) * 100) : 0,
        mediumRiskPercent: total > 0 ? Math.round((medium / total) * 100) : 0,
        lowRiskPercent: total > 0 ? Math.round((low / total) * 100) : 0,
      }
    });
  } catch (error) {
    console.error("Get risk data error:", error);
    res.status(500).json({ error: "Failed to get risk data" });
  }
});

router.post("/intelligence/risk/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const { students } = req.body as { students?: Array<{ name: string; attendance: number; marks: number; engagementScore?: number }> };
    
    if (!Array.isArray(students) || students.length === 0) {
      return res.status(400).json({ error: "Students list is required" });
    }

    const saved = [];
    for (const s of students) {
      const name = typeof s.name === "string" ? s.name.trim() : "";
      if (!name) continue;

      const attendance = Math.min(100, Math.max(0, Number.isFinite(Number(s.attendance)) ? Number(s.attendance) : 75));
      const marks = Math.min(100, Math.max(0, Number.isFinite(Number(s.marks)) ? Number(s.marks) : 50));
      const engagement = Math.min(100, Math.max(0, Number.isFinite(Number(s.engagementScore)) ? Number(s.engagementScore) : 50));

      const riskScore = Math.min(100, Math.max(0, Math.round(
        100 - (attendance * 0.35 + marks * 0.45 + engagement * 0.20)
      )));
      
      const riskLevel = riskScore >= 50 ? "high" : riskScore >= 25 ? "medium" : "low";

      const factors = [];
      if (attendance < 75) {
        factors.push({ factor: "Low Attendance", severity: "high", value: `${attendance}%` });
      }
      if (marks < 60) {
        factors.push({ factor: "Low Marks", severity: marks < 45 ? "high" : "medium", value: `${marks}%` });
      }
      if (engagement < 50) {
        factors.push({ factor: "Low Class Engagement", severity: "medium", value: `${engagement}%` });
      }

      const recommendations = [];
      if (attendance < 75) recommendations.push("Schedule mandatory attendance check-in");
      if (marks < 50) recommendations.push("Provide remedial assignments or extra tutor support");
      if (engagement < 50) recommendations.push("Encourage student to ask questions on doubt wall");
      if (riskLevel === "high") recommendations.push("Flag to academic advisor for intervention");
      if (recommendations.length === 0) recommendations.push("Maintain current performance levels");

      const doc = await StudentRiskModel.findOneAndUpdate(
        { teacherId, studentName: name },
        {
          teacherId,
          studentName: name,
          riskLevel,
          riskScore,
          attendance,
          marks,
          engagementScore: engagement,
          factors: JSON.stringify(factors),
          recommendations: JSON.stringify(recommendations),
          predictedAt: new Date(),
        },
        { upsert: true, new: true }
      );
      saved.push(doc);
    }

    res.status(201).json({ success: true, count: saved.length });
  } catch (error) {
    console.error("Predict risk error:", error);
    res.status(500).json({ error: "Failed to predict student risk" });
  }
});

router.get("/intelligence/alerts/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }

    let alerts = await AlertModel.find({ teacherId }).sort({ createdAt: -1 }).limit(50).lean();

    // Sync actionable alerts from live teacher metrics if none exist yet
    if (alerts.length === 0) {
      const [feedbackList, openDoubts, highRisks] = await Promise.all([
        storage.getFeedbackByTeacher(teacherId),
        DoubtModel.find({ teacherId, status: "open" }).lean(),
        StudentRiskModel.countDocuments({ teacherId, riskLevel: "high" }),
      ]);

      const toCreate: any[] = [];
      const lowRatings = feedbackList.filter((f) => f.rating <= 2);
      if (lowRatings.length > 0) {
        toCreate.push({
          teacherId,
          type: "low_rating",
          severity: "warning",
          title: "Low Rating Feedback Detected",
          message: `${lowRatings.length} feedback submission(s) rated 2 stars or lower require review.`,
        });
      }

      const comments = feedbackList.map((f) => f.comment || "").filter((c) => c.trim());
      if (comments.length > 0) {
        const sentiment = intelligence.batchSentiment(comments);
        if (sentiment.aggregate.negativePercent >= 35) {
          toCreate.push({
            teacherId,
            type: "negative_spike",
            severity: "critical",
            title: "Negative Sentiment Spike",
            message: `${sentiment.aggregate.negativePercent}% of recent feedback comments carry negative sentiment.`,
          });
        }
      }

      if (openDoubts.length >= 3) {
        toCreate.push({
          teacherId,
          type: "topic_alert",
          severity: "info",
          title: "Unanswered Student Doubts",
          message: `${openDoubts.length} student doubts are currently awaiting a response.`,
        });
      }

      if (highRisks > 0) {
        toCreate.push({
          teacherId,
          type: "risk_alert",
          severity: "critical",
          title: "At-Risk Students Flagged",
          message: `${highRisks} student(s) in your risk roster are currently flagged as High Risk.`,
        });
      }

      if (toCreate.length > 0) {
        await AlertModel.insertMany(toCreate);
        alerts = await AlertModel.find({ teacherId }).sort({ createdAt: -1 }).limit(50).lean();
      }
    }

    res.json(alerts.map((a: any) => ({ ...a, id: a._id })));
  } catch (error) {
    res.status(500).json({ error: "Failed to load alerts" });
  }
});

router.patch("/intelligence/alerts/:alertId/read", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const existing = await AlertModel.findById(req.params.alertId).lean();
    if (!existing) return res.status(404).json({ error: "Alert not found" });
    if (!(await assertTeacherOwnershipOrAdmin(req, (existing as any).teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const alert = await AlertModel.findByIdAndUpdate(
      req.params.alertId,
      { isRead: true, isResolved: true, resolvedAt: new Date() },
      { new: true },
    );
    res.json({ ...alert!.toObject(), id: alert!._id });
  } catch (error) {
    res.status(500).json({ error: "Failed to mark alert as read" });
  }
});

router.get("/intelligence/health", (_req, res) => {
  res.json({ status: "healthy", engine: "builtin-v2" });
});

router.get("/intelligence/sentiment/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const feedbackList = await storage.getFeedbackByTeacher(teacherId);
    const comments = feedbackList.map((f) => f.comment || "").filter((c) => c.trim().length > 0);
    res.json(intelligence.batchSentiment(comments));
  } catch (error) {
    console.error("Intelligence sentiment error:", error);
    res.status(500).json({ error: "Failed to compute sentiment analysis" });
  }
});

router.get("/intelligence/topics/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const feedbackList = await storage.getFeedbackByTeacher(teacherId);
    const comments = feedbackList.map((f) => f.comment || "").filter((c) => c.trim().length > 0);
    res.json(intelligence.batchTopicExtraction(comments));
  } catch (error) {
    console.error("Intelligence topics error:", error);
    res.status(500).json({ error: "Failed to compute topic analysis" });
  }
});

router.get("/intelligence/suggestions/:teacherId", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { teacherId } = req.params;
    if (!(await assertTeacherOwnershipOrAdmin(req, teacherId))) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    const [teacher, feedbackList] = await Promise.all([
      storage.getTeacher(teacherId),
      storage.getFeedbackByTeacher(teacherId),
    ]);
    if (!teacher) {
      return res.status(404).json({ error: "Teacher not found" });
    }
    const comments = feedbackList.map((f) => f.comment || "").filter((c) => c.trim().length > 0);
    res.json(intelligence.generateSuggestions(comments, teacher.name || "Teacher", teacher.subject || "General"));
  } catch (error) {
    console.error("Intelligence suggestions error:", error);
    res.status(500).json({ error: "Failed to generate suggestions" });
  }
});

// Course Documents Keyword Query & In-Memory Information Retrieval (IR) System

// Stopwords to exclude from search scoring
const SEARCH_STOPWORDS = new Set([
  "the", "and", "for", "are", "that", "this", "with", "from", "have",
  "not", "but", "what", "when", "where", "which", "how", "was", "were",
  "been", "being", "their", "there", "they", "will", "would", "could",
  "should", "can", "may", "might", "shall", "does", "did", "has", "had",
  "its", "also", "into", "than", "then", "some", "any", "all", "each",
  "you", "your", "our", "his", "her", "him", "she", "they", "them"
]);

// Parse text from uploaded PDF or text file
router.post("/rag/documents/parse-file", authenticateToken, requireRole("teacher", "admin"), upload.single("file"), async (req: AuthRequest, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "File is required" });

    const mime = req.file.mimetype;
    const filename = req.file.originalname || "";
    let extractedText = "";

    if (mime === "application/pdf" || filename.toLowerCase().endsWith(".pdf")) {
      const parser = new PDFParse({ data: req.file.buffer });
      try {
        const result = await parser.getText();
        extractedText = result.text || "";
      } finally {
        await parser.destroy().catch(() => {});
      }
    } else if (
      mime === "text/plain" ||
      filename.toLowerCase().endsWith(".txt") ||
      filename.toLowerCase().endsWith(".md")
    ) {
      extractedText = req.file.buffer.toString("utf-8");
    } else {
      return res.status(400).json({ error: "Only PDF, TXT, and Markdown files are supported" });
    }

    // Normalize whitespace
    extractedText = extractedText.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

    if (!extractedText || extractedText.length < 20) {
      return res.status(422).json({ error: "Could not extract meaningful text from this file. Try a text-selectable PDF or a .txt file." });
    }

    res.json({ text: extractedText, chars: extractedText.length, words: extractedText.split(/\s+/).filter(Boolean).length });
  } catch (error: any) {
    console.error("File parse error:", error);
    res.status(500).json({ error: error?.message || "Failed to parse file" });
  }
});

// Index course document with chunking
router.post("/rag/documents", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const { title, subject, content } = req.body as { title?: string; subject?: string; content?: string };
    if (!title?.trim() || !content?.trim()) {
      return res.status(400).json({ error: "Title and content are required" });
    }

    const teacherId = (await getTeacherId(req.user!)) || req.user!.id;

    // Sliding window text segmentation
    const chunkSize = 500;
    const overlap = 100;
    const chunks: string[] = [];
    for (let i = 0; i < content.length; i += chunkSize - overlap) {
      chunks.push(content.substring(i, i + chunkSize));
    }

    const doc = await CourseDocumentModel.create({
      teacherId,
      title: title.trim(),
      subject: subject?.trim() || "General",
      content,
      chunks: JSON.stringify(chunks),
      uploadedBy: req.user!.id,
    });

    res.status(201).json({ ...doc.toObject(), id: doc._id, chunksCount: chunks.length });
  } catch (error) {
    console.error("Upload document error:", error);
    res.status(500).json({ error: "Failed to upload document" });
  }
});

router.get("/rag/documents", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const query: any = {};
    if (typeof req.query.subject === "string" && req.query.subject.trim()) {
      query.subject = req.query.subject.trim();
    }
    const docs = await CourseDocumentModel.find(query).select("-content -chunks").sort({ createdAt: -1 }).lean();
    res.json(docs.map((d: any) => ({ ...d, id: d._id })));
  } catch (error) {
    res.status(500).json({ error: "Failed to get documents" });
  }
});

router.get("/rag/documents/:id", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const doc = await CourseDocumentModel.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ error: "Document not found" });
    res.json({ ...doc, id: (doc as any)._id });
  } catch (error) {
    res.status(500).json({ error: "Failed to get document" });
  }
});

router.delete("/rag/documents/:id", authenticateToken, requireRole("teacher", "admin"), async (req: AuthRequest, res) => {
  try {
    const doc = await CourseDocumentModel.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ error: "Document not found" });
    if (req.user!.role === "teacher") {
      const myTeacherId = await getTeacherId(req.user!);
      const isOwner = (doc as any).uploadedBy === req.user!.id || (myTeacherId && (doc as any).teacherId === myTeacherId);
      if (!isOwner) {
        return res.status(403).json({ error: "You can only delete documents you uploaded" });
      }
    }
    await CourseDocumentModel.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete document" });
  }
});

// Search course materials and return relevant snippets
router.post("/rag/chat", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { question, subject } = req.body as { question?: string; subject?: string };
    if (!question?.trim()) return res.status(400).json({ error: "Question is required" });

    const query: any = {};
    if (typeof subject === "string" && subject.trim() && subject !== "All Subjects") {
      query.subject = subject.trim();
    }
    const allDocs = await CourseDocumentModel.find(query).lean();

    // Improved keyword extraction: strip punctuation, min 2 chars, remove stopwords
    const rawWords = question.toLowerCase().replace(/[^\w\s]/g, " ").split(/\s+/).filter(Boolean);
    const queryWords = Array.from(new Set(rawWords.filter(w => w.length >= 2 && !SEARCH_STOPWORDS.has(w))));
    const normalizedPhrase = queryWords.join(" ");

    const allChunkEntries: Array<{ chunk: string; chunkLower: string; docTitle: string; docSubject: string }> = [];
    for (const doc of allDocs) {
      const chunks = safeJsonParse<string[]>((doc as any).chunks, []);
      for (const chunk of chunks) {
        allChunkEntries.push({
          chunk,
          chunkLower: chunk.toLowerCase(),
          docTitle: (doc as any).title,
          docSubject: (doc as any).subject || "General",
        });
      }
    }

    // Compute inverse document frequency (IDF) across indexed chunks
    const totalChunks = Math.max(1, allChunkEntries.length);
    const idfMap = new Map<string, number>();
    for (const word of queryWords) {
      let df = 0;
      for (const entry of allChunkEntries) {
        if (entry.chunkLower.includes(word)) df++;
      }
      idfMap.set(word, Math.log(1 + totalChunks / (1 + df)));
    }

    const scoredChunks: Array<{ chunk: string; score: number; docTitle: string; docSubject: string }> = [];
    let maxPossibleScore = 0;
    for (const word of queryWords) {
      maxPossibleScore += (idfMap.get(word) || 1) * 1.5;
    }
    if (queryWords.length > 1) maxPossibleScore += 1.5;

    for (const entry of allChunkEntries) {
      let score = 0;
      for (const word of queryWords) {
        if (entry.chunkLower.includes(word)) {
          const idf = idfMap.get(word) || 1;
          score += idf;
          if (entry.chunkLower.substring(0, 80).includes(word)) score += idf * 0.5;
        }
      }
      if (normalizedPhrase.length > 4 && entry.chunkLower.includes(normalizedPhrase)) {
        score += 1.5;
      }
      if (score > 0) {
        scoredChunks.push({ chunk: entry.chunk, score, docTitle: entry.docTitle, docSubject: entry.docSubject });
      }
    }

    scoredChunks.sort((a, b) => b.score - a.score);
    const topChunks = scoredChunks.slice(0, 5);
    const normDenom = maxPossibleScore || 1;

    let answer = "I couldn't find relevant information in the uploaded course materials.";
    const sources = topChunks.map(c => ({
      documentTitle: c.docTitle,
      subject: c.docSubject,
      chunk: c.chunk.substring(0, 250),
      relevanceScore: Math.min(100, Math.round((c.score / normDenom) * 100))
    }));

    if (topChunks.length > 0) {
      if (isLlmConfigured()) {
        const context = topChunks.slice(0, 3).map((c, idx) => `[${idx + 1}] (${c.docTitle}): ${c.chunk}`).join("\n\n");
        const llmAnswer = await generateLlmText(
          "Answer the student's question concisely using only the provided course note excerpts. Cite document titles.",
          `Question: ${question.trim()}\n\nCourse Notes:\n${context}`,
          350
        );
        if (llmAnswer) answer = llmAnswer;
      }
      if (answer.startsWith("I couldn't find")) {
        answer = `Found in "${topChunks[0].docTitle}":\n\n${topChunks[0].chunk.substring(0, 600)}`;
      }
    }

    // Generate study tips based on the question
    const studyTips = intelligence.generateDoubtReplies(question.trim());

    await RagChatModel.create({
      userId: req.user!.id,
      question: question.trim(),
      answer,
      sources: JSON.stringify(sources),
      subject: subject || "General",
    });

    res.json({ answer, sources, studyTips, documentsSearched: allDocs.length });
  } catch (error) {
    console.error("Local search error:", error);
    res.status(500).json({ error: "Failed to search materials" });
  }
});

router.get("/rag/history", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const chats = await RagChatModel.find({ userId: req.user!.id }).sort({ createdAt: -1 }).limit(50).lean();
    const parsed = chats.map((c: any) => ({
      ...c,
      id: c._id,
      sources: safeJsonParse<any[]>(c.sources, []),
    }));
    res.json(parsed);
  } catch (error) {
    res.status(500).json({ error: "Failed to get search history" });
  }
});

export default router;
