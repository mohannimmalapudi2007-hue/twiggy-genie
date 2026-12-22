import { describe, it, expect } from "vitest";
import { classifyLlmError, withLlmRetry } from "../../src/agent/llm-client.js";

describe("Agent: Gemini Error Classification & Retry", () => {
  it("classifies AI_RetryError containing nested lastError 429 and 503 as transient", () => {
    const retryErr429 = Object.assign(new Error("Failed after 3 attempts. Last error: Too Many Requests"), {
      name: "AI_RetryError",
      lastError: {
        statusCode: 429,
        responseHeaders: { "retry-after": "4" },
        responseBody: '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}',
        message: "Too Many Requests",
      },
    });
    const c429 = classifyLlmError(retryErr429);
    expect(c429.kind).toBe("transient");
    expect(c429.statusCode).toBe(429);
    expect(c429.retryAfterMs).toBe(4000);

    const retryErr503 = Object.assign(new Error("Failed after 3 attempts."), {
      name: "AI_RetryError",
      lastError: {
        statusCode: 503,
        message: "Service Unavailable",
      },
    });
    const c503 = classifyLlmError(retryErr503);
    expect(c503.kind).toBe("transient");
    expect(c503.statusCode).toBe(503);
  });

  it("classifies nested cause network failures and extracts nested Retry-After body delay", () => {
    const netErr = Object.assign(new Error("fetch failed"), {
      cause: { code: "ECONNRESET", message: "socket hang up" },
    });
    expect(classifyLlmError(netErr).kind).toBe("transient");

    const nestedBodyDelay = Object.assign(new Error("Failed"), {
      lastError: {
        statusCode: 429,
        responseBody: '{"error":{"message":"Please retry in 3.5s"}}',
      },
    });
    const c = classifyLlmError(nestedBodyDelay);
    expect(c.kind).toBe("transient");
    expect(c.retryAfterMs).toBe(3500);
  });

  it("classifies daily quota exhaustion, invalid API key, and unsupported model as permanent", () => {
    const dailyQuota = {
      name: "AI_RetryError",
      lastError: {
        statusCode: 429,
        responseBody: '{"error":{"message":"Quota exceeded for metric GenerateRequestsPerDayPerProject"}}',
      },
    };
    expect(classifyLlmError(dailyQuota).kind).toBe("permanent");

    expect(classifyLlmError({ statusCode: 401, message: "API_KEY_INVALID" }).kind).toBe("permanent");
    expect(classifyLlmError({ statusCode: 404, message: "Model not found" }).kind).toBe("permanent");
  });

  it("recovers after transient error without duplicating tool execution, and stops on exhaustion or permanent error", async () => {
    let calls = 0;
    let toolExecutions = 0;
    const okRes = await withLlmRetry(
      "test-model",
      async () => {
        calls++;
        if (calls < 2) {
          throw Object.assign(new Error("AI_RetryError"), {
            lastError: { statusCode: 429, message: "Rate limit" },
          });
        }
        toolExecutions++;
        return "ok";
      },
      { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 50 }
    );
    expect(okRes.value).toBe("ok");
    expect(okRes.meta.retries).toBe(1);
    expect(okRes.meta.recovered).toBe(true);
    expect(toolExecutions).toBe(1);

    // Exhaustion
    let exhaustCalls = 0;
    try {
      await withLlmRetry(
        "test-model",
        async () => {
          exhaustCalls++;
          throw Object.assign(new Error("AI_RetryError"), {
            lastError: { statusCode: 503, message: "Unavailable" },
          });
        },
        { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 20 }
      );
      expect.unreachable();
    } catch (err) {
      const meta = (err as { llmMeta?: { retries: number; errorKind: string } }).llmMeta;
      expect(exhaustCalls).toBe(3);
      expect(meta?.retries).toBe(2);
      expect(meta?.errorKind).toBe("transient");
    }

    // Permanent
    let permCalls = 0;
    await expect(
      withLlmRetry(
        "test-model",
        async () => {
          permCalls++;
          throw Object.assign(new Error("API_KEY_INVALID"), { statusCode: 401 });
        },
        { maxAttempts: 4, baseDelayMs: 10 }
      )
    ).rejects.toThrow("API_KEY_INVALID");
    expect(permCalls).toBe(1);
  });
});
