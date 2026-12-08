import dns from "dns";

// Ensure Node's DNS resolver can resolve MongoDB Atlas SRV records in any environment
try {
  dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"]);
} catch {
  // Ignore if custom DNS servers cannot be set
}

import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import express, { type Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import { registerRoutes } from "./routes";
import { createServer } from "http";
import fs from "fs";
import { connectDb, disconnectDb } from "./db";
import { storage } from "./storage";
import https from "https";
import http from "http";


const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const envCandidates = [
  path.resolve(__dirname, "..", ".env"),
  path.resolve(__dirname, "..", "..", ".env"),
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "..", ".env"),
];
const envPath = envCandidates.find((p) => fs.existsSync(p));
const isDev = process.env.NODE_ENV !== "production";
if (envPath) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}

const app = express();
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", "ws:", "wss:", "https:"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }),
);
app.use(compression());
const httpServer = createServer(app);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectDbWithRetry() {
  let attempt = 0;
  let delayMs = 2000;

  while (true) {
    try {
      await connectDb();
      log("Successfully connected to MongoDB database.", "database");
      return;
    } catch (error) {
      attempt += 1;
      const message = error instanceof Error ? error.message : String(error);

      console.error(`[database] Connection attempt ${attempt} failed: ${message}`);
      const waitForMs = Math.min(delayMs, 15000);
      console.log(`[database] Retrying connection in ${Math.ceil(waitForMs / 1000)}s...`);
      await sleep(waitForMs);
      delayMs = Math.min(delayMs * 1.5, 15000);
    }
  }
}

const corsOrigin = process.env.CORS_ORIGIN;
const parsedOrigins = corsOrigin
  ? corsOrigin
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  : [];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      const isAllowed =
        parsedOrigins.length === 0
          ? isDev || /^https?:\/\/localhost(:\d+)?$/.test(origin)
          : parsedOrigins.includes("*") ||
            parsedOrigins.includes(origin) ||
            (isDev && /^https?:\/\/localhost(:\d+)?$/.test(origin));

      if (isAllowed) {
        callback(null, true);
      } else {
        console.warn(`[cors] Blocked origin: ${origin}`);
        callback(null, false);
      }
    },
    credentials: true,
  }),
);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

if (isDev) {
  app.get("/", (_req, res) => {
    res.status(200).send("Backend server is active.");
  });
}

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (isDev && capturedJsonResponse) {
        const sanitized =
          typeof capturedJsonResponse === "object" && capturedJsonResponse !== null && "token" in capturedJsonResponse
            ? { ...capturedJsonResponse, token: "[REDACTED]" }
            : capturedJsonResponse;
        const serialized = JSON.stringify(sanitized);
        logLine += ` :: ${serialized.length > 2000 ? serialized.slice(0, 2000) + "…" : serialized}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  try {
    // 1. Register routes & middleware immediately
    await registerRoutes(httpServer, app);

    app.use("/api/*", (_req, res) => {
      res.status(404).json({ error: "API endpoint not found" });
    });

    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      if (res.headersSent) return;
      const isCast = err?.name === "CastError";
      const status = isCast ? 400 : err.status || err.statusCode || 500;
      if (status >= 500) {
        console.error("[express] Unhandled server error:", err);
      }
      const message = isCast
        ? "Invalid resource identifier format"
        : process.env.NODE_ENV === "production" && status >= 500
          ? "Internal Server Error"
          : err.message || "Internal Server Error";

      res.status(status).json({ error: message, message });
    });

    if (process.env.NODE_ENV === "production") {
      const publicCandidates = [
        path.resolve(__dirname, "public"),
        path.resolve(process.cwd(), "dist", "public"),
      ];
      const publicDir = publicCandidates.find((dir) => fs.existsSync(path.join(dir, "index.html"))) || publicCandidates[1];
      const indexHtmlPath = path.join(publicDir, "index.html");
      if (fs.existsSync(publicDir) && fs.existsSync(indexHtmlPath)) {
        const assetsDir = path.join(publicDir, "assets");
        if (fs.existsSync(assetsDir)) {
          app.use(
            "/assets",
            express.static(assetsDir, {
              immutable: true,
              maxAge: "1y",
              index: false,
            }),
          );
        }
        app.use(
          express.static(publicDir, {
            maxAge: "1h",
            index: false,
          }),
        );
        app.get("*", (_req, res) => {
          res.setHeader("Cache-Control", "no-cache");
          res.sendFile(indexHtmlPath);
        });
      } else {
        log(`Frontend build folder not found at ${publicDir}`, "express");
      }
    }

    const isProduction = process.env.NODE_ENV === "production";
    const desiredPort = parseInt(
      (isProduction ? process.env.PORT : undefined) ||
        process.env.BACKEND_PORT ||
        process.env.PORT ||
        "5001",
      10,
    );

    httpServer.on("error", (err: any) => {
      if (err?.code === "EADDRINUSE") {
        console.error(
          `[server] Port ${desiredPort} is already in use.`,
        );
        process.exit(1);
      }
      throw err;
    });

    // 2. Start listening immediately so Render health checks never time out
    await new Promise<void>((resolve) => {
      httpServer.listen(desiredPort, "0.0.0.0", () => resolve());
    });

    log(`serving on port ${desiredPort}`);

    // 3. Connect to database in the background without blocking HTTP server
    connectDbWithRetry()
      .then(async () => {
        try {
          let shouldSeed = false;
          if (process.env.FORCE_SEED === "true") {
            shouldSeed = true;
          } else {
            try {
              const adminUser = await storage.getUserByEmail("admin@edu.com");
              if (!adminUser) {
                shouldSeed = true;
              }
            } catch (dbErr) {
              console.warn("[server] Skipping startup seed check after DB query error:", dbErr);
            }
          }

          if (shouldSeed) {
            log("Database not seeded. Running database seeding...", "server");
            const { seed } = await import("./seed");
            await seed();
          } else {
            log("Database already seeded. Skipping startup seeding.", "server");
          }
        } catch (seedError) {
          console.warn("[server] Database seeding check/operation failed:", seedError);
        }
      })
      .catch((err) => {
        console.error("[server] Unhandled background db connection error:", err);
      });

    // Keep-alive ping mechanism for Render free tier (runs every 14 minutes)
    const renderUrl = process.env.RENDER_EXTERNAL_URL;
    let keepAliveTimer: NodeJS.Timeout | null = null;
    if (renderUrl) {
      log(`Keep-alive pinger initialized targeting: ${renderUrl}`, "server");
      keepAliveTimer = setInterval(() => {
        try {
          log(`Sending keep-alive ping to ${renderUrl}...`, "server");
          const client = renderUrl.startsWith("https") ? https : http;
          client.get(renderUrl, (res) => {
            res.resume();
            log(`Keep-alive ping response status: ${res.statusCode}`, "server");
          }).on("error", (err) => {
            console.warn("[server] Keep-alive ping error:", err.message);
          });
        } catch (pingError) {
          console.warn("[server] Keep-alive ping exception:", pingError);
        }
      }, 14 * 60 * 1000); // 14 minutes
    } else {
      log("RENDER_EXTERNAL_URL is not set. Skipping keep-alive pinger.", "server");
    }

    const shutdown = async (signal: string) => {
      log(`Received ${signal}, shutting down gracefully...`, "server");
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
      }).catch(() => {});
      await disconnectDb().catch(() => {});
      process.exit(0);
    };
    process.once("SIGINT", () => { void shutdown("SIGINT"); });
    process.once("SIGTERM", () => { void shutdown("SIGTERM"); });
  } catch (error) {
    console.error("[server] Fatal server error:", error);
    await disconnectDb().catch(() => {});
    process.exit(1);
  }
})();
