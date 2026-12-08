import { Router } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import crypto from "crypto";
import { storage } from "../storage";
import { signupSchema, loginSchema, UserModel, PasswordResetTokenModel } from "@shared/schema";
import {
  authenticateToken,
  requireRole,
  AuthRequest,
  JWT_SECRET,
  revokeTokenJti,
  authRateLimiter,
  upload,
  recordAuditLog,
  stripUtf8Bom
} from "./common";
import csv from "csv-parser";
import { Readable } from "stream";

const router = Router();

router.post("/auth/signup", authRateLimiter, async (req, res) => {
  try {
    const data = signupSchema.parse(req.body);
    const normalizedEmail = data.email.trim().toLowerCase();
    
    const existingUser = await storage.getUserByEmail(normalizedEmail);
    if (existingUser) {
      return res.status(400).json({ error: "Email already registered" });
    }

    const user = await storage.createUser({
      ...data,
      email: normalizedEmail,
      role: "student",
      username: normalizedEmail.split("@")[0],
    });

    const jti = crypto.randomUUID();
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name, jti },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    await recordAuditLog(user.id, user.name, user.role, "signup", {
      detail: `User registered with email ${user.email}`,
      ip: req.ip
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        department: user.department,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message });
    }
    console.error("Signup error:", error);
    res.status(500).json({ error: "Failed to create account" });
  }
});

router.post("/auth/login", authRateLimiter, async (req, res) => {
  try {
    const data = loginSchema.parse(req.body);
    const identifier = data.email.trim();
    
    const user =
      (await storage.getUserByEmail(identifier.toLowerCase())) ||
      (await storage.getUserByUsername(identifier));
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    if ((user as any).status && (user as any).status !== "active") {
      return res.status(403).json({ error: "Your account has been suspended or deactivated" });
    }

    const validPassword = await bcrypt.compare(data.password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    await UserModel.updateOne({ _id: user.id }, { $set: { lastLogin: new Date() } }).catch(() => {});

    const jti = crypto.randomUUID();
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name, jti },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    await recordAuditLog(user.id, user.name, user.role, "login", {
      detail: `User logged in`,
      ip: req.ip
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        department: user.department,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors[0].message });
    }
    console.error("Login error:", error);
    res.status(500).json({ error: "Login failed" });
  }
});

router.get("/auth/me", authenticateToken, async (req: AuthRequest, res) => {
  try {
    const user = await storage.getUser(req.user!.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
    });
  } catch (error) {
    console.error("Get user error:", error);
    res.status(500).json({ error: "Failed to get user" });
  }
});

router.post("/auth/logout", authenticateToken, async (req: AuthRequest, res) => {
  const jti = req.tokenJti;
  const exp = req.tokenExp;
  if (!jti || !exp) {
    return res.json({ ok: true });
  }
  const expiresAtMs = exp * 1000;
  await revokeTokenJti(jti, expiresAtMs);
  res.json({ ok: true });
});

router.post("/auth/forgot-password", authRateLimiter, async (req, res) => {
  try {
    const rawEmail = req.body?.email;
    if (typeof rawEmail !== "string" || !rawEmail.trim()) {
      return res.status(400).json({ error: "Email is required" });
    }
    const email = rawEmail.trim().toLowerCase();
    const user = await storage.getUserByEmail(email);
    let devResetCode: string | undefined;

    if (user) {
      const code = crypto.randomInt(100000, 1000000).toString();
      const tokenHash = crypto.createHash("sha256").update(code).digest("hex");
      await PasswordResetTokenModel.deleteMany({ userId: user.id });
      await PasswordResetTokenModel.create({
        userId: user.id,
        email: user.email,
        tokenHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      });
      await recordAuditLog(user.id, user.name, user.role, "password_reset_requested", {
        detail: `Password reset requested for ${user.email}`,
        ip: req.ip,
      });
      if (process.env.NODE_ENV !== "production") {
        devResetCode = code;
      }
    }

    res.json({
      ok: true,
      message: "If an account exists for that email, a password reset code has been generated.",
      ...(devResetCode ? { resetCode: devResetCode } : {}),
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({ error: "Failed to process password reset request" });
  }
});

router.post("/auth/reset-password", authRateLimiter, async (req, res) => {
  try {
    const { email: rawEmail, code: rawCode, newPassword } = (req.body || {}) as {
      email?: unknown;
      code?: unknown;
      newPassword?: unknown;
    };
    if (
      typeof rawEmail !== "string" ||
      typeof rawCode !== "string" ||
      typeof newPassword !== "string" ||
      !rawEmail.trim() ||
      !rawCode.trim()
    ) {
      return res.status(400).json({ error: "Email, reset code, and new password are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters" });
    }

    const email = rawEmail.trim().toLowerCase();
    const tokenHash = crypto.createHash("sha256").update(rawCode.trim()).digest("hex");
    const resetDoc = await PasswordResetTokenModel.findOne({
      email,
      tokenHash,
      expiresAt: { $gt: new Date() },
    });
    if (!resetDoc) {
      return res.status(400).json({ error: "Invalid or expired reset code" });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updatedUser = await UserModel.findByIdAndUpdate(
      resetDoc.userId,
      { password: passwordHash },
      { new: true }
    ).lean();
    await PasswordResetTokenModel.deleteMany({ userId: resetDoc.userId });

    if (!updatedUser) {
      return res.status(404).json({ error: "User not found" });
    }

    await recordAuditLog((updatedUser as any)._id.toString(), (updatedUser as any).name, (updatedUser as any).role, "password_reset", {
      detail: `Password reset completed for ${(updatedUser as any).email}`,
      ip: req.ip,
    });

    res.json({ ok: true, message: "Password updated successfully. Please sign in." });
  } catch (error) {
    console.error("Reset password error:", error);
    res.status(500).json({ error: "Failed to reset password" });
  }
});

// Protected remote seed endpoint — only works when SEED_SECRET env var is set
router.post("/admin/seed", authRateLimiter, async (req, res) => {
  try {
    const secret = process.env.SEED_SECRET;
    if (!secret) {
      return res.status(403).json({ error: "Remote seeding is not enabled on this server" });
    }
    const providedRaw = req.headers["x-seed-secret"] || req.body?.seedSecret;
    const provided = typeof providedRaw === "string" ? providedRaw : "";
    const providedDigest = crypto.createHash("sha256").update(provided).digest();
    const secretDigest = crypto.createHash("sha256").update(secret).digest();
    if (!provided || !crypto.timingSafeEqual(providedDigest, secretDigest)) {
      return res.status(403).json({ error: "Invalid seed secret" });
    }
    const { seed } = await import("../seed");
    await seed();
    await recordAuditLog("system", "System", "admin", "db_seed", {
      detail: "Database seeded successfully via remote seed",
      ip: req.ip
    });
    res.json({ ok: true, message: "Database seeded successfully" });
  } catch (error: any) {
    console.error("Remote seed error:", error);
    res.status(500).json({ error: error?.message || "Seeding failed" });
  }
});

router.post("/admin/students/bulk-import", authenticateToken, requireRole("admin"), upload.single('file'), async (req: AuthRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const students: any[] = [];
    const errors: string[] = [];

    const readableStream = Readable.from(stripUtf8Bom(req.file.buffer.toString("utf-8")));
    
    await new Promise((resolve, reject) => {
      readableStream
        .pipe(csv())
        .on('data', (row) => {
          try {
            const email = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
            const name = typeof row.name === "string" ? row.name.trim() : "";
            if (!name || !email) {
              errors.push(`Row with email ${row.email || 'unknown'} missing name or email`);
              return;
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
              errors.push(`Invalid email format: ${email}`);
              return;
            }

            students.push({
              name,
              email,
              username: email.split("@")[0],
              password: row.password?.trim() || "student123",
              department: row.department?.trim() || undefined,
              role: "student",
            });
          } catch (error) {
            errors.push(`Error processing row: ${error}`);
          }
        })
        .on('end', resolve)
        .on('error', reject);
    });

    if (errors.length > 0) {
      return res.status(400).json({ 
        error: "CSV validation failed", 
        details: errors 
      });
    }

    if (students.length === 0) {
      return res.status(400).json({ error: "CSV file contains no student rows" });
    }

    const createdStudents = [];
    for (const studentData of students) {
      try {
        const existing = await storage.getUserByEmail(studentData.email);
        if (existing) {
          errors.push(`Student with email ${studentData.email} already exists`);
          continue;
        }
        const student = await storage.createUser(studentData);
        createdStudents.push({
          id: student.id,
          name: student.name,
          email: student.email,
          role: student.role,
          department: student.department
        });
      } catch (error) {
        errors.push(`Failed to create student ${studentData.email}: ${error}`);
      }
    }

    if (errors.length > 0) {
      return res.status(207).json({ 
        message: "Partial import completed", 
        imported: createdStudents.length,
        total: students.length,
        errors: errors,
        students: createdStudents
      });
    }

    await recordAuditLog(req.user!.id, req.user!.name, req.user!.role, "student_bulk_import", {
      detail: `Successfully imported ${createdStudents.length} students from CSV`,
      ip: req.ip
    });

    res.json({
      message: "All students imported successfully",
      imported: createdStudents.length,
      total: students.length,
      students: createdStudents
    });
  } catch (error: any) {
    console.error("Bulk import students error:", error);
    res.status(500).json({ error: error?.message || "Failed to import students" });
  }
});


export default router;
