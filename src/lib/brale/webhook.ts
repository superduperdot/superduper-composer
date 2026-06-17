/**
 * Brale webhook signature verification.
 * Uses HMAC-SHA256 with the shared secret (Base64URL-decoded).
 */

export async function verifyWebhookSignature(
  body: string,
  signature: string,
  sharedSecret: string,
): Promise<boolean> {
  const encoder = new TextEncoder();

  const secretBytes = base64UrlDecode(sharedSecret);
  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const expected = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  const expectedHex = Array.from(new Uint8Array(expected), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

  return timingSafeEqual(signature, expectedHex);
}

function base64UrlDecode(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}
