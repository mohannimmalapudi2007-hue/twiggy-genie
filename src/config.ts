import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).optional(),
  LLM_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_FALLBACK_MODEL: z.string().min(1).optional(),
  GEMINI_THINKING_LEVEL: z.enum(["minimal", "low", "medium", "high", "xhigh"]).optional(),
  SESSION_SECRET: z.string().min(16).default("dev-session-secret-change-in-production"),
  ENFORCE_OPEN_HOURS: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
  SIM_STEP_SECONDS: z.coerce.number().int().positive().default(30),
  ALLOWED_ORIGINS: z.string().optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(1).default("Twiggy Genie <onboarding@resend.dev>"),
});

export type AppConfig = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
    throw new Error("Invalid environment configuration");
  }
  return parsed.data;
}

export const config = loadConfig();

export function getActiveGeminiModel(override?: string): string {
  return override?.trim() || config.GEMINI_MODEL?.trim() || config.LLM_MODEL;
}

export const PRICING_CONFIG = {
  gstRate: 0,
  deliveryFee: 0,
  packagingFee: 0,
  highValueThreshold: 2000,
  confirmationTtlMinutes: 10,
  maxQuantityPerItem: 50,
  deliverySpeedKmH: 20,
} as const;
