import express, { type Request, type Response, type NextFunction } from "express";
import type { AuthInfo } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { config } from "./config.js";
import { logger } from "./logger.js";
import { createStubMcpHandler } from "./mcp/stub.js";

export type TokenVerifier = (token: string) => Promise<AuthInfo | null>;

export interface AppDependencies {
  verifyToken?: TokenVerifier;
  checkDb?: () => Promise<{ ok: boolean; restaurants?: number; dishes?: number }>;
  mcpHandler?: ReturnType<typeof createStubMcpHandler>;
}

const defaultStubVerifier: TokenVerifier = async (token) => {
  if (token === "dev-stub-token") {
    return {
      token,
      clientId: "stub-client",
      scopes: ["mcp"],
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      extra: { userId: "stub-user-1" },
    };
  }
  return null;
};

export function createApp(deps: AppDependencies = {}): express.Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  const verifyToken = deps.verifyToken ?? defaultStubVerifier;
  const mcpHandler = deps.mcpHandler ?? createStubMcpHandler();
  const nodeMcpHandler = toNodeHandler(mcpHandler, {
    onerror: (err) => logger.error({ err }, "MCP adapter error"),
  });

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  app.get("/health", async (_req, res) => {
    if (deps.checkDb) {
      try {
        const dbStatus = await deps.checkDb();
        res.status(dbStatus.ok ? 200 : 503).json({
          status: dbStatus.ok ? "ok" : "degraded",
          uptime: Math.floor(process.uptime()),
          ...dbStatus,
        });
        return;
      } catch (err) {
        logger.error({ err }, "Health check failed");
        res.status(503).json({ status: "error", uptime: Math.floor(process.uptime()) });
        return;
      }
    }
    res.json({
      status: "ok",
      uptime: Math.floor(process.uptime()),
      db: "not_configured",
    });
  });

  // Origin validation for /mcp when Origin header is present
  const allowedOrigins = new Set(
    (config.ALLOWED_ORIGINS ?? "http://localhost:3000,http://localhost:5173")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );

  function validateMcpOrigin(req: Request, res: Response, next: NextFunction) {
    const origin = req.headers.origin;
    if (!origin) {
      next();
      return;
    }
    if (allowedOrigins.has(origin) || origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) {
      next();
      return;
    }
    res.status(403).json({ error: "Forbidden origin" });
  }

  async function requireMcpBearerAuth(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.setHeader("WWW-Authenticate", "Bearer");
      res.status(401).json({ error: "Missing or invalid Bearer token" });
      return;
    }
    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      res.setHeader("WWW-Authenticate", "Bearer");
      res.status(401).json({ error: "Empty Bearer token" });
      return;
    }
    const authInfo = await verifyToken(token);
    if (!authInfo) {
      res.setHeader("WWW-Authenticate", 'Bearer error="invalid_token"');
      res.status(401).json({ error: "Invalid or expired Bearer token" });
      return;
    }
    (req as Request & { auth?: AuthInfo }).auth = authInfo;
    next();
  }

  app.all("/mcp", validateMcpOrigin, requireMcpBearerAuth, (req, res) => {
    void nodeMcpHandler(req, res, req.body);
  });

  return app;
}
