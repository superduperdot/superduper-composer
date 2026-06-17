import { and, eq, gt } from "drizzle-orm";
import { authAttempts } from "@/lib/db/schema";
import type { Database } from "@/lib/db";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export async function checkRateLimit(db: Database, ipAddress: string): Promise<boolean> {
  const windowStart = new Date(Date.now() - WINDOW_MS).toISOString();

  const attempts = await db
    .select()
    .from(authAttempts)
    .where(
      and(
        eq(authAttempts.ipAddress, ipAddress),
        gt(authAttempts.attemptedAt, windowStart),
        eq(authAttempts.success, 0),
      ),
    );

  return attempts.length < MAX_ATTEMPTS;
}

export async function recordAttempt(
  db: Database,
  ipAddress: string,
  success: boolean,
): Promise<void> {
  await db.insert(authAttempts).values({
    ipAddress,
    attemptedAt: new Date().toISOString(),
    success: success ? 1 : 0,
  });
}
