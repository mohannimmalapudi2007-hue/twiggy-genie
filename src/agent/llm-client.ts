import { logger } from "../logger.js";

export type LlmErrorKind = "transient" | "permanent";

export interface ClassifiedLlmError {
  kind: LlmErrorKind;
  reason: string;
  statusCode?: number;
  retryAfterMs?: number;
}

export interface LlmCallMeta {
  model: string;
  attempts: number;
  retries: number;
  recovered: boolean;
  totalWaitMs: number;
  errorKind?: LlmErrorKind;
  errorReason?: string;
}

const PERMANENT_BODY_PATTERNS = [
  /perday|per_day|generaterequestsperday/i,
  /api_key_invalid|invalid api key|api key not valid/i,
  /permission_denied|unauthenticated|unauthorized/i,
  /billing|account.*suspend|payment required/i,
  /not_found|no longer available|unsupported model/i,
  /invalid_argument/i,
  /"limit"\s*:\s*0\b/i,
];

const TRANSIENT_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
const PERMANENT_STATUS_CODES = new Set([400, 401, 403, 404, 422]);

function extractRetryAfterMs(err: unknown): number | undefined {
  const e = err as {
    responseHeaders?: Record<string, string>;
    responseBody?: string;
    message?: string;
  };
  const headerVal = e?.responseHeaders?.["retry-after"] ?? e?.responseHeaders?.["Retry-After"];
  if (headerVal) {
    const secs = Number(headerVal);
    if (Number.isFinite(secs) && secs > 0) return Math.min(secs * 1000, 45_000);
    const dateMs = Date.parse(headerVal);
    if (Number.isFinite(dateMs)) {
      const diff = dateMs - Date.now();
      if (diff > 0) return Math.min(diff, 45_000);
    }
  }

  const text = `${e?.responseBody ?? ""} ${e?.message ?? ""}`;
  const secMatch = /retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i.exec(text) ?? /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i.exec(text);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) return Math.min(Math.ceil(secs * 1000), 45_000);
  }
  return undefined;
}

export function classifyLlmError(err: unknown): ClassifiedLlmError {
  const e = err as {
    statusCode?: number;
    status?: number;
    code?: string;
    responseBody?: string;
    message?: string;
    cause?: { code?: string; message?: string };
  };

  const statusCode = e?.statusCode ?? e?.status;
  const body = `${e?.responseBody ?? ""} ${e?.message ?? ""}`;
  const netCode = e?.code ?? e?.cause?.code ?? "";

  if (PERMANENT_BODY_PATTERNS.some((re) => re.test(body))) {
    return {
      kind: "permanent",
      reason: statusCode ? `HTTP ${statusCode}: permanent quota/auth/model error` : "Permanent provider error",
      statusCode,
    };
  }

  if (statusCode !== undefined && PERMANENT_STATUS_CODES.has(statusCode)) {
    return {
      kind: "permanent",
      reason: `HTTP ${statusCode}: non-retryable client/model error`,
      statusCode,
    };
  }

  if (statusCode !== undefined && TRANSIENT_STATUS_CODES.has(statusCode)) {
    return {
      kind: "transient",
      reason: `HTTP ${statusCode}: transient rate limit or server error`,
      statusCode,
      retryAfterMs: extractRetryAfterMs(err),
    };
  }

  if (
    /ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|UND_ERR_CONNECT_TIMEOUT|fetch failed|timeout|rate limit/i.test(
      `${netCode} ${body}`
    )
  ) {
    return {
      kind: "transient",
      reason: `Network/timeout error (${netCode || "transient"})`,
      retryAfterMs: extractRetryAfterMs(err),
    };
  }

  return {
    kind: "permanent",
    reason: e?.message ? e.message.slice(0, 120) : "Unknown LLM error",
    statusCode,
  };
}

class LlmQuotaGate {
  private active = 0;
  private lastStartAt = 0;
  private queue: Array<() => void> = [];

  constructor(
    private readonly maxConcurrency: number,
    private readonly minIntervalMs: number
  ) {}

  async acquire(): Promise<() => void> {
    if (this.active >= this.maxConcurrency) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active++;

    const now = Date.now();
    const wait = Math.max(0, this.lastStartAt + this.minIntervalMs - now);
    this.lastStartAt = now + wait;
    if (wait > 0) {
      await new Promise((r) => setTimeout(r, wait));
    }

    return () => {
      this.active = Math.max(0, this.active - 1);
      const next = this.queue.shift();
      if (next) next();
    };
  }
}

const maxConcurrency = Math.max(1, Number(process.env.LLM_MAX_CONCURRENCY ?? 2));
const minIntervalMs = Math.max(0, Number(process.env.LLM_MIN_INTERVAL_MS ?? 400));
const globalGate = new LlmQuotaGate(maxConcurrency, minIntervalMs);

export async function withLlmRetry<T>(
  modelName: string,
  fn: () => Promise<T>,
  opts: { maxAttempts?: number; baseDelayMs?: number; maxDelayMs?: number } = {}
): Promise<{ value: T; meta: LlmCallMeta }> {
  const maxAttempts = opts.maxAttempts ?? 4;
  const baseDelayMs = opts.baseDelayMs ?? 1500;
  const maxDelayMs = opts.maxDelayMs ?? 30_000;

  let totalWaitMs = 0;
  let lastClassified: ClassifiedLlmError | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const release = await globalGate.acquire();
    try {
      const value = await fn();
      const meta: LlmCallMeta = {
        model: modelName,
        attempts: attempt,
        retries: attempt - 1,
        recovered: attempt > 1,
        totalWaitMs,
      };
      if (attempt > 1) {
        logger.info({ llm: meta }, "LLM call recovered after transient retry");
      }
      return { value, meta };
    } catch (err) {
      lastClassified = classifyLlmError(err);
      if (lastClassified.kind === "permanent" || attempt === maxAttempts) {
        logger.error(
          {
            model: modelName,
            attempt,
            retries: attempt - 1,
            errorKind: lastClassified.kind,
            reason: lastClassified.reason,
            statusCode: lastClassified.statusCode,
            totalWaitMs,
          },
          "LLM call failed"
        );
        const enriched = Object.assign(
          err instanceof Error ? err : new Error(String(err)),
          {
            llmMeta: {
              model: modelName,
              attempts: attempt,
              retries: attempt - 1,
              recovered: false,
              totalWaitMs,
              errorKind: lastClassified.kind,
              errorReason: lastClassified.reason,
            } satisfies LlmCallMeta,
          }
        );
        throw enriched;
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.floor(Math.random() * 600);
      const waitMs = Math.max(expDelay + jitter, lastClassified.retryAfterMs ?? 0);
      totalWaitMs += waitMs;

      logger.warn(
        {
          model: modelName,
          attempt,
          waitMs,
          reason: lastClassified.reason,
          statusCode: lastClassified.statusCode,
        },
        "Transient LLM error; backing off before retry"
      );

      await new Promise((r) => setTimeout(r, waitMs));
    } finally {
      release();
    }
  }

  throw new Error("Unreachable");
}
