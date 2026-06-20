/**
 * Data access layer for dashboard pages.
 * Reads directly from D1 via Drizzle (server-side only).
 */

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { desc, eq } from "drizzle-orm";
import { CHAINS } from "@/lib/chains";
import { getValueTypesForTransferType } from "@/lib/brale/coverage";
import {
  workflows,
  workflowRuns,
  wallets,
  bankAccounts,
  depositAccounts,
  connections,
} from "@/lib/db/schema";

// ── Types (keep for UI compatibility) ─────────────────────────────────

export interface MockWorkflow {
  id: string;
  name: string;
  status: "active" | "draft" | "paused";
  triggerType: string;
  triggerSummary: string;
  lastRunAt: string | null;
  runCount: number;
  steps: MockStep[];
  createdAt: string;
}

export interface MockStep {
  id: string;
  type: "WHEN" | "IF" | "WAIT" | "SWAP" | "SEND" | "SPLIT" | "APPROVE" | "NOTIFY" | "LOG";
  label: string;
  description: string;
  config: Record<string, unknown>;
}

export interface MockRun {
  id: string;
  workflowId: string;
  workflowName: string;
  status: "running" | "completed" | "failed" | "pending";
  triggerType: string;
  startedAt: string;
  completedAt: string | null;
  duration: string | null;
  error: string | null;
  steps: MockStepRun[];
}

export interface MockStepRun {
  stepId: string;
  type: string;
  label: string;
  status: "completed" | "running" | "failed" | "skipped" | "pending";
  duration: string | null;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
}

export interface BalanceTuple {
  valueType: string;
  transferType: string;
  balance: string;
}

export interface MockWallet {
  id: string;
  name: string;
  addressType: "internal" | "external";
  chain: string;
  chainLabel: string;
  ecosystem: string;
  address: string | null;
  braleAddressId: string;
  transferTypes: string[];
  valueTypes: string[];
  balances: BalanceTuple[];
  connectionName: string;
  connectionEnv: string;
  lastSynced: string;
}

export interface MockBankAccount {
  id: string;
  name: string;
  last4: string;
  transferType: string;
  connectionName: string;
  lastSynced: string;
}

export interface MockDepositAccount {
  id: string;
  name: string;
  accountNumber: string;
  routingNumber: string;
  valueType: string;
  status: "active" | "pending" | "disabled";
  linkedWorkflow: string | null;
}

export interface MockConnection {
  id: string;
  name: string;
  environment: "testnet" | "mainnet";
  status: "connected" | "error" | "syncing";
  lastSynced: string;
}

export interface MockTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  triggerType: string;
  steps: MockStep[];
}

// ── Templates (static) ───────────────────────────────────────────────

export const mockTemplates: MockTemplate[] = [
  {
    id: "tpl_auto_payout",
    name: "Auto Payout",
    description: "When funds arrive, automatically pay out via RTP or ACH.",
    category: "Payout",
    triggerType: "Wallet Received Funds",
    steps: [
      { id: "s1", type: "WHEN", label: "Funds received", description: "When wallet receives funds", config: { triggerType: "wallet_received" } },
      { id: "s2", type: "IF", label: "Asset check", description: "If asset matches target", config: { field: "valueType", operator: "eq", value: "USDC" } },
      { id: "s3", type: "SEND", label: "Send payout", description: "Send via RTP (fallback ACH)", config: { destinationType: "bank" } },
      { id: "s4", type: "NOTIFY", label: "Notify", description: "Send webhook notification", config: { notifyType: "webhook" } },
    ],
  },
  {
    id: "tpl_auto_swap",
    name: "Auto Swap",
    description: "Automatically swap incoming assets to a target stablecoin.",
    category: "Swap",
    triggerType: "Wallet Received Funds",
    steps: [
      { id: "s1", type: "WHEN", label: "Funds received", description: "When wallet receives funds", config: { triggerType: "wallet_received" } },
      { id: "s2", type: "SWAP", label: "Swap", description: "Swap to target value type", config: {} },
      { id: "s3", type: "NOTIFY", label: "Notify", description: "Send notification", config: { notifyType: "webhook" } },
    ],
  },
  {
    id: "tpl_swap_and_payout",
    name: "Swap and Payout",
    description: "Swap to target asset, then pay out to a bank account.",
    category: "Payout",
    triggerType: "Wallet Received Funds",
    steps: [
      { id: "s1", type: "WHEN", label: "Funds received", description: "When wallet receives funds", config: { triggerType: "wallet_received" } },
      { id: "s2", type: "IF", label: "Check asset", description: "If not target asset", config: { field: "valueType", operator: "neq", value: "USDC" } },
      { id: "s3", type: "SWAP", label: "Swap", description: "Swap to target value type", config: {} },
      { id: "s4", type: "SEND", label: "Payout", description: "Send via RTP to bank", config: { destinationType: "bank" } },
      { id: "s5", type: "NOTIFY", label: "Notify", description: "Send notification", config: { notifyType: "webhook" } },
    ],
  },
  {
    id: "tpl_split_settlement",
    name: "Split Settlement",
    description: "Split incoming funds across multiple destinations by percentage.",
    category: "Settlement",
    triggerType: "Wallet Received Funds",
    steps: [
      { id: "s1", type: "WHEN", label: "Funds received", description: "When wallet receives funds", config: { triggerType: "wallet_received" } },
      { id: "s2", type: "SPLIT", label: "Split", description: "Split across destinations by percentage", config: { splits: [{ percentage: 70, label: "Primary" }, { percentage: 30, label: "Secondary" }] } },
      { id: "s3", type: "NOTIFY", label: "Notify", description: "Send settlement summary", config: { notifyType: "webhook" } },
    ],
  },
  {
    id: "tpl_treasury_sweep",
    name: "Treasury Sweep",
    description: "Daily sweep of excess funds to treasury wallet.",
    category: "Treasury",
    triggerType: "Scheduled",
    steps: [
      { id: "s1", type: "WHEN", label: "Daily at 5pm", description: "Every day at 5:00 PM", config: { triggerType: "schedule", cron: "0 17 * * *" } },
      { id: "s2", type: "IF", label: "Balance check", description: "If balance above threshold", config: { field: "walletBalance", operator: "gt", value: "1000" } },
      { id: "s3", type: "SEND", label: "Sweep", description: "Send excess to treasury wallet", config: { destinationType: "wallet" } },
    ],
  },
  {
    id: "tpl_approval_payout",
    name: "Approval Payout",
    description: "Require human approval for transfers above a threshold.",
    category: "Compliance",
    triggerType: "Wallet Received Funds",
    steps: [
      { id: "s1", type: "WHEN", label: "Funds received", description: "When wallet receives funds", config: { triggerType: "wallet_received" } },
      { id: "s2", type: "IF", label: "Amount check", description: "If amount exceeds threshold", config: { field: "amount", operator: "gt", value: "500" } },
      { id: "s3", type: "APPROVE", label: "Require approval", description: "Wait for manual approval", config: { message: "Transfer exceeds $500 — approve to proceed.", timeout: "24", timeoutUnit: "hours" } },
      { id: "s4", type: "SEND", label: "Send", description: "Process the approved transfer", config: { destinationType: "wallet" } },
    ],
  },
];

// ── Real data access (reads from D1) ──────────────────────────────────

async function getEnvDb() {
  const { env } = await getCloudflareContext({ async: true });
  return getDb(env.DB);
}

export async function getWorkflows(): Promise<MockWorkflow[]> {
  try {
    const db = await getEnvDb();
    const rows = await db.select().from(workflows).orderBy(desc(workflows.updatedAt));
    return rows.map((w) => ({
      id: w.id,
      name: w.name,
      status: (w.status as "active" | "draft" | "paused") || "draft",
      triggerType: "",
      triggerSummary: w.description || "No trigger configured",
      lastRunAt: null,
      runCount: 0,
      steps: [],
      createdAt: w.createdAt,
    }));
  } catch {
    return [];
  }
}

export async function getWorkflow(id: string): Promise<MockWorkflow | null> {
  try {
    const db = await getEnvDb();
    const [row] = await db.select().from(workflows).where(eq(workflows.id, id)).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      status: (row.status as "active" | "draft" | "paused") || "draft",
      triggerType: "",
      triggerSummary: row.description || "",
      lastRunAt: null,
      runCount: 0,
      steps: [],
      createdAt: row.createdAt,
    };
  } catch {
    return null;
  }
}

export async function getRuns(): Promise<MockRun[]> {
  try {
    const db = await getEnvDb();
    const rows = await db.select().from(workflowRuns).orderBy(desc(workflowRuns.startedAt)).limit(50);
    return rows.map((r) => ({
      id: r.id,
      workflowId: r.workflowId,
      workflowName: r.workflowId,
      status: mapRunStatus(r.status),
      triggerType: r.triggerType,
      startedAt: r.startedAt || r.id,
      completedAt: r.completedAt,
      duration: r.completedAt && r.startedAt
        ? `${Math.round((new Date(r.completedAt).getTime() - new Date(r.startedAt).getTime()) / 1000)}s`
        : null,
      error: r.errorMessage,
      steps: [],
    }));
  } catch {
    return [];
  }
}

export async function getRunsForWorkflow(workflowId: string): Promise<MockRun[]> {
  try {
    const db = await getEnvDb();
    const rows = await db
      .select()
      .from(workflowRuns)
      .where(eq(workflowRuns.workflowId, workflowId))
      .orderBy(desc(workflowRuns.startedAt));
    return rows.map((r) => ({
      id: r.id,
      workflowId: r.workflowId,
      workflowName: workflowId,
      status: mapRunStatus(r.status),
      triggerType: r.triggerType,
      startedAt: r.startedAt || r.id,
      completedAt: r.completedAt,
      duration: null,
      error: r.errorMessage,
      steps: [],
    }));
  } catch {
    return [];
  }
}

export async function getRun(id: string): Promise<MockRun | null> {
  try {
    const db = await getEnvDb();
    const [row] = await db.select().from(workflowRuns).where(eq(workflowRuns.id, id)).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      workflowId: row.workflowId,
      workflowName: row.workflowId,
      status: mapRunStatus(row.status),
      triggerType: row.triggerType,
      startedAt: row.startedAt || row.id,
      completedAt: row.completedAt,
      duration: null,
      error: row.errorMessage,
      steps: [],
    };
  } catch {
    return null;
  }
}

export async function getWallets(): Promise<MockWallet[]> {
  try {
    const db = await getEnvDb();
    const rows = await db.select().from(wallets);
    const conns = await db.select().from(connections);
    const connMap = Object.fromEntries(conns.map((c) => [c.id, { name: c.name, env: c.environment }]));

    return rows.map((w) => {
      const conn = connMap[w.connectionId] ?? { name: "Unknown", env: "mainnet" };
      const chainMeta = CHAINS[w.chain];
      const apiValueTypes: string[] = w.valueTypesJson ? JSON.parse(w.valueTypesJson) : [];
      const derivedValueTypes = apiValueTypes.length > 0
        ? apiValueTypes
        : getValueTypesForTransferType(w.chain).map((vt) => vt.id);
      const transferTypes: string[] = w.transferTypesJson ? JSON.parse(w.transferTypesJson) : [w.chain];

      return {
        id: w.id,
        name: w.name,
        addressType: (w.addressType ?? "internal") as "internal" | "external",
        chain: w.chain,
        chainLabel: chainMeta?.name ?? w.chain,
        ecosystem: chainMeta?.ecosystem ?? "other",
        address: w.address ?? null,
        braleAddressId: w.braleAddressId,
        transferTypes,
        valueTypes: derivedValueTypes,
        balances: w.balanceCached ? JSON.parse(w.balanceCached) as BalanceTuple[] : [],
        connectionName: conn.name,
        connectionEnv: conn.env,
        lastSynced: w.lastSyncedAt ?? w.createdAt,
      };
    });
  } catch {
    return [];
  }
}

export async function getBankAccounts(): Promise<MockBankAccount[]> {
  try {
    const db = await getEnvDb();
    const rows = await db.select().from(bankAccounts);
    const conns = await db.select().from(connections);
    const connMap = Object.fromEntries(conns.map((c) => [c.id, c.name]));

    return rows.map((b) => ({
      id: b.id,
      name: b.name,
      last4: b.last4 ?? "****",
      transferType: b.transferType,
      connectionName: connMap[b.connectionId] ?? "Unknown",
      lastSynced: b.lastSyncedAt ?? b.createdAt,
    }));
  } catch {
    return [];
  }
}

export async function getDepositAccounts(): Promise<MockDepositAccount[]> {
  try {
    const db = await getEnvDb();
    const rows = await db.select().from(depositAccounts);
    return rows.map((d) => ({
      id: d.id,
      name: d.name,
      accountNumber: d.accountNumber ?? "",
      routingNumber: d.routingNumber ?? "",
      valueType: d.valueType ?? "",
      status: (d.status as "active" | "pending" | "disabled") ?? "active",
      linkedWorkflow: d.linkedWorkflowId,
    }));
  } catch {
    return [];
  }
}

export async function getConnections(): Promise<MockConnection[]> {
  try {
    const db = await getEnvDb();
    const rows = await db.select().from(connections).orderBy(desc(connections.createdAt));
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      environment: (c.environment as "testnet" | "mainnet") ?? "mainnet",
      status: "connected" as const,
      lastSynced: c.lastSyncedAt ?? c.createdAt,
    }));
  } catch {
    return [];
  }
}

export async function getTemplates(): Promise<MockTemplate[]> {
  return mockTemplates;
}

export async function getDashboardStats() {
  try {
    const db = await getEnvDb();
    const wfRows = await db.select().from(workflows);
    const runRows = await db.select().from(workflowRuns);
    const connRows = await db.select().from(connections);

    const active = wfRows.filter((w) => w.status === "active").length;
    const succeeded = runRows.filter((r) => r.status === "succeeded").length;
    const total = runRows.length;

    return {
      activeWorkflows: active,
      totalRuns30d: total,
      successRate: total > 0 ? Math.round((succeeded / total) * 100) : 0,
      connections: connRows.length,
    };
  } catch {
    return { activeWorkflows: 0, totalRuns30d: 0, successRate: 0, connections: 0 };
  }
}

function mapRunStatus(status: string): "running" | "completed" | "failed" | "pending" {
  if (status === "succeeded") return "completed";
  if (status === "failed") return "failed";
  if (status === "running" || status === "triggered") return "running";
  return "pending";
}

// Keep for backward compat with any client components using static data
export const mockWorkflows: MockWorkflow[] = [];
export const mockRuns: MockRun[] = [];
