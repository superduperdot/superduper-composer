import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  makeSessionCookie,
  makeClearSessionCookie,
  createSession,
  validateSession,
} from "@/lib/auth/sessions";
import { checkRateLimit, recordAttempt } from "@/lib/auth/rate-limit";
import { hashPassphrase, verifyPassphrase } from "@/lib/auth/crypto";
import { createTestDb } from "@/__tests__/helpers/db";

describe("session cookie helpers", () => {
  it("session token from createSession is 64 hex chars", async () => {
    const db = createTestDb();
    const token = await createSession(db);

    expect(token).toMatch(/^[a-f0-9]{64}$/);
  });

  it("makeSessionCookie includes HttpOnly, Secure, SameSite=Strict", () => {
    const token = "a".repeat(64);
    const cookie = makeSessionCookie(token);

    expect(cookie).toContain(`session=${"a".repeat(64)}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=86400");
  });

  it("makeClearSessionCookie sets Max-Age=0", () => {
    const cookie = makeClearSessionCookie();

    expect(cookie).toContain("session=");
    expect(cookie).toContain("Max-Age=0");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
  });
});

describe("session validation", () => {
  it("returns false for null token", async () => {
    const db = createTestDb();
    const result = await validateSession(db, null);
    expect(result).toBe(false);
  });

  it("returns false when session not found in DB", async () => {
    const db = createTestDb();
    const result = await validateSession(db, "nonexistent_token");
    expect(result).toBe(false);
  });
});

describe("rate limit functions", () => {
  it("checkRateLimit has correct signature (db, ipAddress) → boolean", () => {
    expect(typeof checkRateLimit).toBe("function");
    expect(checkRateLimit.length).toBe(2);
  });

  it("recordAttempt has correct signature (db, ipAddress, success) → void", () => {
    expect(typeof recordAttempt).toBe("function");
    expect(recordAttempt.length).toBe(3);
  });
});

describe("passphrase verification", () => {
  it("wrong passphrase returns false", async () => {
    const hash = await hashPassphrase("correct-passphrase");
    const result = await verifyPassphrase("wrong-passphrase", hash);
    expect(result).toBe(false);
  });

  it("correct passphrase returns true", async () => {
    const passphrase = "my-secret-admin-pass";
    const hash = await hashPassphrase(passphrase);
    const result = await verifyPassphrase(passphrase, hash);
    expect(result).toBe(true);
  });

  it("same passphrase produces different hashes (random salt)", async () => {
    const passphrase = "determinism-test";
    const hash1 = await hashPassphrase(passphrase);
    const hash2 = await hashPassphrase(passphrase);

    expect(hash1).not.toBe(hash2);

    // But both verify correctly
    expect(await verifyPassphrase(passphrase, hash1)).toBe(true);
    expect(await verifyPassphrase(passphrase, hash2)).toBe(true);
  });
});
