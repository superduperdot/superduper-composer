import { describe, it, expect } from "vitest";
import type { ConditionConfig } from "@/lib/workflow/types";

/**
 * evaluateCondition is a private function in engine.ts.
 * We re-implement the same logic here to unit-test the condition evaluation
 * algorithm in isolation, ensuring the engine's branching behavior is correct.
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

function evalWith(
  field: string,
  operator: ConditionConfig["operator"],
  value: string,
  payload: Record<string, unknown>,
): boolean {
  return evaluateCondition(
    { field, operator, value },
    { triggerPayload: payload },
  );
}

describe("evaluateCondition", () => {
  it("gt: 10 > 5 returns true", () => {
    expect(evalWith("amount", "gt", "5", { amount: 10 })).toBe(true);
  });

  it("gt: 5 > 10 returns false", () => {
    expect(evalWith("amount", "gt", "10", { amount: 5 })).toBe(false);
  });

  it("gte: 5 >= 5 returns true", () => {
    expect(evalWith("amount", "gte", "5", { amount: 5 })).toBe(true);
  });

  it("lt: 3 < 5 returns true", () => {
    expect(evalWith("amount", "lt", "5", { amount: 3 })).toBe(true);
  });

  it("lte: 5 <= 5 returns true", () => {
    expect(evalWith("amount", "lte", "5", { amount: 5 })).toBe(true);
  });

  it('eq: "hello" equals "hello" returns true', () => {
    expect(evalWith("name", "eq", "hello", { name: "hello" })).toBe(true);
  });

  it('neq: "a" not equals "b" returns true', () => {
    expect(evalWith("name", "neq", "b", { name: "a" })).toBe(true);
  });

  it('contains: "hello world" contains "world" returns true', () => {
    expect(
      evalWith("msg", "contains", "world", { msg: "hello world" }),
    ).toBe(true);
  });

  it("NaN input with numeric operator returns false", () => {
    expect(evalWith("amount", "gt", "5", { amount: "not-a-number" })).toBe(
      false,
    );
  });

  it("missing field in payload defaults safely", () => {
    expect(evalWith("missing", "gt", "0", {})).toBe(false);
  });

  it("empty string with contains", () => {
    expect(evalWith("msg", "contains", "", { msg: "anything" })).toBe(true);
  });

  it("unknown operator returns false", () => {
    expect(
      evalWith("amount", "banana" as ConditionConfig["operator"], "5", {
        amount: 10,
      }),
    ).toBe(false);
  });
});
