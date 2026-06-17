import { eq, desc, and } from "drizzle-orm";
import {
  config,
  connections,
  workflows,
  workflowVersions,
  workflowRuns,
  workflowStepRuns,
  workflowRunEvents,
  wallets,
  bankAccounts,
  depositAccounts,
  auditLog,
} from "./schema";
import type { Database } from "./index";
import { generateId } from "@/lib/utils";

// ── Config ────────────────────────────────────────────────────────────

export async function getConfig(db: Database, key: string): Promise<string | null> {
  const [row] = await db.select().from(config).where(eq(config.key, key)).limit(1);
  return row?.value ?? null;
}

export async function setConfig(db: Database, key: string, value: string): Promise<void> {
  await db
    .insert(config)
    .values({ key, value })
    .onConflictDoUpdate({ target: config.key, set: { value } });
}

// ── Connections ───────────────────────────────────────────────────────

export async function listConnections(db: Database) {
  return db.select().from(connections).orderBy(desc(connections.createdAt));
}

export async function getConnection(db: Database, id: string) {
  const [row] = await db.select().from(connections).where(eq(connections.id, id)).limit(1);
  return row ?? null;
}

// ── Wallets ───────────────────────────────────────────────────────────

export async function listWallets(db: Database, connectionId?: string) {
  if (connectionId) {
    return db.select().from(wallets).where(eq(wallets.connectionId, connectionId));
  }
  return db.select().from(wallets);
}

export async function getWallet(db: Database, id: string) {
  const [row] = await db.select().from(wallets).where(eq(wallets.id, id)).limit(1);
  return row ?? null;
}

// ── Bank Accounts ─────────────────────────────────────────────────────

export async function listBankAccounts(db: Database, connectionId?: string) {
  if (connectionId) {
    return db.select().from(bankAccounts).where(eq(bankAccounts.connectionId, connectionId));
  }
  return db.select().from(bankAccounts);
}

export async function getBankAccount(db: Database, id: string) {
  const [row] = await db.select().from(bankAccounts).where(eq(bankAccounts.id, id)).limit(1);
  return row ?? null;
}

// ── Workflows ─────────────────────────────────────────────────────────

export async function listWorkflows(db: Database) {
  return db.select().from(workflows).orderBy(desc(workflows.updatedAt));
}

export async function getWorkflow(db: Database, id: string) {
  const [row] = await db.select().from(workflows).where(eq(workflows.id, id)).limit(1);
  return row ?? null;
}

export async function getWorkflowVersion(db: Database, versionId: string) {
  const [row] = await db
    .select()
    .from(workflowVersions)
    .where(eq(workflowVersions.id, versionId))
    .limit(1);
  return row ?? null;
}

export async function listWorkflowVersions(db: Database, workflowId: string) {
  return db
    .select()
    .from(workflowVersions)
    .where(eq(workflowVersions.workflowId, workflowId))
    .orderBy(desc(workflowVersions.versionNumber));
}

// ── Workflow Runs ─────────────────────────────────────────────────────

export async function listWorkflowRuns(db: Database, workflowId?: string) {
  if (workflowId) {
    return db
      .select()
      .from(workflowRuns)
      .where(eq(workflowRuns.workflowId, workflowId))
      .orderBy(desc(workflowRuns.startedAt));
  }
  return db.select().from(workflowRuns).orderBy(desc(workflowRuns.startedAt));
}

export async function getWorkflowRun(db: Database, id: string) {
  const [row] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, id)).limit(1);
  return row ?? null;
}

export async function listStepRuns(db: Database, runId: string) {
  return db.select().from(workflowStepRuns).where(eq(workflowStepRuns.runId, runId));
}

export async function listRunEvents(db: Database, runId: string) {
  return db
    .select()
    .from(workflowRunEvents)
    .where(eq(workflowRunEvents.runId, runId))
    .orderBy(desc(workflowRunEvents.createdAt));
}

// ── Audit Log ─────────────────────────────────────────────────────────

export async function writeAuditLog(
  db: Database,
  action: string,
  opts?: { resourceType?: string; resourceId?: string; detail?: string; ipAddress?: string },
): Promise<void> {
  await db.insert(auditLog).values({
    id: generateId(),
    action,
    resourceType: opts?.resourceType,
    resourceId: opts?.resourceId,
    detail: opts?.detail,
    ipAddress: opts?.ipAddress,
    createdAt: new Date().toISOString(),
  });
}
