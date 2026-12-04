import crypto from "node:crypto";
import cors from "cors";
import express, { type NextFunction, type Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { type AuthenticatedRequest, requireAuth } from "./middleware/auth.js";
import {
  assistantCommandSchema,
  loginSchema,
  memoryCreateSchema,
  memorySearchSchema,
  registerSchema,
  taskCreateSchema,
  validateBody,
} from "./middleware/validate.js";

export interface GatewayConfig {
  backendUrl: string;
  jwtSecret: string;
  internalServiceSecret: string;
  corsOrigin: string;
  fetchImpl?: typeof fetch;
}

export function createGatewayApp(config: GatewayConfig) {
  const app = express();
  const fetchFn = config.fetchImpl ?? fetch;

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin === "*" ? true : config.corsOrigin.split(","),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  // Correlation ID & sanitized request logging
  app.use((req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const cid = (req.headers["x-correlation-id"] as string) || crypto.randomUUID();
    req.correlationId = cid;
    res.setHeader("x-correlation-id", cid);
    const start = Date.now();
    res.on("finish", () => {
      const ms = Date.now() - start;
      console.info(
        `[gateway] ${req.method} ${req.originalUrl} status=${res.statusCode} duration=${ms}ms cid=${cid}`
      );
    });
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { detail: "Too many requests; please slow down." },
  });

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { detail: "Too many authentication attempts; try again shortly." },
  });

  app.get("/health", async (_req, res) => {
    let backendStatus = "unknown";
    try {
      const resp = await fetchFn(`${config.backendUrl}/health`);
      backendStatus = resp.ok ? "ok" : `error:${resp.status}`;
    } catch {
      backendStatus = "unreachable";
    }
    res.json({
      status: "ok",
      service: "novaos-api-gateway",
      backend: backendStatus,
    });
  });

  async function forwardToBackend(req: AuthenticatedRequest, res: Response) {
    const targetUrl = `${config.backendUrl}${req.originalUrl}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-Internal-Service-Key": config.internalServiceSecret,
      "X-Correlation-Id": req.correlationId || "",
    };
    if (req.headers.authorization) {
      headers["Authorization"] = req.headers.authorization;
    }
    if (req.user?.sub) {
      headers["X-User-Id"] = req.user.sub;
    }

    const hasBody = !["GET", "HEAD"].includes(req.method.toUpperCase());
    try {
      const upstream = await fetchFn(targetUrl, {
        method: req.method,
        headers,
        body: hasBody && req.body !== undefined ? JSON.stringify(req.body) : undefined,
      });
      const text = await upstream.text();
      res.status(upstream.status);
      try {
        res.json(JSON.parse(text));
      } catch {
        res.send(text);
      }
    } catch (err) {
      console.error("[gateway] Backend proxy error:", (err as Error).message);
      res.status(502).json({ detail: "Core AI Backend is temporarily unavailable." });
    }
  }

  app.use("/api", apiLimiter);

  // Public Auth Routes (with Zod validation + stricter rate limit)
  app.post("/api/auth/register", authLimiter, validateBody(registerSchema), forwardToBackend);
  app.post("/api/auth/login", authLimiter, validateBody(loginSchema), forwardToBackend);

  // Protected Routes (JWT verified at Gateway)
  const authGuard = requireAuth(config.jwtSecret);
  app.post("/api/assistant/command", authGuard, validateBody(assistantCommandSchema), forwardToBackend);
  app.post("/api/tasks", authGuard, validateBody(taskCreateSchema), forwardToBackend);
  app.post("/api/memory", authGuard, validateBody(memoryCreateSchema), forwardToBackend);
  app.post("/api/memory/search", authGuard, validateBody(memorySearchSchema), forwardToBackend);

  // Catch-all authenticated API proxy to Core AI Backend
  app.use("/api", authGuard, forwardToBackend);

  app.use((err: Error, _req: AuthenticatedRequest, res: Response, _next: NextFunction) => {
    console.error("[gateway] Unhandled error:", err.message);
    res.status(500).json({ detail: "Internal gateway error." });
  });

  return app;
}

