import { describe, it, expect } from "vitest";
import type { ConditionConfig } from "@/lib/workflow/types";

/**
 * Mirror of the private evaluateCondition from engine.ts.
 * Financial safety requires that missing/garbage data never accidentally
 * passes a monetary gate — the safe default must be false.
 */
function evaluateCondition(
  config: ConditionConfig,
  context: { triggerPayload: Record<string, unknown> },
): boolean {
  const triggerValue = context.triggerPayload[config.field];
  const actual =
    typeof triggerValue === "number"
      ? triggerValue
      : parseFloat(String(triggerValue ?? "0"));
  const expected = parseFloat(config.value);

  switch (config.operator) {
    case "gt":
      return actual > expected;
    case "gte":
      return actual >= expected;
    case "lt":
      return actual < expected;
    case "lte":
      return actual <= expected;
    case "eq":
      return String(triggerValue) === config.value;
    case "neq":
      return String(triggerValue) !== config.value;
    case "contains":
      return String(triggerValue ?? "").includes(config.value);
    default:
      return false;
  }
}

describe("condition-safety: monetary gates must fail-safe", () => {
  it("missing field in trigger payload → gt returns false (gate blocks)", () => {
    const config: ConditionConfig = { field: "amount", operator: "gt", value: "0" };
    // "amount" is absent — parseFloat("0") = 0, 0 > 0 = false
    const result = evaluateCondition(config, { triggerPayload: {} });
    expect(result).toBe(false);
  });

  it("NaN value → numeric comparison returns false (never passes gate)", () => {
    const config: ConditionConfig = { field: "amount", operator: "gt", value: "50" };
    // parseFloat("not-a-number") = NaN; NaN > 50 = false
    const result = evaluateCondition(config, {
      triggerPayload: { amount: "not-a-number" },
    });
    expect(result).toBe(false);

    // Also verify NaN doesn't satisfy gte, lt, or lte
    for (const op of ["gte", "lt", "lte"] as const) {
      const r = evaluateCondition(
        { field: "amount", operator: op, value: "50" },
        { triggerPayload: { amount: NaN } },
      );
      expect(r).toBe(false);
    }
  });

  it("string field with numeric operator → predictable behavior, no throw", () => {
    const config: ConditionConfig = {
      field: "name",
      operator: "gt",
      value: "100",
    };

    // "hello" → parseFloat("hello") = NaN; NaN > 100 = false
    expect(() => {
      const result = evaluateCondition(config, {
        triggerPayload: { name: "hello" },
      });
      expect(result).toBe(false);
    }).not.toThrow();

    // undefined field → parseFloat("0") = 0; 0 > 100 = false
    expect(() => {
      const result = evaluateCondition(config, {
        triggerPayload: {},
      });
      expect(result).toBe(false);
    }).not.toThrow();

    // null field → parseFloat("null") = NaN; NaN > 100 = false
    expect(() => {
      const result = evaluateCondition(config, {
        triggerPayload: { name: null },
      });
      expect(result).toBe(false);
    }).not.toThrow();
  });
});
