import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  extractBearerToken,
  extractCookieToken,
  requireAuth,
  getClientIp,
} from "@/lib/auth/middleware";
import { validateSession } from "@/lib/auth/sessions";
import { generateTestToken } from "@/__tests__/helpers/auth";

vi.mock("@/lib/db", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("@/lib/auth/sessions", () => ({
  validateSession: vi.fn(),
}));

describe("extractBearerToken", () => {
  it("extracts token from valid Authorization header", () => {
    const request = new Request("http://localhost", {
      headers: { Authorization: "Bearer abc123token" },
    });
    expect(extractBearerToken(request)).toBe("abc123token");
  });

  it("returns null when no Authorization header", () => {
    const request = new Request("http://localhost");
    expect(extractBearerToken(request)).toBeNull();
  });

  it("returns null when Authorization header is not Bearer", () => {
    const request = new Request("http://localhost", {
      headers: { Authorization: "Basic abc123" },
    });
    expect(extractBearerToken(request)).toBeNull();
  });

  it("returns null for 'bearer' lowercase (case-sensitive)", () => {
    const request = new Request("http://localhost", {
      headers: { Authorization: "bearer token123" },
    });
    expect(extractBearerToken(request)).toBeNull();
  });
});

describe("extractCookieToken", () => {
  it("extracts 64-char hex token from session cookie", () => {
    const token = generateTestToken();
    const request = new Request("http://localhost", {
      headers: { Cookie: `session=${token}` },
    });
    expect(extractCookieToken(request)).toBe(token);
  });

  it("returns null when no Cookie header", () => {
    const request = new Request("http://localhost");
    expect(extractCookieToken(request)).toBeNull();
  });

  it("returns null when session cookie has non-hex chars", () => {
    const request = new Request("http://localhost", {
      headers: { Cookie: "session=not-a-valid-hex-token-at-all" },
    });
    expect(extractCookieToken(request)).toBeNull();
  });

  it("requires exactly 64 hex characters", () => {
    const short = "abcdef1234567890".repeat(3); // 48 chars
    const request = new Request("http://localhost", {
      headers: { Cookie: `session=${short}` },
    });
    expect(extractCookieToken(request)).toBeNull();
  });

  it("extracts token when multiple cookies exist", () => {
    const token = generateTestToken();
    const request = new Request("http://localhost", {
      headers: { Cookie: `other=value; session=${token}; another=stuff` },
    });
    expect(extractCookieToken(request)).toBe(token);
  });
});

describe("requireAuth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when no token provided", async () => {
    vi.mocked(validateSession).mockResolvedValue(false);

    const request = new Request("http://localhost/api/test");
    const result = await requireAuth(request, {} as CloudflareEnv["DB"]);

    expect(result).not.toBeNull();
    expect(result!.status).toBe(401);
    const body = await result!.json();
    expect(body.error).toBe("Unauthorized");
  });

  it("returns 401 when invalid token provided", async () => {
    vi.mocked(validateSession).mockResolvedValue(false);

    const token = generateTestToken();
    const request = new Request("http://localhost/api/test", {
      headers: { Cookie: `session=${token}` },
    });
    const result = await requireAuth(request, {} as CloudflareEnv["DB"]);

    expect(result).not.toBeNull();
    expect(result!.status).toBe(401);
  });

  it("returns null when valid session exists", async () => {
    vi.mocked(validateSession).mockResolvedValue(true);

    const token = generateTestToken();
    const request = new Request("http://localhost/api/test", {
      headers: { Cookie: `session=${token}` },
    });
    const result = await requireAuth(request, {} as CloudflareEnv["DB"]);

    expect(result).toBeNull();
  });

  it("calls validateSession with extracted token", async () => {
    vi.mocked(validateSession).mockResolvedValue(true);

    const token = generateTestToken();
    const request = new Request("http://localhost/api/test", {
      headers: { Authorization: `Bearer ${token}` },
    });
    await requireAuth(request, {} as CloudflareEnv["DB"]);

    expect(validateSession).toHaveBeenCalledWith(expect.anything(), token);
  });
});

describe("getClientIp", () => {
  it("prefers CF-Connecting-IP header", () => {
    const request = new Request("http://localhost", {
      headers: {
        "CF-Connecting-IP": "203.0.113.1",
        "X-Forwarded-For": "10.0.0.1",
      },
    });
    expect(getClientIp(request)).toBe("203.0.113.1");
  });

  it("falls back to X-Forwarded-For first entry", () => {
    const request = new Request("http://localhost", {
      headers: { "X-Forwarded-For": "198.51.100.5, 10.0.0.1" },
    });
    expect(getClientIp(request)).toBe("198.51.100.5");
  });

  it("returns 'unknown' when no IP headers", () => {
    const request = new Request("http://localhost");
    expect(getClientIp(request)).toBe("unknown");
  });
});
