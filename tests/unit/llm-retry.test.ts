import { describe, it, expect } from "vitest";
import { classifyLlmError, withLlmRetry } from "../../src/agent/llm-client.js";

describe("Agent: Gemini Error Classification & Retry", () => {
  it("classifies 429 RPM and 503 as transient and extracts retry delay", () => {
    const err429 = Object.assign(new Error("Rate limit exceeded. Please retry in 3.5s"), {
      statusCode: 429,
      responseBody: '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}',
    });
    const c1 = classifyLlmError(err429);
    expect(c1.kind).toBe("transient");
    expect(c1.retryAfterMs).toBe(3500);

    const c2 = classifyLlmError({ statusCode: 503, message: "Service Unavailable" });
    expect(c2.kind).toBe("transient");
  });

  it("classifies daily quota exhaustion, invalid key, and 404 model as permanent", () => {
    const dailyQuota = {
      statusCode: 429,
      responseBody: '{"error":{"message":"Quota exceeded for metric GenerateRequestsPerDayPerProject"}}',
    };
    expect(classifyLlmError(dailyQuota).kind).toBe("permanent");

    expect(classifyLlmError({ statusCode: 401, message: "API_KEY_INVALID" }).kind).toBe("permanent");
    expect(classifyLlmError({ statusCode: 404, message: "Model not found" }).kind).toBe("permanent");
  });

  it("retries transient errors with recovery and does not retry permanent errors", async () => {
    let calls = 0;
    const okRes = await withLlmRetry(
      "test-model",
      async () => {
        calls++;
        if (calls < 2) {
          throw Object.assign(new Error("Rate limit"), { statusCode: 429 });
        }
        return "ok";
      },
      { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 50 }
    );
    expect(okRes.value).toBe("ok");
    expect(okRes.meta.retries).toBe(1);
    expect(okRes.meta.recovered).toBe(true);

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
