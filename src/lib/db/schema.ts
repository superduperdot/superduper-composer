import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

// ── Auth tables (superduperdata pattern) ──────────────────────────────

export const config = sqliteTable("config", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const connections = sqliteTable("connections", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  clientIdEnc: text("client_id_enc").notNull(),
  clientSecretEnc: text("client_secret_enc").notNull(),
  webhookSecretEnc: text("webhook_secret_enc"),
  environment: text("environment").notNull().default("mainnet"),
  braleAccountId: text("brale_account_id"),
  status: text("status").notNull().default("active"),
  lastSyncedAt: text("last_synced_at"),
  createdAt: text("created_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
  lastUsed: text("last_used").notNull(),
});

export const authAttempts = sqliteTable("auth_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ipAddress: text("ip_address").notNull(),
  attemptedAt: text("attempted_at").notNull(),
  success: integer("success").notNull().default(0),
});

// ── Resource tables (synced from Brale, friendly names) ───────────────

export const wallets = sqliteTable("wallets", {
  id: text("id").primaryKey(),
  connectionId: text("connection_id").notNull(),
  name: text("name").notNull(),
  braleAddressId: text("brale_address_id").notNull(),
  addressType: text("address_type").notNull().default("internal"),
  address: text("address"),
  chain: text("chain").notNull(),
  transferTypesJson: text("transfer_types_json"),
  valueTypesJson: text("value_types_json"),
  balanceCached: text("balance_cached"),
  lastSyncedAt: text("last_synced_at"),
  createdAt: text("created_at").notNull(),
});

export const bankAccounts = sqliteTable("bank_accounts", {
  id: text("id").primaryKey(),
  connectionId: text("connection_id").notNull(),
  name: text("name").notNull(),
  braleAddressId: text("brale_address_id").notNull(),
  last4: text("last4"),
  transferType: text("transfer_type").notNull(),
  lastSyncedAt: text("last_synced_at"),
  createdAt: text("created_at").notNull(),
});

export const depositAccounts = sqliteTable("deposit_accounts", {
  id: text("id").primaryKey(),
  connectionId: text("connection_id").notNull(),
  name: text("name").notNull(),
  braleAutomationId: text("brale_automation_id").notNull(),
  braleAddressId: text("brale_address_id"),
  accountNumber: text("account_number"),
  routingNumber: text("routing_number"),
  valueType: text("value_type"),
  status: text("status").notNull().default("active"),
  linkedWorkflowId: text("linked_workflow_id"),
  createdAt: text("created_at").notNull(),
});

// ── Workflow tables ───────────────────────────────────────────────────

export const workflows = sqliteTable("workflows", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").notNull().default("draft"),
  activeVersionId: text("active_version_id"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  archivedAt: text("archived_at"),
});

export const workflowVersions = sqliteTable("workflow_versions", {
  id: text("id").primaryKey(),
  workflowId: text("workflow_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  definitionJson: text("definition_json").notNull(),
  validationErrorsJson: text("validation_errors_json"),
  createdAt: text("created_at").notNull(),
});

export const workflowRuns = sqliteTable("workflow_runs", {
  id: text("id").primaryKey(),
  workflowId: text("workflow_id").notNull(),
  versionId: text("version_id").notNull(),
  status: text("status").notNull().default("created"),
  triggerType: text("trigger_type").notNull(),
  triggerPayloadJson: text("trigger_payload_json"),
  cfWorkflowInstanceId: text("cf_workflow_instance_id"),
  idempotencyScope: text("idempotency_scope"),
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
});

export const workflowStepRuns = sqliteTable("workflow_step_runs", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  stepId: text("step_id").notNull(),
  stepType: text("step_type").notNull(),
  status: text("status").notNull().default("pending"),
  attemptCount: integer("attempt_count").notNull().default(0),
  inputJson: text("input_json"),
  outputJson: text("output_json"),
  braleTransferId: text("brale_transfer_id"),
  idempotencyKey: text("idempotency_key"),
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
});

export const workflowRunEvents = sqliteTable("workflow_run_events", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  stepRunId: text("step_run_id"),
  eventType: text("event_type").notNull(),
  message: text("message").notNull(),
  metadataJson: text("metadata_json"),
  createdAt: text("created_at").notNull(),
});

export const webhookEndpoints = sqliteTable("webhook_endpoints", {
  id: text("id").primaryKey(),
  workflowId: text("workflow_id").notNull(),
  pathToken: text("path_token").notNull(),
  signingSecretEncrypted: text("signing_secret_encrypted"),
  status: text("status").notNull().default("active"),
  createdAt: text("created_at").notNull(),
});

export const approvalRequests = sqliteTable("approval_requests", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  stepRunId: text("step_run_id").notNull(),
  status: text("status").notNull().default("pending"),
  requestedAt: text("requested_at").notNull(),
  resolvedAt: text("resolved_at"),
  resolvedBy: text("resolved_by"),
});

export const idempotencyKeys = sqliteTable("idempotency_keys", {
  id: text("id").primaryKey(),
  scope: text("scope").notNull(),
  key: text("key").notNull(),
  requestHash: text("request_hash"),
  status: text("status").notNull().default("used"),
  createdAt: text("created_at").notNull(),
});

// ── Transfer cache ───────────────────────────────────────────────────

export const transfers = sqliteTable("transfers", {
  id: text("id").primaryKey(),
  connectionId: text("connection_id").notNull(),
  braleAccountId: text("brale_account_id").notNull(),
  status: text("status").notNull(),
  amountValue: text("amount_value").notNull(),
  amountCurrency: text("amount_currency").notNull(),
  sourceJson: text("source_json").notNull(),
  destinationJson: text("destination_json").notNull(),
  automationId: text("automation_id"),
  note: text("note"),
  failure: text("failure"),
  composerRunId: text("composer_run_id"),
  composerWorkflowId: text("composer_workflow_id"),
  composerStepType: text("composer_step_type"),
  braleCreatedAt: text("brale_created_at").notNull(),
  braleUpdatedAt: text("brale_updated_at").notNull(),
  syncedAt: text("synced_at").notNull(),
});

// ── Ops tables ────────────────────────────────────────────────────────

export const auditLog = sqliteTable("audit_log", {
  id: text("id").primaryKey(),
  action: text("action").notNull(),
  resourceType: text("resource_type"),
  resourceId: text("resource_id"),
  detail: text("detail"),
  ipAddress: text("ip_address"),
  createdAt: text("created_at").notNull(),
});

export const notificationSettings = sqliteTable("notification_settings", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull().default("resend"),
  apiKeyEnc: text("api_key_enc"),
  fromEmail: text("from_email"),
  fromName: text("from_name"),
  replyTo: text("reply_to"),
  createdAt: text("created_at").notNull(),
});
