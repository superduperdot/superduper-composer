import { describe, it, expect } from "vitest";
import { encrypt, decrypt, hashPassphrase, verifyPassphrase } from "@/lib/auth/crypto";

const TEST_KEY = "test-encryption-key-32-chars-ok!";

describe("encrypt / decrypt", () => {
  it("roundtrip returns original text", async () => {
    const plaintext = "super secret api key";
    const ciphertext = await encrypt(plaintext, TEST_KEY);
    const result = await decrypt(ciphertext, TEST_KEY);
    expect(result).toBe(plaintext);
  });

  it("decrypt with wrong key throws", async () => {
    const ciphertext = await encrypt("secret", TEST_KEY);
    await expect(decrypt(ciphertext, "wrong-key-that-is-different!!!")).rejects.toThrow();
  });

  it("decrypt with corrupted ciphertext throws cleanly", async () => {
    const ciphertext = await encrypt("secret", TEST_KEY);
    const corrupted = ciphertext.slice(0, -4) + "ZZZZ";
    await expect(decrypt(corrupted, TEST_KEY)).rejects.toThrow();
  });
});

describe("hashPassphrase / verifyPassphrase", () => {
  it("correct passphrase verifies", async () => {
    const hash = await hashPassphrase("my-passphrase");
    const valid = await verifyPassphrase("my-passphrase", hash);
    expect(valid).toBe(true);
  });

  it("wrong passphrase fails verification", async () => {
    const hash = await hashPassphrase("correct-passphrase");
    const valid = await verifyPassphrase("wrong-passphrase", hash);
    expect(valid).toBe(false);
  });

  it("produces different hashes for same input (random salt)", async () => {
    const hash1 = await hashPassphrase("same-input");
    const hash2 = await hashPassphrase("same-input");
    expect(hash1).not.toBe(hash2);
  });
});
