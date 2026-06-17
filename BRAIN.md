# BRAIN.md — Super Duper Composer

This document captures architecture decisions, known state, gotchas, and context that future developers (or AI agents) need to work effectively in this codebase.

## What This Is

A visual workflow composer for the Brale stablecoin API. Users connect their Brale API keys, then build IFTTT-style automations: "When this wallet receives funds → swap to USDC → send to bank account." It runs on Cloudflare (Workers + D1 + Workflows V2).

## Core Architecture Decisions

### 1. Two Definition Formats

Workflows have **two representations** stored on save:

- **`uiSteps`** — UI-friendly format. Array of `MockStep` objects with human types (`WHEN`, `SEND`, `SWAP`, `SPLIT`, `IF`, etc.) and a flat `config: Record<string, unknown>` bag.
- **`definition`** — Engine format. Has a typed `trigger` object and an array of `StepDefinition` objects with engine types (`brale.transfer`, `brale.swap`, `condition`, `wait`, etc.) and strongly-typed config interfaces.

The `config-bridge.ts` translates UI → engine on every save. If something works in the UI but fails at execution, check the bridge.

### 2. Brale ID Abstraction

Users never see Brale API identifiers (`accountId`, `addressId`, `automationId`). The UI works with Composer's internal IDs (from D1). At execution time, `brale/resolve.ts` maps:

- Composer wallet ID → Brale `addressId` + `accountId`
- Composer bank account ID → Brale `addressId` + `accountId`
- Composer connection ID → Brale OAuth credentials

### 3. Step Inheritance

`inherit.ts` implements a flow where downstream steps auto-inherit `connectionId`, `sourceWalletId`, `transferType`, and `valueType` from upstream steps. This is the "IFTTT magic" — the trigger sets context, and subsequent steps only need to configure what's different.

Pass-through steps (IF, WAIT, APPROVE, LOG, NOTIFY) don't break the chain.

### 4. Environment Scoping

A single Brale API key is either testnet OR mainnet. The app tracks this per-connection and filters:

- Transfer type dropdowns (testnet key → only testnet chains + offchain rails)
- Wallet listings (only wallets belonging to connections in the right environment)
- Value types (SBC exists on testnet; USDC on mainnet chains)

### 5. Test-Run vs Production Execution

- **Test-run** (`/api/workflows/[id]/test-run`): Executes synchronously in-process with a simple `StepRunner` that calls `fn()` directly. Sleep is capped at 2s. Approval steps auto-approve. No Cloudflare Workflow binding needed.
- **Production** (`/workflows/composer-engine.ts`): Uses Cloudflare Workflows V2 with durable execution, real sleep, and event-based approval waiting.

## Key Gotchas

### Wallet `chain` vs `transferTypes`

A wallet's `chain` field (e.g., `"solana"`) may be a mainnet identifier even if the connection is testnet. The wallet's `transferTypes` array (e.g., `["solana", "solana_devnet"]`) is the source of truth for what chains it actually supports. Always prefer `transferTypes[0]` over `chain` when resolving the effective transfer type for a testnet wallet.

### Split Step Needs `sourceWalletId`

The split step sends funds from a source to multiple destinations. The engine requires `config.sourceWalletId` to resolve the source Brale address. The config-bridge passes this through. If splits fail with `compatible_address_not_found`, check that `sourceWalletId` is set.

### Split Destination Chain Resolution

When splitting to wallets on different chains, the engine uses this logic:
1. If the destination supports the source's `transferType`, use it (same-chain split)
2. Otherwise, use the destination's first supported `transferType` (cross-chain split)

This was added after discovering that using the destination wallet's `chain` field could resolve to a mainnet chain with a testnet key.

### Brale API Transfer Format

Every Brale transfer requires:
```
POST /accounts/{accountId}/transfers
{
  amount: { value: "1.00", currency: "USD" },
  source: { address_id?, value_type, transfer_type },
  destination: { address_id?, value_type, transfer_type, wire_memo? }
}
```

Both `value_type` and `transfer_type` are mandatory on both sides. The engine resolves `address_id` from Composer wallet IDs.

### Webhook Signature Bypass (Dev Only)

The webhook endpoint at `/api/webhooks/brale/[accountId]` skips signature verification when `x-composer-test: true` header is present AND the request is to `localhost`. This enables local testing without Brale's webhook secret.

### Trigger Type Naming

The engine uses `wallet.received_funds` (with dot) internally, but the UI's trigger type is `wallet_received` (with underscore). The trigger matching code in `triggers.ts` handles this translation. If webhooks don't match workflows, check the `trigger.type` field stored in the definition.

## Database Schema Highlights

Key tables in `src/lib/db/schema.ts`:

| Table | Purpose |
|-------|---------|
| `connections` | Brale API keys (encrypted), environment, Brale account ID |
| `wallets` | Synced addresses with `addressType`, `chain`, `transferTypesJson`, `valueTypesJson`, `balanceCached` |
| `workflows` | Workflow metadata, `activeVersionId` points to current version |
| `workflow_versions` | Immutable snapshots with `definitionJson` and `uiStepsJson` |
| `workflow_runs` | Execution records with status, timing, trigger info |
| `workflow_step_runs` | Per-step execution records within a run |
| `workflow_run_events` | Rich event log (api_call, resolve, completed, failed, timing, etc.) |

## Validation Rules

Real-time validation in `validate.ts` checks:

- WHEN: trigger type selected; connection + wallet for `wallet_received`; cron for `schedule`
- SEND: connection, source wallet, destination (wallet/bank/external), transfer type, amount > 0
- SWAP: connection, source wallet, transfer type, `toValueType` differs from source
- SPLIT: connection, source wallet, at least one split with destination, percentages = 100%
- IF: field, operator, and value all set
- WAIT: duration > 0
- NOTIFY: target URL or email

## Test Suites

### `scripts/test-templates.sh` — Template Coverage (13 tests)

Tests all 11 engine templates with real testnet Brale API calls. Each test creates a workflow, configures it with real wallet/connection IDs, runs it, and verifies status + event logs.

### `scripts/test-workflows.sh` — Step Type Coverage (12 tests)

Tests individual step types in isolation and combination: LOG-only, condition pass/fail, WAIT, single transfer, single swap, condition→swap→send, chained transfers, full pipeline, webhook simulation, and error handling.

### Running Tests

```bash
# Requires the app running on localhost:3001 with a valid testnet connection
bash scripts/test-templates.sh
bash scripts/test-workflows.sh
```

Both suites use the first session token from D1 for authentication.

## File Reference

| File | What it does |
|------|-------------|
| `src/lib/workflow/engine.ts` | Core execution loop — resolves IDs, calls Brale API, logs everything |
| `src/lib/workflow/config-bridge.ts` | UI step format → engine step format translation |
| `src/lib/workflow/inherit.ts` | Step inheritance (connection, wallet, chain, value type flow) |
| `src/lib/workflow/validate.ts` | Real-time + server-side workflow validation |
| `src/lib/brale/client.ts` | Brale API HTTP client with OAuth2 |
| `src/lib/brale/resolve.ts` | Composer ID → Brale ID resolution |
| `src/lib/brale/sync.ts` | Syncs Brale accounts/addresses/automations to D1 |
| `src/lib/brale/coverage.ts` | Canonical transfer_type + value_type metadata |
| `src/components/composer/step-config.tsx` | Right-panel config forms (including dedicated SplitStepConfig) |
| `src/components/composer/canvas.tsx` | Visual step layout with validation error indicators |
| `src/components/composer/workflow-header.tsx` | Header bar with readiness indicator |
