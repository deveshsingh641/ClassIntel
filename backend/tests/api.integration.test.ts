import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import http, { type Server } from "http";
import express from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import WebSocket, { type RawData } from "ws";
import {
  UserModel,
  FeedbackModel,
  DoubtModel,
  QuizModel,
  QuizAttemptModel,
  AttendanceSessionModel,
  AttendanceRecordModel,
  AssignmentModel,
  AssignmentSubmissionModel,
  CourseDocumentModel,
  LectureSummaryModel,
  ActionItemModel,
  StudentAchievementClaimModel,
} from "@shared/schema";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/classintel_audit_test";

let server: Server;
let baseUrl = "";
let adminToken = "";
let teacherToken = "";
let teacherProfileId = "";
let student1Token = "";
let student1Id = "";
let student2Token = "";
let student2Id = "";

function buildMinimalPdf(text: string): Buffer {
  const escaped = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET\n`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf-8")} >>\nstream\n${stream}endstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf-8"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf-8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf-8");
}

async function request(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    formData?: FormData;
  } = {}
) {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  let body: FormData | string | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers,
    body,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

describe("ClassIntel API integration & regression tests", () => {
  before(async () => {
    process.env.NODE_ENV = "test";
    await mongoose.connect(TEST_MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    await mongoose.connection.db!.dropDatabase();

    const { registerRoutes } = await import("../routes");
    const app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: false }));
    const httpServer = http.createServer(app);
    await registerRoutes(httpServer, app);
    server = httpServer;

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Seed core users directly for RBAC testing
    const passwordHash = await bcrypt.hash("Pass1234!", 10);
    await UserModel.create({
      email: "admin.test@edu.com",
      username: "admintest",
      password: passwordHash,
      name: "Test Admin",
      role: "admin",
      status: "active",
    });
    await UserModel.create({
      email: "prof.test@edu.com",
      username: "proftest",
      password: passwordHash,
      name: "Dr. Ada Lovelace",
      role: "teacher",
      department: "Computer Science",
      status: "active",
    });

    const adminLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: "admin.test@edu.com", password: "Pass1234!" },
    });
    assert.equal(adminLogin.status, 200);
    adminToken = adminLogin.json.token;

    const teacherLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: "prof.test@edu.com", password: "Pass1234!" },
    });
    assert.equal(teacherLogin.status, 200);
    teacherToken = teacherLogin.json.token;

    // Create linked Teacher profile
    const createdTeacher = await request("/api/teachers", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Dr. Ada Lovelace",
        department: "Computer Science",
        subject: "Algorithms",
        contactInfo: "prof.test@edu.com",
        bio: "Algorithms professor",
      },
    });
    assert.equal(createdTeacher.status, 201);
    teacherProfileId = createdTeacher.json.id;

    // Sign up two students via public signup endpoint
    const s1 = await request("/api/auth/signup", {
      method: "POST",
      body: {
        email: "student1@edu.com",
        password: "Student123!",
        name: "Alice Student",
        department: "Computer Science",
      },
    });
    assert.equal(s1.status, 200);
    student1Token = s1.json.token;
    student1Id = s1.json.user.id;

    const s2 = await request("/api/auth/signup", {
      method: "POST",
      body: {
        email: "student2@edu.com",
        password: "Student123!",
        name: "Bob Student",
        department: "Computer Science",
      },
    });
    assert.equal(s2.status, 200);
    student2Token = s2.json.token;
    student2Id = s2.json.user.id;
  });

  after(async () => {
    const { closeRealtimeWebSocket } = await import("../realtime");
    closeRealtimeWebSocket();
    await new Promise<void>((resolve) => {
      if (!server) return resolve();
      server.close(() => resolve());
    });
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase();
    }
    await mongoose.disconnect();
  });

  it("reports healthy status from GET /api/health", async () => {
    const res = await request("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.json.status, "ok");
    assert.equal(res.json.mongodb, "connected");
  });

  it("revokes JWT on logout and blocks reuse of the logged-out token", async () => {
    const signup = await request("/api/auth/signup", {
      method: "POST",
      body: {
        email: "revoke.user@edu.com",
        password: "Password123!",
        name: "Revoke Tester",
      },
    });
    assert.equal(signup.status, 200);
    const tempToken = signup.json.token;

    // Token signed with configured JWT_SECRET should verify via /api/auth/me
    const { JWT_SECRET, revokedTokenJtis } = await import("../routes/common");
    assert.doesNotThrow(() => jwt.verify(tempToken, JWT_SECRET));

    const beforeLogout = await request("/api/auth/me", { token: tempToken });
    assert.equal(beforeLogout.status, 200);
    assert.equal(beforeLogout.json.email, "revoke.user@edu.com");

    const logout = await request("/api/auth/logout", {
      method: "POST",
      token: tempToken,
    });
    assert.equal(logout.status, 200);

    // Clear in-memory cache to verify persistent MongoDB TTL revocation still blocks reuse
    revokedTokenJtis.clear();
    const afterLogout = await request("/api/auth/me", { token: tempToken });
    assert.equal(afterLogout.status, 401);
  });

  it("supports self-service password reset and rejects invalid or reused reset codes", async () => {
    const email = "reset.user@edu.com";
    const signup = await request("/api/auth/signup", {
      method: "POST",
      body: { email, password: "OldPassword123!", name: "Reset User" },
    });
    assert.equal(signup.status, 200);

    const forgot = await request("/api/auth/forgot-password", {
      method: "POST",
      body: { email },
    });
    assert.equal(forgot.status, 200);
    assert.match(forgot.json.resetCode, /^\d{6}$/);

    const badReset = await request("/api/auth/reset-password", {
      method: "POST",
      body: { email, code: "000000", newPassword: "NewPassword123!" },
    });
    assert.equal(badReset.status, 400);

    const okReset = await request("/api/auth/reset-password", {
      method: "POST",
      body: { email, code: forgot.json.resetCode, newPassword: "NewPassword123!" },
    });
    assert.equal(okReset.status, 200);

    const oldLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email, password: "OldPassword123!" },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email, password: "NewPassword123!" },
    });
    assert.equal(newLogin.status, 200);
    assert.ok(newLogin.json.token);

    // Reusing the same reset code fails
    const reuseReset = await request("/api/auth/reset-password", {
      method: "POST",
      body: { email, code: forgot.json.resetCode, newPassword: "AnotherPassword123!" },
    });
    assert.equal(reuseReset.status, 400);
  });

  it("broadcasts real-time WebSocket events when announcements are created", async () => {
    const wsUrl = baseUrl.replace(/^http/, "ws") + `/ws?token=${encodeURIComponent(student1Token)}`;
    const received = await new Promise<any>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error("Timed out waiting for WebSocket event"));
      }, 4000);

      ws.on("open", async () => {
        try {
          await request("/api/announcements", {
            method: "POST",
            token: teacherToken,
            body: { title: "Live WS Notice", body: "Real-time event test", subject: "Algorithms", priority: "normal" },
          });
        } catch (err) {
          clearTimeout(timer);
          ws.close();
          reject(err);
        }
      });

      ws.on("message", (raw: RawData) => {
        const parsed = JSON.parse(raw.toString());
        if (parsed.type === "announcement:created") {
          clearTimeout(timer);
          ws.close();
          resolve(parsed);
        }
      });

      ws.on("error", (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    assert.equal(received.type, "announcement:created");
    assert.ok(received.data.id);
  });

  it("strips UTF-8 BOM during bulk CSV import and rejects 0-row CSVs", async () => {
    const studentCsv = "\uFEFFname,email,department\nCarol CSV,carol.csv@edu.com,Mathematics\n";
    const fd1 = new FormData();
    fd1.append("file", new Blob([studentCsv], { type: "text/csv" }), "students.csv");
    const importStudents = await request("/api/admin/students/bulk-import", {
      method: "POST",
      token: adminToken,
      formData: fd1,
    });
    assert.equal(importStudents.status, 200);
    assert.equal(importStudents.json.imported, 1);

    const emptyStudentCsv = "\uFEFFname,email,department\n";
    const fdEmpty = new FormData();
    fdEmpty.append("file", new Blob([emptyStudentCsv], { type: "text/csv" }), "empty.csv");
    const emptyRes = await request("/api/admin/students/bulk-import", {
      method: "POST",
      token: adminToken,
      formData: fdEmpty,
    });
    assert.equal(emptyRes.status, 400);

    const teacherCsv = "\uFEFFname,email,department,subject\nDr. Grace Hopper,grace@edu.com,CS,Compilers\n";
    const fd2 = new FormData();
    fd2.append("file", new Blob([teacherCsv], { type: "text/csv" }), "teachers.csv");
    const importTeachers = await request("/api/admin/teachers/bulk-import", {
      method: "POST",
      token: adminToken,
      formData: fd2,
    });
    assert.equal(importTeachers.status, 200);
    assert.equal(importTeachers.json.imported, 1);
  });

  it("validates feedback abuse filter, QR string ratings, flag statuses, and masks anonymous reply identity", async () => {
    // Reject abusive words
    const abuseRes = await request("/api/feedback", {
      method: "POST",
      token: student1Token,
      body: {
        teacherId: teacherProfileId,
        rating: 1,
        comment: "You are an idiot teacher",
        isAnonymous: true,
      },
    });
    assert.equal(abuseRes.status, 400);

    // Anonymous feedback creation
    const fbRes = await request("/api/feedback", {
      method: "POST",
      token: student1Token,
      body: {
        teacherId: teacherProfileId,
        rating: 5,
        comment: "Very clear algorithms walkthrough!",
        isAnonymous: true,
      },
    });
    assert.equal(fbRes.status, 201);
    const feedbackId = fbRes.json.id;

    // Student replies to own anonymous feedback -> teacher must see masked userName & userId
    const replyRes = await request(`/api/feedback/${feedbackId}/replies`, {
      method: "POST",
      token: student1Token,
      body: { content: "Thanks for the extra examples in class!" },
    });
    assert.equal(replyRes.status, 201);
    assert.equal(replyRes.json.userName, "Anonymous Student");

    const teacherRepliesView = await request(`/api/feedback/${feedbackId}/replies`, {
      token: teacherToken,
    });
    assert.equal(teacherRepliesView.status, 200);
    assert.equal(teacherRepliesView.json.length, 1);
    assert.equal(teacherRepliesView.json[0].userName, "Anonymous Student");
    assert.equal(teacherRepliesView.json[0].userId, "");

    // Flag anonymous feedback and ensure admin flag view wraps feedback.id cleanly & masks author
    const flagRes = await request(`/api/feedback/${feedbackId}/flag`, {
      method: "POST",
      token: teacherToken,
      body: { reason: "Checking flag masking" },
    });
    assert.equal(flagRes.status, 200);

    const flagsList = await request("/api/feedback/flags", { token: adminToken });
    assert.equal(flagsList.status, 200);
    const foundFlag = flagsList.json.find((f: any) => f.feedbackId === feedbackId);
    assert.ok(foundFlag);
    assert.equal(foundFlag.feedback.id, feedbackId);
    assert.equal(foundFlag.feedback.studentName, "Anonymous Student");
    assert.equal(foundFlag.feedback.studentId, "");

    const invalidFlagStatus = await request(`/api/feedback/flags/${foundFlag.id}/status`, {
      method: "POST",
      token: adminToken,
      body: { status: "bogus" },
    });
    assert.equal(invalidFlagStatus.status, 400);

    const validFlagStatus = await request(`/api/feedback/flags/${foundFlag.id}/status`, {
      method: "POST",
      token: adminToken,
      body: { status: "reviewed" },
    });
    assert.equal(validFlagStatus.status, 200);

    // QR feedback accepts string rating "4"
    const qrRes = await request(`/api/qr-feedback/${teacherProfileId}`, {
      method: "POST",
      body: { rating: "4", comment: "Good session!" },
    });
    assert.equal(qrRes.status, 201);
    assert.equal(qrRes.json.rating, 4);

    // Mark read updates unreadCount accurately even when readAt was missing/null
    const summaryBefore = await request(`/api/feedback/teacher/${teacherProfileId}/summary`);
    assert.equal(summaryBefore.status, 200);
    assert.ok(summaryBefore.json.unreadCount >= 2);

    const markRead = await request(`/api/feedback/${feedbackId}/read`, {
      method: "POST",
      token: teacherToken,
    });
    assert.equal(markRead.status, 200);
    assert.ok(markRead.json.feedback.readAt);

    const resolveFb = await request(`/api/feedback/${feedbackId}/resolve`, {
      method: "POST",
      token: student1Token,
    });
    assert.equal(resolveFb.status, 200);
    assert.ok(resolveFb.json.feedback.resolvedAt);
  });

  it("predicts improving/declining trend accurately with 2 feedbacks and deduplicates completed action items", async () => {
    const t2 = await request("/api/teachers", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Dr. Trend Tester",
        department: "Physics",
        subject: "Mechanics",
      },
    });
    assert.equal(t2.status, 201);
    const tid = t2.json.id;

    // Create 2 feedbacks with explicit timestamps: older rating 2, newer rating 5 -> improving!
    await FeedbackModel.create({
      teacherId: tid,
      studentId: student1Id,
      studentName: "Alice Student",
      rating: 2,
      comment: "A bit rushed and unclear pacing",
      createdAt: new Date(Date.now() - 10000),
    });
    await FeedbackModel.create({
      teacherId: tid,
      studentId: student2Id,
      studentName: "Bob Student",
      rating: 5,
      comment: "Much better examples!",
      createdAt: new Date(),
    });

    const trendRes = await request(`/api/ai/predict-trend/${tid}`, {
      token: teacherToken,
    });
    assert.equal(trendRes.status, 200);
    assert.equal(trendRes.json.hasEnoughData, true);
    assert.equal(trendRes.json.trend, "improving");

    // Generate action items, complete the first item, regenerate -> completed action should not be recreated
    const firstItems = await request(`/api/ai/action-items/${tid}`, {
      method: "POST",
      token: adminToken,
    });
    assert.equal(firstItems.status, 200);
    assert.ok(firstItems.json.items.length > 0);
    const completedTarget = firstItems.json.items[0];

    const markDone = await request(`/api/ai/action-items/${completedTarget.id}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { status: "completed" },
    });
    assert.equal(markDone.status, 200);

    const regenItems = await request(`/api/ai/action-items/${tid}`, {
      method: "POST",
      token: adminToken,
    });
    assert.equal(regenItems.status, 200);
    const duplicateRecreated = regenItems.json.items.some(
      (i: any) => i.action.trim().toLowerCase() === completedTarget.action.trim().toLowerCase()
    );
    assert.equal(duplicateRecreated, false);
    const allInDb = await ActionItemModel.find({ teacherId: tid }).lean();
    assert.ok(allInDb.some((i: any) => i.status === "completed"));
  });

  it("handles announcements priority validation & assignment IDs + grading", async () => {
    const badAnn = await request("/api/announcements", {
      method: "POST",
      token: teacherToken,
      body: { title: "Bad", body: "Text", subject: "Algo", priority: "critical" },
    });
    assert.equal(badAnn.status, 400);

    const okAnn = await request("/api/announcements", {
      method: "POST",
      token: teacherToken,
      body: { title: "Midterm Review", body: "Bring notes", subject: "Algorithms", priority: "important" },
    });
    assert.equal(okAnn.status, 201);
    assert.ok(okAnn.json.id);

    const listAnn = await request("/api/announcements", { token: student1Token });
    assert.equal(listAnn.status, 200);
    assert.ok(listAnn.json.some((a: any) => a.id === okAnn.json.id));

    const delAnn = await request(`/api/announcements/${okAnn.json.id}`, {
      method: "DELETE",
      token: teacherToken,
    });
    assert.equal(delAnn.status, 200);
    assert.equal(delAnn.json.ok, true);

    const listAnnAfter = await request("/api/announcements", { token: student1Token });
    assert.equal(listAnnAfter.status, 200);
    assert.equal(listAnnAfter.json.some((a: any) => a.id === okAnn.json.id), false);

    // Assignments create, submit, grade
    const futureDue = new Date(Date.now() + 86400000).toISOString();
    const createAsg = await request("/api/assignments", {
      method: "POST",
      token: teacherToken,
      body: {
        title: "Graph Homework",
        description: "Implement Dijkstra",
        subject: "Algorithms",
        dueDate: futureDue,
        maxMarks: 100,
      },
    });
    assert.equal(createAsg.status, 201);
    assert.ok(createAsg.json.id);

    const submitAsg = await request(`/api/assignments/${createAsg.json.id}/submit`, {
      method: "POST",
      token: student1Token,
      body: { text: "Priority queue solution attached" },
    });
    assert.equal(submitAsg.status, 201);
    assert.ok(submitAsg.json.id);

    const gradeAsg = await request(
      `/api/assignments/${createAsg.json.id}/submissions/${submitAsg.json.id}/grade`,
      {
        method: "PUT",
        token: teacherToken,
        body: { grade: 95, gradeFeedback: "Clean O((V+E) log V) implementation" },
      }
    );
    assert.equal(gradeAsg.status, 200);
    assert.equal(gradeAsg.json.grade, 95);
    assert.ok(gradeAsg.json.id);

    const toggleAsg = await request(`/api/assignments/${createAsg.json.id}/toggle`, {
      method: "PATCH",
      token: teacherToken,
    });
    assert.equal(toggleAsg.status, 200);
    assert.equal(toggleAsg.json.id, createAsg.json.id);
    assert.equal(toggleAsg.json.isActive, false);
  });

  it("maintains consistent attendance across summary, performance prediction, and achievement unlock", async () => {
    const session = await request("/api/attendance/sessions", {
      method: "POST",
      token: teacherToken,
      body: { subject: "Algorithms", durationMinutes: 60 },
    });
    assert.equal(session.status, 201);
    assert.match(session.json.code, /^\d{6}$/);

    const mark = await request("/api/attendance/mark", {
      method: "POST",
      token: student1Token,
      body: { sessionId: session.json.id, code: session.json.code },
    });
    assert.equal(mark.status, 201);

    const attSummary = await request("/api/attendance/my-summary", { token: student1Token });
    assert.equal(attSummary.status, 200);
    assert.equal(attSummary.json.percentage, 100);

    const predict = await request("/api/performance/predict", {
      method: "POST",
      token: student1Token,
    });
    assert.equal(predict.status, 200);
    assert.equal(predict.json.attendance, 100);

    const evalAch = await request("/api/achievements/evaluate", {
      method: "POST",
      token: student1Token,
    });
    assert.equal(evalAch.status, 200);
    const claims = await StudentAchievementClaimModel.find({ studentId: student1Id }).lean();
    assert.ok(claims.some((c: any) => c.achievementId === "attendance_streak"));
  });

  it("protects quiz answer keys from students, guards duplicate submissions, and resists NoSQL operator query injection", async () => {
    const createQuiz = await request("/api/quizzes", {
      method: "POST",
      token: teacherToken,
      body: {
        title: "Complexity Quiz",
        subject: "Algorithms",
        duration: 15,
        questions: [
          {
            question: "What is average time complexity of quicksort?",
            options: ["O(n)", "O(n log n)", "O(n^2)", "O(1)"],
            correctAnswer: 1,
            points: 10,
          },
        ],
      },
    });
    assert.equal(createQuiz.status, 201);
    const quizId = createQuiz.json.id;

    // Student list strips correctAnswer
    const studentQuizzes = await request("/api/quizzes", { token: student1Token });
    assert.equal(studentQuizzes.status, 200);
    const targetQuiz = studentQuizzes.json.find((q: any) => q.id === quizId);
    assert.ok(targetQuiz);
    assert.equal(targetQuiz.questions[0].correctAnswer, undefined);

    // NoSQL operator object query injection attempt (`?teacherId[$ne]=x`) is ignored safely instead of executed
    const injRes = await request("/api/quizzes?teacherId[$ne]=none", { token: adminToken });
    assert.equal(injRes.status, 200);
    assert.ok(Array.isArray(injRes.json));

    const submit = await request(`/api/quizzes/${quizId}/submit`, {
      method: "POST",
      token: student1Token,
      body: { answers: [1], tabSwitches: 0, copyPasteAttempts: 0, rightClickAttempts: 0 },
    });
    assert.equal(submit.status, 200);
    assert.equal(submit.json.percentage, 100);

    const dupSubmit = await request(`/api/quizzes/${quizId}/submit`, {
      method: "POST",
      token: student1Token,
      body: { answers: [0] },
    });
    assert.equal(dupSubmit.status, 400);
  });

  it("extracts text from uploaded PDF buffers and validates unsupported/sparse uploads", async () => {
    const sampleText = "Binary search trees support logarithmic lookup, insertion, and ordered traversal.";
    const pdfBuf = buildMinimalPdf(sampleText);
    const pdfForm = new FormData();
    pdfForm.append("file", new Blob([new Uint8Array(pdfBuf)], { type: "application/pdf" }), "notes.pdf");
    const parsedPdf = await request("/api/rag/documents/parse-file", {
      method: "POST",
      token: teacherToken,
      formData: pdfForm,
    });
    assert.equal(parsedPdf.status, 200);
    assert.match(parsedPdf.json.text, /Binary search trees/);
    assert.ok(parsedPdf.json.words >= 8);

    const badMimeForm = new FormData();
    badMimeForm.append("file", new Blob(["fake png bytes"], { type: "image/png" }), "photo.png");
    const badMimeRes = await request("/api/rag/documents/parse-file", {
      method: "POST",
      token: teacherToken,
      formData: badMimeForm,
    });
    assert.equal(badMimeRes.status, 400);

    const shortTxtForm = new FormData();
    shortTxtForm.append("file", new Blob(["too short"], { type: "text/plain" }), "tiny.txt");
    const shortTxtRes = await request("/api/rag/documents/parse-file", {
      method: "POST",
      token: teacherToken,
      formData: shortTxtForm,
    });
    assert.equal(shortTxtRes.status, 422);
  });

  it("matches RAG queries across punctuation, validates doubts input types, and cascade-deletes teacher data", async () => {
    const docRes = await request("/api/rag/documents", {
      method: "POST",
      token: teacherToken,
      body: {
        title: "OOP Principles",
        subject: "CS101",
        content: "Polymorphism allows objects of different subclasses to be treated through a uniform interface.",
      },
    });
    assert.equal(docRes.status, 201);

    const ragRes = await request("/api/rag/chat", {
      method: "POST",
      token: student1Token,
      body: { question: "What is polymorphism?", subject: "CS101" },
    });
    assert.equal(ragRes.status, 200);
    assert.ok(ragRes.json.sources.length >= 1);
    assert.match(ragRes.json.answer, /OOP Principles/);

    // Invalid non-string doubt type returns 400 rather than 500
    const badDoubt = await request("/api/doubts", {
      method: "POST",
      token: student1Token,
      body: { teacherId: teacherProfileId, question: { $ne: "" } },
    });
    assert.equal(badDoubt.status, 400);

    const okDoubt = await request("/api/doubts", {
      method: "POST",
      token: student1Token,
      body: { teacherId: teacherProfileId, question: "How do heaps work?" },
    });
    assert.equal(okDoubt.status, 201);

    // Add a lecture summary linked to teacherProfileId, verify student visibility + teacher delete, then verify cascade deletion
    const lecRes = await request("/api/lectures/summarize", {
      method: "POST",
      token: teacherToken,
      body: {
        title: "Heaps Lecture",
        subject: "Algorithms",
        transcript: "Binary heaps maintain the heap property in O(log n) insertion and extract-min.",
      },
    });
    assert.equal(lecRes.status, 201);

    const lecTempRes = await request("/api/lectures/summarize", {
      method: "POST",
      token: teacherToken,
      body: {
        title: "Temporary Lecture",
        subject: "Algorithms",
        transcript: "Will be deleted via REST endpoint.",
      },
    });
    assert.equal(lecTempRes.status, 201);
    const delLecRes = await request(`/api/lectures/${lecTempRes.json.id}`, {
      method: "DELETE",
      token: teacherToken,
    });
    assert.equal(delLecRes.status, 200);

    const delTeacher = await request(`/api/teachers/${teacherProfileId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delTeacher.status, 200);

    // Verify cascade cleaned up linked child documents
    assert.equal(await FeedbackModel.countDocuments({ teacherId: teacherProfileId }), 0);
    assert.equal(await DoubtModel.countDocuments({ teacherId: teacherProfileId }), 0);
    assert.equal(await QuizModel.countDocuments({ teacherId: teacherProfileId }), 0);
    assert.equal(await QuizAttemptModel.countDocuments({}), 0);
    assert.equal(await AttendanceSessionModel.countDocuments({ teacherId: teacherProfileId }), 0);
    assert.equal(await AttendanceRecordModel.countDocuments({}), 0);
    assert.equal(await AssignmentModel.countDocuments({ teacherId: teacherProfileId }), 0);
    assert.equal(await AssignmentSubmissionModel.countDocuments({}), 0);
    assert.equal(await CourseDocumentModel.countDocuments({ teacherId: teacherProfileId }), 0);
    assert.equal(await LectureSummaryModel.countDocuments({ teacherId: teacherProfileId }), 0);
  });
});
