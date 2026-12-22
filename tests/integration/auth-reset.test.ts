import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { createApp } from "../../src/app.js";
import { getDb, closeDb } from "../../src/db/index.js";
import { users, passwordResetOtps } from "../../src/db/schema.js";
import { hashSecretToken } from "../../src/domain/order.js";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Integration: Forgot Password & OTP Reset", () => {
  let server: Server;
  let baseUrl: string;
  const email = `reset-${crypto.randomUUID().slice(0, 8)}@test.twiggy.local`;

  beforeAll(async () => {
    const db = getDb();
    const app = createApp({ db });
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: "OldPassword123",
        name: "Reset Tester",
        city: "Bengaluru",
        diet: "veg",
        allergens: [],
      }),
    });
    expect(reg.status).toBe(201);
  });

  afterAll(async () => {
    const db = getDb();
    await db.delete(users).where(eq(users.email, email));
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closeDb();
  });

  it("rejects wrong OTP, accepts valid OTP, updates password, and rejects old password", async () => {
    const db = getDb();
    const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    expect(u).toBeTruthy();

    // Insert a known hashed OTP (as forgot-password does)
    const otp = "482917";
    await db.insert(passwordResetOtps).values({
      id: crypto.randomUUID(),
      userId: u.id,
      email,
      otpHash: hashSecretToken(`reset:${email}:${otp}`),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      attempts: 0,
    });

    // Wrong OTP fails
    const bad = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp: "111111", newPassword: "NewPassword456" }),
    });
    expect(bad.status).toBe(400);

    // Correct OTP succeeds
    const good = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp, newPassword: "NewPassword456" }),
    });
    expect(good.status).toBe(200);

    // Reusing OTP fails
    const reuse = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp, newPassword: "AnotherPassword789" }),
    });
    expect(reuse.status).toBe(400);

    // Old password rejected; new password accepted
    const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "OldPassword123" }),
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "NewPassword456" }),
    });
    expect(newLogin.status).toBe(200);
  });
});
