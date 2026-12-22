import { logger } from "../logger.js";

export type LlmErrorKind = "transient" | "permanent";

export interface ClassifiedLlmError {
  kind: LlmErrorKind;
  reason: string;
  statusCode?: number;
  retryAfterMs?: number;
  rootMessage?: string;
}

export interface LlmCallMeta {
  model: string;
  attempts: number;
  retries: number;
  recovered: boolean;
  totalWaitMs: number;
  errorKind?: LlmErrorKind;
  errorReason?: string;
  fallbackUsed?: boolean;
  primaryModel?: string;
}

interface ErrorLike {
  name?: string;
  message?: string;
  code?: string;
  statusCode?: number;
  status?: number;
  responseHeaders?: Record<string, string>;
  responseBody?: string;
  data?: unknown;
  lastError?: unknown;
  cause?: unknown;
  error?: unknown;
  errors?: unknown[];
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

function unwrapErrorChain(root: unknown): ErrorLike[] {
  const chain: ErrorLike[] = [];
  const seen = new Set<unknown>();
  const queue: Array<{ node: unknown; depth: number }> = [{ node: root, depth: 0 }];

  while (queue.length > 0) {
    const { node, depth } = queue.shift()!;
    if (!node || typeof node !== "object" || seen.has(node) || depth > 6) continue;
    seen.add(node);
    const e = node as ErrorLike;
    chain.push(e);

    if (e.lastError) queue.push({ node: e.lastError, depth: depth + 1 });
    if (e.cause) queue.push({ node: e.cause, depth: depth + 1 });
    if (e.error) queue.push({ node: e.error, depth: depth + 1 });
    if (Array.isArray(e.errors)) {
      for (const child of e.errors) {
        queue.push({ node: child, depth: depth + 1 });
      }
    }
  }

  return chain;
}

function extractRetryAfterMsFromChain(chain: ErrorLike[]): number | undefined {
  for (const e of chain) {
    const headerVal = e.responseHeaders?.["retry-after"] ?? e.responseHeaders?.["Retry-After"];
    if (headerVal) {
      const secs = Number(headerVal);
      if (Number.isFinite(secs) && secs > 0) return Math.min(secs * 1000, 45_000);
      const dateMs = Date.parse(headerVal);
      if (Number.isFinite(dateMs)) {
        const diff = dateMs - Date.now();
        if (diff > 0) return Math.min(diff, 45_000);
      }
    }

    const text = `${e.responseBody ?? ""} ${e.message ?? ""}`;
    const secMatch =
      /retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i.exec(text) ??
      /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i.exec(text);
    if (secMatch) {
      const secs = Number(secMatch[1]);
      if (Number.isFinite(secs) && secs > 0) return Math.min(Math.ceil(secs * 1000), 45_000);
    }
  }
  return undefined;
}

export function classifyLlmError(err: unknown): ClassifiedLlmError {
  const chain = unwrapErrorChain(err);
  if (chain.length === 0) {
    return {
      kind: "permanent",
      reason: String(err).slice(0, 120) || "Unknown LLM error",
    };
  }

  const combinedText = chain
    .map((e) => `${e.name ?? ""} ${e.code ?? ""} ${e.message ?? ""} ${e.responseBody ?? ""} ${e.data ? JSON.stringify(e.data) : ""}`)
    .join(" ");

  let statusCode: number | undefined;
  for (const e of chain) {
    const s = e.statusCode ?? e.status;
    if (typeof s === "number") {
      statusCode = s;
      break;
    }
  }

  const rootMessage = chain[chain.length - 1]?.message ?? chain[0]?.message;

  if (PERMANENT_BODY_PATTERNS.some((re) => re.test(combinedText))) {
    return {
      kind: "permanent",
      reason: statusCode
        ? `HTTP ${statusCode}: permanent quota/auth/model error`
        : "Permanent provider error",
      statusCode,
      rootMessage: rootMessage?.slice(0, 180),
    };
  }

  if (statusCode !== undefined && PERMANENT_STATUS_CODES.has(statusCode)) {
    return {
      kind: "permanent",
      reason: `HTTP ${statusCode}: non-retryable client/model error`,
      statusCode,
      rootMessage: rootMessage?.slice(0, 180),
    };
  }

  const retryAfterMs = extractRetryAfterMsFromChain(chain);

  if (statusCode !== undefined && TRANSIENT_STATUS_CODES.has(statusCode)) {
    return {
      kind: "transient",
      reason: `HTTP ${statusCode}: transient rate limit or server error`,
      statusCode,
      retryAfterMs,
      rootMessage: rootMessage?.slice(0, 180),
    };
  }

  if (
    /ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|TimeoutError|AbortError|fetch failed|timeout|timed out|rate limit|too many requests|service unavailable|overloaded/i.test(
      combinedText
    )
  ) {
    const netCode = chain.find((e) => e.code)?.code;
    return {
      kind: "transient",
      reason: `Network/timeout/rate error (${netCode || "transient"})`,
      statusCode,
      retryAfterMs,
      rootMessage: rootMessage?.slice(0, 180),
    };
  }

  return {
    kind: "permanent",
    reason: rootMessage ? rootMessage.slice(0, 120) : "Unknown LLM error",
    statusCode,
    rootMessage: rootMessage?.slice(0, 180),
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
            rootMessage: lastClassified.rootMessage,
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
