import { describe, it, expect } from "vitest";

/**
 * Mirror of the private generateIdempotencyKey from engine.ts.
 * Financial safety: duplicate transfers must be idempotent. The key must be
 * deterministic for retries and unique across different operations.
 */
async function generateIdempotencyKey(
  runId: string,
  stepId: string,
  attempt: number,
): Promise<string> {
  const input = `${runId}:${stepId}:${attempt}`;
  const encoder = new TextEncoder();
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

describe("idempotency-retry: transfer keys must be deterministic and collision-free", () => {
  it("same (runId, stepId, attempt) → identical key on every call", async () => {
    const key1 = await generateIdempotencyKey("run-abc", "step-1", 1);
    const key2 = await generateIdempotencyKey("run-abc", "step-1", 1);
    const key3 = await generateIdempotencyKey("run-abc", "step-1", 1);

    expect(key1).toBe(key2);
    expect(key2).toBe(key3);
    // SHA-256 always produces a 64-char hex string
    expect(key1).toHaveLength(64);
    expect(key1).toMatch(/^[0-9a-f]{64}$/);
  });

  it("different runId with same stepId → different key (no collision)", async () => {
    const keyA = await generateIdempotencyKey("run-1", "step-x", 1);
    const keyB = await generateIdempotencyKey("run-2", "step-x", 1);

    expect(keyA).not.toBe(keyB);

    // Also verify different attempt numbers produce different keys
    const keyC = await generateIdempotencyKey("run-1", "step-x", 2);
    expect(keyA).not.toBe(keyC);
  });

  it("split sub-keys: stepId-split-0 vs stepId-split-1 → unique keys", async () => {
    const runId = "run-split-test";
    const baseStep = "step-42";

    const key0 = await generateIdempotencyKey(runId, `${baseStep}-split-0`, 1);
    const key1 = await generateIdempotencyKey(runId, `${baseStep}-split-1`, 1);
    const key2 = await generateIdempotencyKey(runId, `${baseStep}-split-2`, 1);

    // All three must be distinct — a collision would mean duplicate transfers
    const uniqueKeys = new Set([key0, key1, key2]);
    expect(uniqueKeys.size).toBe(3);

    // Verify the base step key is also different from split sub-keys
    const baseKey = await generateIdempotencyKey(runId, baseStep, 1);
    expect(baseKey).not.toBe(key0);
    expect(baseKey).not.toBe(key1);
    expect(baseKey).not.toBe(key2);
  });
});
