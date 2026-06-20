import { eq, lt } from "drizzle-orm";
import { sessions } from "@/lib/db/schema";
import type { Database } from "@/lib/db";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const SESSION_MAX_AGE = 86400; // 24 hours in seconds

export function makeSessionCookie(token: string): string {
  return `session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE}`;
}

export function makeClearSessionCookie(): string {
  return `session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

export async function createSession(db: Database): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await db.insert(sessions).values({
    token,
    createdAt: now,
    expiresAt,
    lastUsed: now,
  });

  return token;
}

export async function validateSession(db: Database, token: string | null): Promise<boolean> {
  if (!token) return false;

  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.token, token))
    .limit(1);

  if (!session) return false;

  if (new Date(session.expiresAt) < new Date()) {
    await db.delete(sessions).where(eq(sessions.token, token));
    return false;
  }

  await db
    .update(sessions)
    .set({ lastUsed: new Date().toISOString() })
    .where(eq(sessions.token, token));

  if (Math.random() < 0.01) deleteExpiredSessions(db).catch(() => {});

  return true;
}

export async function deleteSession(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.token, token));
}

export async function deleteExpiredSessions(db: Database): Promise<void> {
  const now = new Date().toISOString();
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
}
