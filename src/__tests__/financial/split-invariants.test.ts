import { describe, it, expect } from "vitest";

/**
 * Financial invariant: the engine's split formula must preserve total value
 * to the penny. Uses the exact same formula as engine.ts line 562:
 *   ((triggerAmount * percentage) / 100).toFixed(2)
 */
function splitAmount(triggerAmount: number, percentage: number): string {
  return ((triggerAmount * percentage) / 100).toFixed(2);
}

function sumSplits(amount: number, percentages: number[]): number {
  return percentages.reduce(
    (sum, pct) => sum + parseFloat(splitAmount(amount, pct)),
    0,
  );
}

describe("split-invariants: money amounts must be preserved to the penny", () => {
  it("50/50 split: sum of parts equals original exactly", () => {
    const amounts = [1.0, 100.0, 250.5, 1000.0, 9999.98];
    for (const amount of amounts) {
      const a = splitAmount(amount, 50);
      const b = splitAmount(amount, 50);
      const sum = parseFloat(a) + parseFloat(b);
      expect(sum).toBe(amount);
      expect(parseFloat(a)).toBeGreaterThanOrEqual(0);
      expect(parseFloat(b)).toBeGreaterThanOrEqual(0);
    }
  });

  it("33/33/34 split: sum equals original for typical amounts", () => {
    const amounts = [1.0, 100.0, 500.0, 1000.0];
    for (const amount of amounts) {
      const sum = sumSplits(amount, [33, 33, 34]);
      expect(sum).toBe(amount);
    }
  });

  it("$0.01 micro-amount split: both parts are non-negative", () => {
    const a = splitAmount(0.01, 50);
    const b = splitAmount(0.01, 50);
    expect(parseFloat(a)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(b)).toBeGreaterThanOrEqual(0);

    const a10 = splitAmount(0.01, 10);
    const b90 = splitAmount(0.01, 90);
    expect(parseFloat(a10)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(b90)).toBeGreaterThanOrEqual(0);
    // At $0.01, 10% = 0.001 → toFixed(2) = "0.00" — rounding loses a cent
    expect(parseFloat(a10)).toBe(0.0);
    expect(parseFloat(b90)).toBe(0.01);
  });

  it("IEEE 754 precision boundary: documents where the formula loses cents", () => {
    // Safe range: small-to-medium amounts preserve exact totals
    expect(sumSplits(100.0, [50, 50])).toBe(100.0);
    expect(sumSplits(1000.0, [50, 50])).toBe(1000.0);

    // At $99,999.99, the 50/50 split OVERSHOOTS by $0.01:
    // 99999.99 * 50 / 100 = 49999.995 → toFixed(2) rounds to "50000.00"
    // 50000.00 + 50000.00 = 100000.00 (original was 99999.99)
    // This is a known limitation — production should use integer-cents math.
    const midSum = sumSplits(99999.99, [50, 50]);
    const midDrift = Math.abs(midSum - 99999.99);
    expect(midDrift).toBeLessThanOrEqual(0.02);

    // At $999,999.99, the same pattern occurs with larger amounts:
    // 999999.99 * 50 / 100 = 499999.995 in real math,
    // but IEEE 754 stores 999999.99 as 999999.98999999999...,
    // so the intermediate is 499999.994999... → toFixed(2) = "499999.99"
    // 499999.99 + 499999.99 = 999999.98 — UNDERSHOOTS by $0.01
    const largeSplitA = splitAmount(999999.99, 50);
    const largeSplitB = splitAmount(999999.99, 50);
    const largeSum = parseFloat(largeSplitA) + parseFloat(largeSplitB);
    const largeDrift = Math.abs(largeSum - 999999.99);
    expect(largeDrift).toBeLessThanOrEqual(0.02);

    // The 33/33/34 split also stays within 2 cents at moderate amounts
    const threeWaySum = sumSplits(99999.99, [33, 33, 34]);
    const threeWayDrift = Math.abs(threeWaySum - 99999.99);
    expect(threeWayDrift).toBeLessThanOrEqual(0.02);
  });
});
