import fs from "node:fs";
import path from "node:path";
import express, { type Request, type Response, type NextFunction } from "express";
import cookieParser from "cookie-parser";
import type { AuthInfo } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { sql } from "drizzle-orm";
import { config } from "./config.js";
import { logger } from "./logger.js";
import type { Database } from "./db/index.js";
import { restaurants, dishes } from "./db/schema.js";
import { systemClock, type Clock } from "./domain/types.js";
import { verifyBearerToken } from "./services/auth.js";
import { OrderSimulator } from "./services/simulator.js";
import { createApiRouter } from "./api/routes.js";
import { createStubMcpHandler } from "./mcp/stub.js";
import { createTwiggyMcpHandler } from "./mcp/server.js";

export type TokenVerifier = (token: string) => Promise<AuthInfo | null>;

export interface AppDependencies {
  db?: Database;
  simulator?: OrderSimulator;
  clock?: Clock;
  enforceOpenHours?: boolean;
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
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  const clock = deps.clock ?? systemClock;
  const enforceOpenHours = deps.enforceOpenHours ?? config.ENFORCE_OPEN_HOURS;

  const verifyToken: TokenVerifier =
    deps.verifyToken ??
    (deps.db
      ? async (token) => {
          const verified = await verifyBearerToken(deps.db!, token);
          if (!verified) return null;
          return {
            token,
            clientId: verified.userId,
            scopes: ["mcp"],
            expiresAt: verified.expiresAt,
            extra: { userId: verified.userId },
          };
        }
      : defaultStubVerifier);

  const mcpHandler =
    deps.mcpHandler ??
    (deps.db
      ? createTwiggyMcpHandler(deps.db, clock, enforceOpenHours)
      : createStubMcpHandler());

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
    if (deps.db) {
      try {
        const [rCount] = await deps.db
          .select({ count: sql<number>`count(*)::int` })
          .from(restaurants);
        const [dCount] = await deps.db
          .select({ count: sql<number>`count(*)::int` })
          .from(dishes);
        res.json({
          status: "ok",
          uptime: Math.floor(process.uptime()),
          db: "ok",
          restaurants: rCount.count,
          dishes: dCount.count,
        });
        return;
      } catch (err) {
        logger.error({ err }, "DB health check failed");
        res.status(503).json({ status: "error", uptime: Math.floor(process.uptime()), db: "error" });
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
    const sameOrigin = req.get("host") ? `${req.protocol}://${req.get("host")}` : "";
    if (
      allowedOrigins.has(origin) ||
      (sameOrigin && origin === sameOrigin) ||
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:")
    ) {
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

  if (deps.db) {
    const simulator = deps.simulator ?? new OrderSimulator(deps.db, config.SIM_STEP_SECONDS);
    app.use("/api", createApiRouter(deps.db, simulator, clock, enforceOpenHours));
  }

  // Serve built React frontend in production/single-origin mode
  const webDist = path.resolve("web/dist");
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^(?!\/api\/|\/mcp$|\/health$).*/, (_req, res) => {
      res.sendFile(path.join(webDist, "index.html"));
    });
  }

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    logger.error({ err }, "Unhandled server error");
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
