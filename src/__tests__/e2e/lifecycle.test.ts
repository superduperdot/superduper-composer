/**
 * E2E Smoke Tests — Workflow Lifecycle
 *
 * These tests require a running dev server (pnpm dev) on localhost:3001
 * and valid Brale testnet credentials configured via /setup.
 *
 * Run with: COMPOSER_E2E=1 pnpm test -- src/__tests__/e2e/
 */
import { describe, it, expect, beforeAll } from "vitest";

const BASE_URL = process.env.COMPOSER_URL || "http://localhost:3001";
const RUN_E2E = process.env.COMPOSER_E2E === "1";

function e2e(name: string, fn: () => Promise<void>) {
  if (RUN_E2E) {
    it(name, fn, 60_000);
  } else {
    it.skip(name, fn);
  }
}

async function api(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

describe("workflow lifecycle (E2E)", () => {
  let workflowId: string;
  let sessionCookie: string;

  beforeAll(async () => {
    if (!RUN_E2E) return;
    const { headers } = await api("/api/config/status");
    sessionCookie = headers.get("set-cookie") || "";
  });

  e2e("create a workflow", async () => {
    const { status, body } = await api("/api/workflows", {
      method: "POST",
      body: JSON.stringify({ name: "E2E Test Workflow" }),
      headers: sessionCookie ? { Cookie: sessionCookie } : {},
    });
    expect(status).toBe(201);
    expect(body.id).toBeTruthy();
    expect(body.name).toBe("E2E Test Workflow");
    expect(body.status).toBe("draft");
    workflowId = body.id;
  });

  e2e("read the created workflow", async () => {
    const { status, body } = await api(`/api/workflows/${workflowId}`, {
      headers: sessionCookie ? { Cookie: sessionCookie } : {},
    });
    expect(status).toBe(200);
    expect(body.id).toBe(workflowId);
    expect(body.name).toBe("E2E Test Workflow");
  });

  e2e("update workflow name and definition", async () => {
    const { status, body } = await api(`/api/workflows/${workflowId}`, {
      method: "PUT",
      body: JSON.stringify({
        name: "E2E Updated Workflow",
        definition: {
          trigger: { type: "manual.run" },
          steps: [
            { id: "log-1", type: "noop.log", label: "Test Log", config: { message: "E2E test" } },
          ],
          guardrails: {},
        },
      }),
      headers: sessionCookie ? { Cookie: sessionCookie } : {},
    });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
  });

  e2e("test-run the workflow", async () => {
    const { status, body } = await api(`/api/workflows/${workflowId}/test-run`, {
      method: "POST",
      body: JSON.stringify({ triggerPayload: { test: true } }),
      headers: sessionCookie ? { Cookie: sessionCookie } : {},
    });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.runId).toBeTruthy();
    expect(body.status).toBe("succeeded");
  });

  e2e("verify run appears in runs list", async () => {
    const { status, body } = await api(`/api/runs?workflowId=${workflowId}`, {
      headers: sessionCookie ? { Cookie: sessionCookie } : {},
    });
    expect(status).toBe(200);
    expect(body.runs?.length).toBeGreaterThanOrEqual(1);
    expect(body.runs[0].status).toBe("succeeded");
  });

  e2e("delete the workflow", async () => {
    const { status, body } = await api(`/api/workflows/${workflowId}`, {
      method: "DELETE",
      headers: sessionCookie ? { Cookie: sessionCookie } : {},
    });
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
  });

  e2e("deleted workflow returns 404", async () => {
    const { status } = await api(`/api/workflows/${workflowId}`, {
      headers: sessionCookie ? { Cookie: sessionCookie } : {},
    });
    expect(status).toBe(404);
  });

  e2e("unauthenticated request returns 401", async () => {
    const { status } = await api("/api/workflows");
    expect(status).toBe(401);
  });
});
