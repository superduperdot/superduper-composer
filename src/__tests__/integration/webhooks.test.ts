import { describe, it, expect } from "vitest";
import { verifyWebhookSignature } from "@/lib/brale/webhook";

async function computeHmac(body: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const base64 = secret.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const secretBytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));

  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return Array.from(new Uint8Array(sig), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

// Base64URL-encoded shared secret (16 random bytes)
const TEST_SECRET = "dGVzdF9zaGFyZWRfc2VjcmV0"; // "test_shared_secret" in base64

describe("webhook signature verification", () => {
  it("valid HMAC signature verifies correctly", async () => {
    const body = JSON.stringify({ event: "transfer.completed", id: "xfer_123" });
    const signature = await computeHmac(body, TEST_SECRET);

    const result = await verifyWebhookSignature(body, signature, TEST_SECRET);
    expect(result).toBe(true);
  });

  it("wrong signature fails verification", async () => {
    const body = JSON.stringify({ event: "transfer.completed", id: "xfer_123" });
    const wrongSignature = "a".repeat(64);

    const result = await verifyWebhookSignature(body, wrongSignature, TEST_SECRET);
    expect(result).toBe(false);
  });

  it("different body produces different signature", async () => {
    const body1 = JSON.stringify({ event: "transfer.completed", id: "xfer_1" });
    const body2 = JSON.stringify({ event: "transfer.completed", id: "xfer_2" });

    const sig1 = await computeHmac(body1, TEST_SECRET);
    const sig2 = await computeHmac(body2, TEST_SECRET);

    expect(sig1).not.toBe(sig2);

    // Verify each against its own body
    expect(await verifyWebhookSignature(body1, sig1, TEST_SECRET)).toBe(true);
    expect(await verifyWebhookSignature(body2, sig2, TEST_SECRET)).toBe(true);

    // Cross-verify fails
    expect(await verifyWebhookSignature(body1, sig2, TEST_SECRET)).toBe(false);
  });

  it("signature is case-sensitive hex string", async () => {
    const body = JSON.stringify({ test: true });
    const sig = await computeHmac(body, TEST_SECRET);

    // Lowercase hex should verify
    expect(await verifyWebhookSignature(body, sig.toLowerCase(), TEST_SECRET)).toBe(true);

    // Uppercase should fail (hex comparison is exact)
    if (sig !== sig.toUpperCase()) {
      expect(await verifyWebhookSignature(body, sig.toUpperCase(), TEST_SECRET)).toBe(false);
    }
  });

  it("timing-safe comparison prevents length mismatch bypass", async () => {
    const body = JSON.stringify({ event: "test" });
    const correctSig = await computeHmac(body, TEST_SECRET);

    // Truncated signature should fail
    const truncated = correctSig.slice(0, 32);
    expect(await verifyWebhookSignature(body, truncated, TEST_SECRET)).toBe(false);

    // Extended signature should fail
    const extended = correctSig + "00";
    expect(await verifyWebhookSignature(body, extended, TEST_SECRET)).toBe(false);
  });
});
