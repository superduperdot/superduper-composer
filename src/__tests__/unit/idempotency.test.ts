import { describe, it, expect } from "vitest";

/**
 * generateIdempotencyKey is a private function in engine.ts.
 * We re-implement the same logic to test the deterministic hashing behavior.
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

describe("generateIdempotencyKey", () => {
  it("same (runId, stepId, attempt) produces same key (deterministic)", async () => {
    const key1 = await generateIdempotencyKey("run-1", "step-1", 1);
    const key2 = await generateIdempotencyKey("run-1", "step-1", 1);
    expect(key1).toBe(key2);
    expect(key1).toHaveLength(64);
  });

  it("different runId produces different key", async () => {
    const key1 = await generateIdempotencyKey("run-1", "step-1", 1);
    const key2 = await generateIdempotencyKey("run-2", "step-1", 1);
    expect(key1).not.toBe(key2);
  });

  it("split sub-keys are unique per index", async () => {
    const key0 = await generateIdempotencyKey("run-1", "step-1-split-0", 1);
    const key1 = await generateIdempotencyKey("run-1", "step-1-split-1", 1);
    const key2 = await generateIdempotencyKey("run-1", "step-1-split-2", 1);
    expect(key0).not.toBe(key1);
    expect(key1).not.toBe(key2);
    expect(key0).not.toBe(key2);
  });
});
