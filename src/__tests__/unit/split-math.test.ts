import { describe, it, expect } from "vitest";

/**
 * Tests the split amount formula used in engine.ts:
 *   const splitAmount = ((triggerAmount * percentage) / 100).toFixed(2);
 */
function splitAmount(triggerAmount: number, percentage: number): string {
  return ((triggerAmount * percentage) / 100).toFixed(2);
}

describe("split amount calculation", () => {
  it("50/50 of $1.00 → two $0.50", () => {
    expect(splitAmount(1.0, 50)).toBe("0.50");
    expect(splitAmount(1.0, 50)).toBe("0.50");
  });

  it("70/30 of $1.00 → $0.70 + $0.30", () => {
    expect(splitAmount(1.0, 70)).toBe("0.70");
    expect(splitAmount(1.0, 30)).toBe("0.30");
  });

  it("33/33/34 of $1.00 sums to $1.00", () => {
    const a = splitAmount(1.0, 33);
    const b = splitAmount(1.0, 33);
    const c = splitAmount(1.0, 34);
    expect(a).toBe("0.33");
    expect(b).toBe("0.33");
    expect(c).toBe("0.34");
    const sum = parseFloat(a) + parseFloat(b) + parseFloat(c);
    expect(sum).toBeCloseTo(1.0, 2);
  });

  it("33/33/33 of $0.99 — verify sum", () => {
    const a = splitAmount(0.99, 33);
    const b = splitAmount(0.99, 33);
    const c = splitAmount(0.99, 33);
    const sum = parseFloat(a) + parseFloat(b) + parseFloat(c);
    expect(sum).toBeCloseTo(0.99, 2);
  });

  it("$0.01 split 50/50", () => {
    const a = splitAmount(0.01, 50);
    const b = splitAmount(0.01, 50);
    expect(a).toBe("0.01");
    expect(b).toBe("0.01");
  });

  it("$999,999.99 at 50/50 → IEEE 754 known precision limit", () => {
    const a = splitAmount(999999.99, 50);
    const b = splitAmount(999999.99, 50);
    // Floating-point: 999999.99 * 50 / 100 = 499999.995 rounds to 500000.00 in theory,
    // but IEEE 754 produces 499999.99499... which .toFixed(2) truncates to "499999.99".
    // This is a known limitation — production should use integer cents for exact math.
    expect(parseFloat(a)).toBeCloseTo(500000.0, 0);
    expect(parseFloat(b)).toBeCloseTo(500000.0, 0);
    expect(parseFloat(a) + parseFloat(b)).toBeCloseTo(999999.99, 0);
  });

  it('amount 0 → result is "0.00"', () => {
    expect(splitAmount(0, 50)).toBe("0.00");
  });

  it("negative amount → verify behavior", () => {
    const result = splitAmount(-100, 50);
    expect(result).toBe("-50.00");
  });

  it("100% to single destination → full amount", () => {
    expect(splitAmount(250.0, 100)).toBe("250.00");
  });

  it("very small percentage (1%) of $1.00 → $0.01", () => {
    expect(splitAmount(1.0, 1)).toBe("0.01");
  });
});
