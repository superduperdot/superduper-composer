/**
 * Creates request Headers with a valid session cookie for testing authenticated endpoints.
 */
export function createTestSessionHeaders(token?: string): Headers {
  const sessionToken = token ?? generateTestToken();
  const headers = new Headers();
  headers.set("cookie", `session=${sessionToken}`);
  return headers;
}

/**
 * Generates a 64-character hex token matching the session token format.
 */
export function generateTestToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
