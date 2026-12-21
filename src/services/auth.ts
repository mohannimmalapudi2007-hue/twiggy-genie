import crypto from "node:crypto";
import { eq, and, isNull, gt } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { users, profiles, sessions, apiTokens, restaurants } from "../db/schema.js";
import { generateOpaqueToken, hashSecretToken } from "../domain/order.js";
import { normalizeCity } from "../domain/eta.js";
import { DomainError, type Diet, type UserProfile } from "../domain/types.js";

const CITY_CENTROID_CACHE = new Map<string, { lat: number; lng: number }>();

export async function getCityCentroid(db: Database, city: string): Promise<{ lat: number; lng: number }> {
  const normalized = normalizeCity(city);
  if (!normalized) {
    throw new DomainError("NOT_SERVICEABLE", `City "${city}" is not serviceable.`);
  }
  const cached = CITY_CENTROID_CACHE.get(normalized);
  if (cached) return cached;

  const rows = await db
    .select({ lat: restaurants.lat, lng: restaurants.lng })
    .from(restaurants)
    .where(eq(restaurants.city, normalized));

  if (rows.length === 0) {
    throw new DomainError("NOT_SERVICEABLE", `No restaurants found in ${normalized}.`);
  }
  const lat = rows.reduce((s, r) => s + r.lat, 0) / rows.length;
  const lng = rows.reduce((s, r) => s + r.lng, 0) / rows.length;
  const centroid = { lat, lng };
  CITY_CENTROID_CACHE.set(normalized, centroid);
  return centroid;
}

export async function createEvalUserAndToken(
  db: Database,
  input: { diet: Diet; allergens: string[]; city: string; budget?: number }
): Promise<{ userId: string; token: string }> {
  const normalizedCity = normalizeCity(input.city);
  if (!normalizedCity) {
    throw new DomainError("NOT_SERVICEABLE", `Unsupported city: ${input.city}`);
  }
  const centroid = await getCityCentroid(db, normalizedCity);
  const userId = crypto.randomUUID();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSecretToken(rawToken);
  const expiresAt = new Date(Date.now() + 35 * 24 * 60 * 60 * 1000); // 35 days

  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id: userId,
      email: `eval-${userId}@eval.twiggy.local`,
      passwordHash: null,
      isEval: true,
    });
    await tx.insert(profiles).values({
      userId,
      name: "Eval User",
      city: normalizedCity,
      address: `${normalizedCity} (approximate city location)`,
      lat: centroid.lat,
      lng: centroid.lng,
      diet: input.diet,
      allergens: input.allergens,
      defaultBudget: input.budget ?? null,
      preferences: {},
    });
    await tx.insert(apiTokens).values({
      id: crypto.randomUUID(),
      tokenHash,
      label: "eval-token",
      userId,
      expiresAt,
    });
  });

  return { userId, token: rawToken };
}

export async function verifyBearerToken(db: Database, rawToken: string): Promise<{ userId: string; expiresAt: number } | null> {
  const tokenHash = hashSecretToken(rawToken);
  const now = new Date();
  const rows = await db
    .select({
      userId: apiTokens.userId,
      expiresAt: apiTokens.expiresAt,
    })
    .from(apiTokens)
    .where(
      and(
        eq(apiTokens.tokenHash, tokenHash),
        isNull(apiTokens.revokedAt),
        gt(apiTokens.expiresAt, now)
      )
    )
    .limit(1);

  if (rows.length === 0) return null;
  return {
    userId: rows[0].userId,
    expiresAt: Math.floor(rows[0].expiresAt.getTime() / 1000),
  };
}

export async function createUserSession(db: Database, userId: string): Promise<{ rawSession: string; expiresAt: Date }> {
  const rawSession = generateOpaqueToken(32);
  const tokenHash = hashSecretToken(rawSession);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    id: crypto.randomUUID(),
    tokenHash,
    userId,
    expiresAt,
  });
  return { rawSession, expiresAt };
}

export async function verifySessionCookie(db: Database, rawSession: string): Promise<string | null> {
  const tokenHash = hashSecretToken(rawSession);
  const now = new Date();
  const rows = await db
    .select({ userId: sessions.userId })
    .from(sessions)
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);
  return rows[0]?.userId ?? null;
}

export async function getUserProfile(db: Database, userId: string): Promise<UserProfile> {
  const rows = await db
    .select()
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);

  if (rows.length === 0) {
    throw new DomainError("NOT_FOUND", "User profile not found");
  }
  const p = rows[0];
  return {
    userId: p.userId,
    name: p.name,
    city: p.city,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    diet: p.diet as Diet,
    allergens: p.allergens ?? [],
    defaultBudget: p.defaultBudget ?? null,
  };
}
