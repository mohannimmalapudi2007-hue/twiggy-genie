import crypto from "node:crypto";
import express, { type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import { hash as argon2Hash, verify as argon2Verify } from "@node-rs/argon2";
import { eq, and, desc, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/index.js";
import {
  users,
  profiles,
  sessions,
  apiTokens,
  orders,
  orderItems,
  conversations,
  messages,
  passwordResetOtps,
} from "../db/schema.js";
import { isEmailConfigured, sendPasswordResetOtpEmail } from "../services/email.js";
import { runGenieTurn } from "../agent/orchestrator.js";
import { generateOpaqueToken, hashSecretToken } from "../domain/order.js";
import { normalizeCity } from "../domain/eta.js";
import { DomainError, systemClock, type Clock, type Diet } from "../domain/types.js";
import {
  createEvalUserAndToken,
  createUserSession,
  getCityCentroid,
  getUserProfile,
  verifyBearerToken,
  verifySessionCookie,
} from "../services/auth.js";
import { searchRestaurantsService, getMenuService } from "../services/catalog.js";
import { addToCartService, viewCartService } from "../services/cart.js";
import {
  cancelOrderService,
  placeOrderService,
  previewOrderService,
  trackOrderService,
} from "../services/order.js";
import type { OrderSimulator, OrderEventPayload } from "../services/simulator.js";
import { config } from "../config.js";

const SESSION_COOKIE = "twiggy_session";

const EvalTokenBodySchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1),
  budget: z.number().positive().optional(),
});

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1).max(80).default("Twiggy User"),
  city: z.string().min(1),
  address: z.string().min(1).max(200).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  defaultBudget: z.number().int().positive().nullable().optional(),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const ForgotPasswordSchema = z.object({
  email: z.string().email(),
});

const ResetPasswordSchema = z.object({
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
});

const UpdateProfileSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  city: z.string().min(1).optional(),
  address: z.string().min(1).max(200).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().int().positive().nullable().optional(),
});

export function handleDomainError(res: Response, err: unknown) {
  if (err instanceof DomainError) {
    const status =
      err.code === "NOT_FOUND"
        ? 404
        : err.code === "CART_RESTAURANT_CONFLICT"
          ? 409
          : err.code === "HIGH_VALUE_CONFIRMATION_REQUIRED" || err.code === "ACKNOWLEDGEMENT_REQUIRED"
            ? 409
            : 400;
    const payload: Record<string, unknown> = {
      code: err.code,
      message: err.message,
    };
    if (err.hint) {
      if (err.code === "HIGH_VALUE_CONFIRMATION_REQUIRED" && err.hint.startsWith("high_value_confirmation_id:")) {
        payload.high_value_confirmation_id = err.hint.slice("high_value_confirmation_id:".length);
      } else {
        payload.hint = err.hint;
      }
    }
    res.status(status).json(payload);
    return;
  }
  throw err;
}

export function createApiRouter(
  db: Database,
  simulator: OrderSimulator,
  clock: Clock = systemClock,
  enforceOpenHours = config.ENFORCE_OPEN_HOURS
): express.Router {
  const router = express.Router();

  const evalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  async function requireAuth(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice("Bearer ".length).trim();
      const verified = await verifyBearerToken(db, token);
      if (verified) {
        (req as Request & { userId?: string }).userId = verified.userId;
        next();
        return;
      }
    }
    const sessionCookie = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (sessionCookie) {
      const userId = await verifySessionCookie(db, sessionCookie);
      if (userId) {
        (req as Request & { userId?: string }).userId = userId;
        next();
        return;
      }
    }
    res.status(401).json({ error: "Authentication required" });
  }

  function getUserId(req: Request): string {
    return (req as Request & { userId: string }).userId;
  }

  // POST /api/eval/token
  router.post("/eval/token", evalLimiter, async (req, res, next) => {
    try {
      const parsed = EvalTokenBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({
          error: "Validation failed",
          fields: parsed.error.flatten().fieldErrors,
        });
        return;
      }
      const normalizedCity = normalizeCity(parsed.data.city);
      if (!normalizedCity) {
        res.status(422).json({
          error: "Validation failed",
          fields: { city: [`Unsupported city "${parsed.data.city}". Supported: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune.`] },
        });
        return;
      }
      const result = await createEvalUserAndToken(db, parsed.data);
      res.status(201).json({ token: result.token });
    } catch (err) {
      next(err);
    }
  });

  // Auth routes
  router.post("/auth/register", authLimiter, async (req, res, next) => {
    try {
      const parsed = RegisterSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({ error: "Validation failed", fields: parsed.error.flatten().fieldErrors });
        return;
      }
      const normalizedCity = normalizeCity(parsed.data.city);
      if (!normalizedCity) {
        res.status(422).json({ error: "Validation failed", fields: { city: ["Unsupported city"] } });
        return;
      }
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, parsed.data.email.toLowerCase()))
        .limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: "Email already registered" });
        return;
      }

      const centroid = await getCityCentroid(db, normalizedCity);
      const userId = crypto.randomUUID();
      const passwordHash = await argon2Hash(parsed.data.password);

      await db.transaction(async (tx) => {
        await tx.insert(users).values({
          id: userId,
          email: parsed.data.email.toLowerCase(),
          passwordHash,
          isEval: false,
        });
        await tx.insert(profiles).values({
          userId,
          name: parsed.data.name,
          city: normalizedCity,
          address: parsed.data.address ?? `${normalizedCity} (approximate city location)`,
          lat: centroid.lat,
          lng: centroid.lng,
          diet: parsed.data.diet,
          allergens: parsed.data.allergens,
          defaultBudget: parsed.data.defaultBudget ?? null,
          preferences: {},
        });
      });

      const { rawSession, expiresAt } = await createUserSession(db, userId);
      res.cookie(SESSION_COOKIE, rawSession, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.NODE_ENV === "production",
        expires: expiresAt,
      });
      const profile = await getUserProfile(db, userId);
      res.status(201).json({ user: { id: userId, email: parsed.data.email.toLowerCase() }, profile });
    } catch (err) {
      next(err);
    }
  });

  router.post("/auth/login", authLimiter, async (req, res, next) => {
    try {
      const parsed = LoginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({ error: "Validation failed", fields: parsed.error.flatten().fieldErrors });
        return;
      }
      const userRows = await db
        .select()
        .from(users)
        .where(eq(users.email, parsed.data.email.toLowerCase()))
        .limit(1);

      if (userRows.length === 0 || !userRows[0].passwordHash) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }
      const valid = await argon2Verify(userRows[0].passwordHash, parsed.data.password);
      if (!valid) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      const { rawSession, expiresAt } = await createUserSession(db, userRows[0].id);
      res.cookie(SESSION_COOKIE, rawSession, {
        httpOnly: true,
        sameSite: "lax",
        secure: config.NODE_ENV === "production",
        expires: expiresAt,
      });
      const profile = await getUserProfile(db, userRows[0].id);
      res.json({ user: { id: userRows[0].id, email: userRows[0].email }, profile });
    } catch (err) {
      next(err);
    }
  });

  router.post("/auth/logout", async (req, res, next) => {
    try {
      const sessionCookie = req.cookies?.[SESSION_COOKIE] as string | undefined;
      if (sessionCookie) {
        await db.delete(sessions).where(eq(sessions.tokenHash, hashSecretToken(sessionCookie)));
      }
      res.clearCookie(SESSION_COOKIE);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Forgot password -> send 6-digit email OTP
  const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.post("/auth/forgot-password", otpLimiter, async (req, res, next) => {
    try {
      const parsed = ForgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({ error: "Please enter a valid email address." });
        return;
      }

      if (!isEmailConfigured() && config.NODE_ENV === "production") {
        res.status(503).json({
          error: "Password reset email is not configured on this server yet. Please contact the administrator.",
        });
        return;
      }

      const email = parsed.data.email.trim().toLowerCase();
      const userRows = await db
        .select({ id: users.id, isEval: users.isEval })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (userRows.length > 0 && !userRows[0].isEval) {
        const userId = userRows[0].id;
        const otp = String(crypto.randomInt(100000, 1000000));
        const otpHash = hashSecretToken(`reset:${email}:${otp}`);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);

        await db.transaction(async (tx) => {
          await tx
            .update(passwordResetOtps)
            .set({ usedAt: now })
            .where(and(eq(passwordResetOtps.userId, userId), isNull(passwordResetOtps.usedAt)));
          await tx.insert(passwordResetOtps).values({
            id: crypto.randomUUID(),
            userId,
            email,
            otpHash,
            expiresAt,
            attempts: 0,
          });
        });

        try {
          await sendPasswordResetOtpEmail(email, otp);
        } catch {
          res.status(502).json({
            error: "Could not send the verification code right now. Please try again shortly.",
          });
          return;
        }
      }

      res.json({
        ok: true,
        message: "If an account exists for that email, a 6-digit verification code has been sent.",
        emailConfigured: isEmailConfigured(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/auth/reset-password", otpLimiter, async (req, res, next) => {
    try {
      const parsed = ResetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstErr =
          parsed.error.issues[0]?.message ?? "Please check the code and new password.";
        res.status(422).json({ error: firstErr });
        return;
      }

      const email = parsed.data.email.trim().toLowerCase();
      const candidateHash = hashSecretToken(`reset:${email}:${parsed.data.otp}`);
      const now = new Date();

      const outcome = await db.transaction(async (tx) => {
        const rows = await tx
          .select()
          .from(passwordResetOtps)
          .where(and(eq(passwordResetOtps.email, email), isNull(passwordResetOtps.usedAt)))
          .orderBy(desc(passwordResetOtps.createdAt))
          .limit(1)
          .for("update");

        if (rows.length === 0) {
          return { ok: false as const, error: "Invalid or expired verification code." };
        }
        const record = rows[0];
        if (record.expiresAt.getTime() <= now.getTime()) {
          await tx
            .update(passwordResetOtps)
            .set({ usedAt: now })
            .where(eq(passwordResetOtps.id, record.id));
          return { ok: false as const, error: "That code has expired. Please request a new one." };
        }
        if (record.attempts >= 5) {
          await tx
            .update(passwordResetOtps)
            .set({ usedAt: now })
            .where(eq(passwordResetOtps.id, record.id));
          return { ok: false as const, error: "Too many incorrect attempts. Please request a new code." };
        }

        const a = Buffer.from(record.otpHash, "hex");
        const b = Buffer.from(candidateHash, "hex");
        const match = a.length === b.length && crypto.timingSafeEqual(a, b);
        if (!match) {
          const nextAttempts = record.attempts + 1;
          await tx
            .update(passwordResetOtps)
            .set({
              attempts: nextAttempts,
              ...(nextAttempts >= 5 ? { usedAt: now } : {}),
            })
            .where(eq(passwordResetOtps.id, record.id));
          return { ok: false as const, error: "Incorrect verification code. Please try again." };
        }

        const newHash = await argon2Hash(parsed.data.newPassword);
        await tx
          .update(users)
          .set({ passwordHash: newHash })
          .where(eq(users.id, record.userId));
        await tx
          .update(passwordResetOtps)
          .set({ usedAt: now })
          .where(eq(passwordResetOtps.id, record.id));
        // Revoke all old sessions after password reset
        await tx.delete(sessions).where(eq(sessions.userId, record.userId));
        return { ok: true as const };
      });

      if (!outcome.ok) {
        res.status(400).json({ error: outcome.error });
        return;
      }

      res.json({ ok: true, message: "Password updated. You can sign in now." });
    } catch (err) {
      next(err);
    }
  });

  // Profile
  router.get("/profile", requireAuth, async (req, res, next) => {
    try {
      const profile = await getUserProfile(db, getUserId(req));
      res.json({ profile });
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  router.patch("/profile", requireAuth, async (req, res, next) => {
    try {
      const parsed = UpdateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({ error: "Validation failed", fields: parsed.error.flatten().fieldErrors });
        return;
      }
      const userId = getUserId(req);
      const current = await getUserProfile(db, userId);

      let nextCity = current.city;
      let nextLat = current.lat;
      let nextLng = current.lng;
      let nextAddress = parsed.data.address ?? current.address;

      if (parsed.data.city) {
        const normalized = normalizeCity(parsed.data.city);
        if (!normalized) {
          res.status(422).json({ error: "Unsupported city" });
          return;
        }
        nextCity = normalized;
        const centroid = await getCityCentroid(db, normalized);
        nextLat = centroid.lat;
        nextLng = centroid.lng;
        if (!parsed.data.address) {
          nextAddress = `${normalized} (approximate city location)`;
        }
      }

      await db
        .update(profiles)
        .set({
          name: parsed.data.name ?? current.name,
          city: nextCity,
          address: nextAddress,
          lat: nextLat,
          lng: nextLng,
          diet: parsed.data.diet ?? current.diet,
          allergens: parsed.data.allergens ?? current.allergens,
          defaultBudget:
            parsed.data.defaultBudget !== undefined
              ? parsed.data.defaultBudget
              : current.defaultBudget,
          updatedAt: new Date(),
        })
        .where(eq(profiles.userId, userId));

      const updated = await getUserProfile(db, userId);
      res.json({ profile: updated });
    } catch (err) {
      next(err);
    }
  });

  // Token management
  router.get("/tokens", requireAuth, async (req, res, next) => {
    try {
      const rows = await db
        .select({
          id: apiTokens.id,
          label: apiTokens.label,
          expiresAt: apiTokens.expiresAt,
          revokedAt: apiTokens.revokedAt,
          createdAt: apiTokens.createdAt,
        })
        .from(apiTokens)
        .where(eq(apiTokens.userId, getUserId(req)))
        .orderBy(desc(apiTokens.createdAt));
      res.json({ tokens: rows });
    } catch (err) {
      next(err);
    }
  });

  router.post("/tokens", requireAuth, async (req, res, next) => {
    try {
      const label = typeof req.body?.label === "string" && req.body.label.trim() ? req.body.label.trim().slice(0, 60) : "MCP Token";
      const rawToken = generateOpaqueToken(32);
      const id = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await db.insert(apiTokens).values({
        id,
        tokenHash: hashSecretToken(rawToken),
        label,
        userId: getUserId(req),
        expiresAt,
      });
      res.status(201).json({ id, label, token: rawToken, expiresAt: expiresAt.toISOString() });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/tokens/:id", requireAuth, async (req, res, next) => {
    try {
      const updated = await db
        .update(apiTokens)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(apiTokens.id, String(req.params.id)),
            eq(apiTokens.userId, getUserId(req)),
            isNull(apiTokens.revokedAt)
          )
        )
        .returning({ id: apiTokens.id });

      if (updated.length === 0) {
        res.status(404).json({ error: "Token not found" });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  // Catalog
  router.get("/restaurants", requireAuth, async (req, res) => {
    try {
      const profile = await getUserProfile(db, getUserId(req));
      const q = req.query;
      const result = await searchRestaurantsService(
        db,
        profile,
        null,
        {
          query: typeof q.query === "string" ? q.query : undefined,
          cuisine: typeof q.cuisine === "string" ? q.cuisine : undefined,
          veg_only: q.veg_only === "true",
          min_price: q.min_price ? Number(q.min_price) : undefined,
          max_price: q.max_price ? Number(q.max_price) : undefined,
          min_rating: q.min_rating ? Number(q.min_rating) : undefined,
          max_eta_minutes: q.max_eta_minutes ? Number(q.max_eta_minutes) : undefined,
          min_spice: q.min_spice ? Number(q.min_spice) : undefined,
          max_spice: q.max_spice ? Number(q.max_spice) : undefined,
          limit: q.limit ? Number(q.limit) : undefined,
          cursor: typeof q.cursor === "string" ? q.cursor : undefined,
        },
        clock,
        enforceOpenHours
      );
      res.json(result);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  router.get("/restaurants/:id/menu", requireAuth, async (req, res) => {
    try {
      const profile = await getUserProfile(db, getUserId(req));
      const result = await getMenuService(
        db,
        profile,
        null,
        String(req.params.id),
        clock,
        enforceOpenHours
      );
      res.json(result);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  // Cart
  router.get("/cart", requireAuth, async (req, res) => {
    try {
      const cart = await viewCartService(db, getUserId(req), clock, enforceOpenHours);
      res.json(cart);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  router.post("/cart/items", requireAuth, async (req, res) => {
    try {
      const cart = await addToCartService(db, getUserId(req), req.body, clock, enforceOpenHours);
      res.json(cart);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  router.delete("/cart/items/:dishId", requireAuth, async (req, res) => {
    try {
      const cart = await addToCartService(
        db,
        getUserId(req),
        { dish_id: String(req.params.dishId), mode: "set", quantity: 0 },
        clock,
        enforceOpenHours
      );
      res.json(cart);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  // Orders
  router.post("/orders/preview", requireAuth, async (req, res) => {
    try {
      const preview = await previewOrderService(
        db,
        getUserId(req),
        req.body ?? {},
        clock,
        enforceOpenHours
      );
      res.json(preview);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  router.post("/orders", requireAuth, async (req, res) => {
    try {
      const order = await placeOrderService(
        db,
        getUserId(req),
        req.body ?? {},
        clock,
        enforceOpenHours,
        config.SIM_STEP_SECONDS
      );
      res.status(201).json(order);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  router.get("/orders", requireAuth, async (req, res, next) => {
    try {
      await simulator.tick();
      const rows = await db
        .select()
        .from(orders)
        .where(eq(orders.userId, getUserId(req)))
        .orderBy(desc(orders.createdAt))
        .limit(50);
      res.json({ orders: rows });
    } catch (err) {
      next(err);
    }
  });

  router.get("/orders/:id", requireAuth, async (req, res) => {
    try {
      const tracked = await trackOrderService(db, getUserId(req), String(req.params.id), clock);
      res.json(tracked);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  router.post("/orders/:id/cancel", requireAuth, async (req, res) => {
    try {
      const cancelled = await cancelOrderService(db, getUserId(req), String(req.params.id));
      res.json(cancelled);
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  // G3: Live order tracking SSE
  router.get("/orders/:id/events", requireAuth, async (req, res) => {
    try {
      const userId = getUserId(req);
      const orderId = String(req.params.id);
      const initial = await trackOrderService(db, userId, orderId, clock);

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();

      res.write("retry: 5000\n\n");
      res.write(`event: snapshot\ndata: ${JSON.stringify(initial)}\n\n`);

      const onEvent = (payload: OrderEventPayload) => {
        if (payload.userId !== userId) return;
        res.write(`event: status\ndata: ${JSON.stringify(payload)}\n\n`);
      };

      simulator.on(`order:${orderId}`, onEvent);
      const heartbeat = setInterval(() => {
        res.write(": heartbeat\n\n");
      }, 15_000);

      req.on("close", () => {
        clearInterval(heartbeat);
        simulator.off(`order:${orderId}`, onEvent);
      });
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  // G2: Preference memory ("your usual")
  router.get("/profile/usuals", requireAuth, async (req, res, next) => {
    try {
      const userId = getUserId(req);
      const pastOrders = await db
        .select()
        .from(orders)
        .where(eq(orders.userId, userId))
        .orderBy(desc(orders.createdAt))
        .limit(20);

      if (pastOrders.length === 0) {
        res.json({ usuals: [] });
        return;
      }
      const counts = new Map<string, { restaurantId: string; restaurantName: string; count: number; lastOrderId: string }>();
      for (const o of pastOrders) {
        const cur = counts.get(o.restaurantId);
        if (cur) {
          cur.count++;
        } else {
          counts.set(o.restaurantId, {
            restaurantId: o.restaurantId,
            restaurantName: o.restaurantName,
            count: 1,
            lastOrderId: o.id,
          });
        }
      }
      const top = [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 3);
      const usuals = [];
      for (const t of top) {
        const items = await db
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, t.lastOrderId));
        usuals.push({ ...t, items });
      }
      res.json({ usuals });
    } catch (err) {
      next(err);
    }
  });

  // Genie Chat (M4 + G1)
  const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.post("/chat", requireAuth, chatLimiter, async (req, res, next) => {
    try {
      const msg = typeof req.body?.message === "string" ? req.body.message.trim() : "";
      if (!msg && !req.body?.confirmAction) {
        res.status(422).json({ error: "message or confirmAction is required" });
        return;
      }
      const userId = getUserId(req);
      const mcpUrl = `http://127.0.0.1:${config.PORT}/mcp`;

      const wantsStream =
        req.headers.accept?.includes("text/event-stream") || req.query.stream === "true";

      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders();
      }

      const result = await runGenieTurn({
        db,
        userId,
        mcpUrl,
        message: msg || "confirm",
        conversationId: typeof req.body?.conversationId === "string" ? req.body.conversationId : undefined,
        confirmAction: Boolean(req.body?.confirmAction),
      });

      if (wantsStream) {
        for (const t of result.toolTrace) {
          res.write(`event: trace\ndata: ${JSON.stringify(t)}\n\n`);
        }
        res.write(`event: done\ndata: ${JSON.stringify(result)}\n\n`);
        res.end();
        return;
      }

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get("/conversations", requireAuth, async (req, res, next) => {
    try {
      const rows = await db
        .select({
          id: conversations.id,
          title: conversations.title,
          createdAt: conversations.createdAt,
          updatedAt: conversations.updatedAt,
        })
        .from(conversations)
        .where(eq(conversations.userId, getUserId(req)))
        .orderBy(desc(conversations.updatedAt))
        .limit(20);
      res.json({ conversations: rows });
    } catch (err) {
      next(err);
    }
  });

  router.get("/conversations/:id", requireAuth, async (req, res, next) => {
    try {
      const convRows = await db
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.id, String(req.params.id)),
            eq(conversations.userId, getUserId(req))
          )
        )
        .limit(1);
      if (convRows.length === 0) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }
      const msgRows = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, convRows[0].id))
        .orderBy(messages.createdAt);
      res.json({ conversation: convRows[0], messages: msgRows });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
