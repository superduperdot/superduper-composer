"use server";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import {
  connections,
  wallets,
  bankAccounts,
  depositAccounts,
  workflows,
  workflowVersions,
  workflowRuns,
  workflowStepRuns,
  workflowRunEvents,
} from "@/lib/db/schema";
import {
  listConnections as dbListConnections,
  listWallets as dbListWallets,
  listBankAccounts as dbListBankAccounts,
  listWorkflows as dbListWorkflows,
  getWorkflow as dbGetWorkflow,
  getWorkflowVersion as dbGetWorkflowVersion,
  listWorkflowVersions as dbListWorkflowVersions,
  listWorkflowRuns as dbListWorkflowRuns,
  getWorkflowRun as dbGetWorkflowRun,
  listStepRuns as dbListStepRuns,
  listRunEvents as dbListRunEvents,
  writeAuditLog,
} from "@/lib/db/queries";
import { generateId } from "@/lib/utils";
import { validateWorkflowDefinition } from "@/lib/workflow/validate";
import type { WorkflowDefinition } from "@/lib/workflow/types";
import { eq, desc } from "drizzle-orm";

async function db() {
  const { env } = await getCloudflareContext();
  return getDb(env.DB);
}

export async function getConnections() {
  const d = await db();
  const rows = await dbListConnections(d);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    environment: r.environment,
    braleAccountId: r.braleAccountId,
    status: r.status,
    lastSyncedAt: r.lastSyncedAt,
    createdAt: r.createdAt,
  }));
}

export async function getWallets(connectionId?: string) {
  const d = await db();
  return dbListWallets(d, connectionId);
}

export async function getBankAccounts(connectionId?: string) {
  const d = await db();
  return dbListBankAccounts(d, connectionId);
}

export async function getDepositAccounts(connectionId?: string) {
  const d = await db();
  if (connectionId) {
    return d
      .select()
      .from(depositAccounts)
      .where(eq(depositAccounts.connectionId, connectionId));
  }
  return d.select().from(depositAccounts);
}

export async function createWorkflow(
  name: string,
  description: string,
  definition: WorkflowDefinition,
) {
  const d = await db();
  const now = new Date().toISOString();
  const workflowId = generateId();
  const versionId = generateId();

  const validationErrors = validateWorkflowDefinition(definition);

  await d.insert(workflows).values({
    id: workflowId,
    name,
    description,
    status: "draft",
    activeVersionId: versionId,
    createdAt: now,
    updatedAt: now,
  });

  await d.insert(workflowVersions).values({
    id: versionId,
    workflowId,
    versionNumber: 1,
    definitionJson: JSON.stringify(definition),
    validationErrorsJson: validationErrors.length
      ? JSON.stringify(validationErrors)
      : null,
    createdAt: now,
  });

  await writeAuditLog(d, "workflow.created", {
    resourceType: "workflow",
    resourceId: workflowId,
  });

  return { id: workflowId, versionId, validationErrors };
}

export async function updateWorkflow(
  id: string,
  updates: {
    name?: string;
    description?: string;
    definition?: WorkflowDefinition;
  },
) {
  const d = await db();
  const now = new Date().toISOString();

  const existing = await dbGetWorkflow(d, id);
  if (!existing) throw new Error("Workflow not found");

  const setFields: Record<string, string> = { updatedAt: now };
  if (updates.name) setFields.name = updates.name;
  if (updates.description !== undefined) setFields.description = updates.description;

  await d.update(workflows).set(setFields).where(eq(workflows.id, id));

  let versionId: string | undefined;
  let validationErrors: string[] = [];

  if (updates.definition) {
    validationErrors = validateWorkflowDefinition(updates.definition);
    const versions = await dbListWorkflowVersions(d, id);
    const nextVersion = (versions[0]?.versionNumber ?? 0) + 1;
    versionId = generateId();

    await d.insert(workflowVersions).values({
      id: versionId,
      workflowId: id,
      versionNumber: nextVersion,
      definitionJson: JSON.stringify(updates.definition),
      validationErrorsJson: validationErrors.length
        ? JSON.stringify(validationErrors)
        : null,
      createdAt: now,
    });

    await d
      .update(workflows)
      .set({ activeVersionId: versionId })
      .where(eq(workflows.id, id));
  }

  await writeAuditLog(d, "workflow.updated", {
    resourceType: "workflow",
    resourceId: id,
  });

  return { id, versionId, validationErrors };
}

export async function deleteWorkflow(id: string) {
  const d = await db();
  const now = new Date().toISOString();

  await d
    .update(workflows)
    .set({ status: "archived", archivedAt: now, updatedAt: now })
    .where(eq(workflows.id, id));

  await writeAuditLog(d, "workflow.archived", {
    resourceType: "workflow",
    resourceId: id,
  });
}

export async function activateWorkflow(id: string) {
  const d = await db();
  const now = new Date().toISOString();

  const workflow = await dbGetWorkflow(d, id);
  if (!workflow) throw new Error("Workflow not found");
  if (!workflow.activeVersionId) throw new Error("No active version");

  const version = await dbGetWorkflowVersion(d, workflow.activeVersionId);
  if (!version) throw new Error("Version not found");

  const definition: WorkflowDefinition = JSON.parse(version.definitionJson);
  const errors = validateWorkflowDefinition(definition);
  if (errors.length > 0) {
    return { success: false, errors };
  }

  await d
    .update(workflows)
    .set({ status: "active", updatedAt: now })
    .where(eq(workflows.id, id));

  await writeAuditLog(d, "workflow.activated", {
    resourceType: "workflow",
    resourceId: id,
  });

  return { success: true, errors: [] };
}

export async function pauseWorkflow(id: string) {
  const d = await db();
  const now = new Date().toISOString();

  await d
    .update(workflows)
    .set({ status: "paused", updatedAt: now })
    .where(eq(workflows.id, id));

  await writeAuditLog(d, "workflow.paused", {
    resourceType: "workflow",
    resourceId: id,
  });
}

export async function listWorkflows() {
  const d = await db();
  return dbListWorkflows(d);
}

export async function getWorkflowDetail(id: string) {
  const d = await db();
  const workflow = await dbGetWorkflow(d, id);
  if (!workflow) return null;

  let definition: WorkflowDefinition | null = null;
  if (workflow.activeVersionId) {
    const version = await dbGetWorkflowVersion(d, workflow.activeVersionId);
    if (version) {
      definition = JSON.parse(version.definitionJson);
    }
  }

  return { ...workflow, definition };
}

export async function triggerWorkflowRun(workflowId: string) {
  const d = await db();
  const now = new Date().toISOString();

  const workflow = await dbGetWorkflow(d, workflowId);
  if (!workflow) throw new Error("Workflow not found");
  if (!workflow.activeVersionId) throw new Error("No active version");

  const runId = generateId();

  await d.insert(workflowRuns).values({
    id: runId,
    workflowId,
    versionId: workflow.activeVersionId,
    status: "created",
    triggerType: "manual.run",
    startedAt: now,
  });

  await d.insert(workflowRunEvents).values({
    id: generateId(),
    runId,
    eventType: "run.created",
    message: "Manual run triggered",
    createdAt: now,
  });

  await writeAuditLog(d, "workflow.run.triggered", {
    resourceType: "workflow_run",
    resourceId: runId,
    detail: `workflow=${workflowId}`,
  });

  return { runId };
}

export async function listRuns(workflowId?: string) {
  const d = await db();
  return dbListWorkflowRuns(d, workflowId);
}

export async function getRunDetail(runId: string) {
  const d = await db();
  const run = await dbGetWorkflowRun(d, runId);
  if (!run) return null;

  const stepRuns = await dbListStepRuns(d, runId);
  const events = await dbListRunEvents(d, runId);

  return { ...run, stepRuns, events };
}
