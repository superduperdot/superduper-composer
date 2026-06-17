# Comprehensive Test Plan — Pre-Release Hardening

## Context

Super Duper Composer will be released as MIT-licensed software for automating real money movement via the Brale API. Two deep audits identified critical gaps across security, financial safety, and test coverage that must be addressed before public release.

## Severity Legend

- **S0 (Blocker):** Could cause loss of funds or unauthorized access. Must fix before any release.
- **S1 (Critical):** Could cause incorrect behavior with money or expose sensitive data. Must fix before production use.
- **S2 (Important):** Could cause confusing UX, data inconsistency, or operational blind spots. Fix before GA.
- **S3 (Nice-to-have):** Improves confidence and maintainability. Fix when convenient.

---

## Phase 0: Security Hardening (Fix Before Testing)

These are not tests — they're bugs that must be fixed first, because testing unauthenticated money endpoints is testing broken code.

### S0-1: Add auth to all money-moving and data-exposing routes

Currently unauthenticated:
- `POST /api/workflows/[id]/test-run` — executes real Brale transfers
- `POST /api/workflows/[id]/activate` — registers webhooks with Brale
- `GET/POST /api/workflows` — create/list workflows
- `GET/PUT/DELETE /api/workflows/[id]` — read/modify/delete workflows
- `GET /api/resources/wallets` — exposes on-chain addresses + Brale IDs
- `GET /api/resources/bank-accounts` — exposes bank metadata
- `GET /api/resources/deposit-accounts` — exposes deposit accounts

**Fix:** Add `requireAuth()` to every route except `/api/health`, `/api/config/status`, `/api/config/setup`, `/api/config/verify`, and the two webhook ingress routes.

### S0-2: Wire guardrails into the engine

`checkGuardrails()` exists in `src/lib/workflow/guardrails.ts` but is never called. The engine must call it before every money-moving step.

### S0-3: Validate workflow definitions with Zod at API boundary

`workflowDefinitionSchema` exists in `src/lib/workflow/schema.ts` but is never used. Apply it on `POST /api/workflows`, `PUT /api/workflows/[id]`, and `POST /api/workflows/[id]/activate`.

### S0-4: Set session cookies as HttpOnly + Secure

Current client-side `document.cookie` assignment allows XSS to steal sessions. Move cookie setting to server-side `Set-Cookie` headers with `HttpOnly; Secure; SameSite=Strict`.

### S0-5: Add request timeout to Brale client

`fetch()` calls in `src/lib/brale/client.ts` have no `AbortSignal`. A hung Brale API call blocks the workflow indefinitely. Add a 30-second timeout.

### S0-6: Fix schema migration drift

`wallets` table in `schema.ts` has `address_type`, `address`, `transfer_types_json` columns that are missing from the SQL migration. Generate a new migration.

---

## Phase 1: Install Test Framework + CI

### 1.1: Install Vitest

Vitest is the best fit (native TypeScript, fast, works with Next.js). Install with:
- `vitest` + `@vitest/coverage-v8`
- `miniflare` for D1 mocking (Cloudflare Workers test environment)
- Configure `vitest.config.ts` with path aliases matching `tsconfig.json`

### 1.2: Create test helpers

- **D1 mock:** In-memory SQLite via miniflare for database tests
- **Brale API mock:** MSW (Mock Service Worker) or simple fetch mock for Brale API responses
- **Auth helper:** Generate valid session tokens for authenticated route tests
- **Workflow factory:** Helper to create test workflows with known step configurations

### 1.3: Set up CI (GitHub Actions)

```yaml
on: [push, pull_request]
jobs:
  test:
    steps:
      - pnpm install
      - pnpm lint
      - pnpm tsc --noEmit
      - pnpm vitest run --coverage
```

---

## Phase 2: Unit Tests (Pure Functions)

### 2.1: Encryption/Crypto (`src/lib/auth/crypto.ts`) — S1

| Test | What it verifies |
|------|-----------------|
| `encrypt` → `decrypt` roundtrip | Ciphertext decrypts to original |
| `decrypt` with wrong key | Throws, doesn't return garbage |
| `decrypt` with corrupted ciphertext | Throws cleanly |
| `hashPassphrase` → `verifyPassphrase` | Correct passphrase returns true |
| `verifyPassphrase` with wrong passphrase | Returns false |
| `verifyPassphrase` timing | Constant-time (no early exit) |

### 2.2: Condition Evaluator (`engine.ts:evaluateCondition`) — S0

| Test | What it verifies |
|------|-----------------|
| All 7 operators with valid numeric values | Correct boolean result |
| `gt` with NaN input | Returns false (not unpredictable) |
| `eq` with numeric string vs number | Consistent behavior |
| Missing field in triggerPayload | Defaults safely, doesn't pass gates |
| `contains` with empty string | Doesn't match everything |
| Extremely large numbers | No overflow/precision issues |
| Negative numbers | Correct comparison |
| Non-numeric field with numeric operator | Predictable behavior |

### 2.3: Amount Parsing & Split Calculation (`engine.ts`) — S0

| Test | What it verifies |
|------|-----------------|
| Split 50/50 of $1.00 | Two $0.50 amounts |
| Split 70/30 of $1.00 | $0.70 + $0.30 (no rounding error) |
| Split 33/33/34 of $1.00 | $0.33 + $0.33 + $0.34 = $1.00 |
| Split 33/33/33 of $0.99 | Handles imperfect division |
| Split with amount "0" | Throws or returns 0-value splits |
| Split with amount "NaN" | Throws, doesn't create transfers |
| Split with amount "-1.00" | Throws, doesn't create negative transfers |
| `.toFixed(2)` rounding edge cases | $0.005 rounds to $0.01 or $0.00 consistently |

### 2.4: Step Inheritance (`src/lib/workflow/inherit.ts`) — S2

| Test | What it verifies |
|------|-----------------|
| WHEN → SEND inherits connectionId, walletId, transferType | All fields flow |
| WHEN → IF → SEND (pass-through) | IF doesn't break inheritance |
| WHEN → SEND → SEND (chain) | Second SEND gets first's destination as source |
| WHEN → SWAP → SEND | SEND gets swap's output valueType + transferType |
| No WHEN step | Returns empty inheritance |
| Wallet with transferTypes array | Uses `transferTypes[0]`, not `chain` |

### 2.5: Config Bridge (`src/lib/workflow/config-bridge.ts`) — S1

| Test | What it verifies |
|------|-----------------|
| UI SEND → engine `brale.transfer` | All fields mapped correctly |
| UI SWAP same-chain → engine `brale.swap` | Uses swap type |
| UI SWAP cross-chain → engine `brale.transfer` | Uses transfer type |
| UI SPLIT → engine `split` | `sourceWalletId` passed through |
| UI WHEN → returns null (not a step) | Trigger extracted, not duplicated |
| Missing config fields | Defaults are safe ("0", empty string), not undefined |
| Amount "0" or empty → engine | `value: "0"`, doesn't crash |

### 2.6: Workflow Validation (`src/lib/workflow/validate.ts`) — S2

| Test | What it verifies |
|------|-----------------|
| Empty workflow | Global error: no steps |
| No WHEN step | Global error: no trigger |
| SEND missing connectionId (no inheritance) | Step error |
| SEND missing destination | Step error |
| SEND with amount 0 | Step error |
| SPLIT with percentages = 90 | Step error: not 100% |
| SPLIT with no destinations | Step error |
| SWAP with same source and dest | Step error |
| Valid complete workflow | No errors |

### 2.7: Guardrails (`src/lib/workflow/guardrails.ts`) — S0

| Test | What it verifies |
|------|-----------------|
| `maxAmountPerRun` blocks over-limit | Returns error before transfer |
| `maxAmountPerRun` allows under-limit | Returns ok |
| `maxAmountPerDay` with prior runs | Sums correctly, blocks when exceeded |
| `allowedValueTypes` blocks disallowed | Returns error |
| `allowedTransferTypes` blocks disallowed | Returns error |
| Empty guardrails | All checks pass |

### 2.8: Trigger Matching (`src/lib/workflow/triggers.ts`) — S1

| Test | What it verifies |
|------|-----------------|
| `wallet.received_funds` matches correct walletId | Triggers workflow |
| `wallet.received_funds` with wrong walletId | Does not trigger |
| Amount filter `gte 5.00` with amount 5.00 | Matches |
| Amount filter `gte 5.00` with amount 4.99 | Does not match |
| `deposit.fiat_received` trigger matching | Correct depositAccountId |
| Multiple active workflows, only one matches | Only one triggered |
| Duplicate event ID | `isDuplicateEvent` returns true second time |

### 2.9: Idempotency Key Generation — S2

| Test | What it verifies |
|------|-----------------|
| Same (runId, stepId, attempt) → same key | Deterministic |
| Different runId → different key | No collisions |
| Split sub-keys are unique per index | split-0, split-1, split-2 all different |

---

## Phase 3: Integration Tests (With Mocked Brale API)

### 3.1: Workflow Engine — Happy Paths — S1

| Test | What it verifies |
|------|-----------------|
| Single LOG step | Run succeeds, event logged |
| Condition TRUE → SEND | Transfer created, run succeeded |
| Condition FALSE → SEND | Run succeeded but halted, SEND not called |
| WAIT → SEND | Sleep called, then transfer |
| SEND → SEND (chain) | Two transfers with correct idempotency keys |
| SWAP same-chain | Calls Brale swap endpoint |
| SWAP cross-chain | Calls Brale transfer with different source/dest types |
| SPLIT 50/50 | Two transfers with correct amounts |
| APPROVAL (test mode) | Auto-approved, next step runs |
| WEBHOOK.SEND | Outbound fetch called with correct URL/payload |

### 3.2: Workflow Engine — Error Paths — S0

| Test | What it verifies |
|------|-----------------|
| Brale returns 400 | Step fails, run fails, error logged with Brale detail |
| Brale returns 429 then 200 | Client retries, step succeeds |
| Brale returns 500 three times then 200 | Client retries, succeeds |
| Brale returns 500 four times | Client exhausts retries, step fails |
| Network error (fetch throws) | Retried, then fails cleanly |
| Step 2 of 3 fails (default onFailure) | Run fails, step 3 not executed |
| Step 2 of 3 fails with `onFailure: "skip"` | Step 2 marked failed, step 3 still runs |
| Split: transfer 1 succeeds, transfer 2 fails | Run fails, transfer 1 already submitted (logged) |
| Missing connectionId at runtime | Clear error, not cryptic crash |
| Missing wallet in D1 | Clear error with wallet ID in message |
| Brale auth failure (401) | Error surfaced, not infinite retry |

### 3.3: API Route Auth — S0

| Test | What it verifies |
|------|-----------------|
| `GET /api/workflows` without session | 401 |
| `POST /api/workflows/[id]/test-run` without session | 401 |
| `POST /api/workflows/[id]/activate` without session | 401 |
| `GET /api/resources/wallets` without session | 401 |
| `DELETE /api/workflows/[id]` without session | 401 |
| All routes with valid session | 200/201 |
| Expired session | 401 |

### 3.4: API Route Input Validation — S1

| Test | What it verifies |
|------|-----------------|
| `POST /api/workflows` with invalid definition | 400 with Zod errors |
| `PUT /api/workflows/[id]` with malformed JSON | 400 |
| `POST /api/workflows/[id]/test-run` with missing triggerPayload | Uses empty default |
| `POST /api/config/setup` with short passphrase | 400 |
| `POST /api/config/setup` with invalid Brale creds | 400 with clear error |
| `POST /api/config/setup` when already configured | 409 |

### 3.5: Webhook Ingress — S1

| Test | What it verifies |
|------|-----------------|
| Valid Brale webhook with correct signature | 200, run created |
| Valid Brale webhook with wrong signature | 401 |
| Brale webhook with missing signature header | 401 |
| Brale webhook with unknown accountId | 404 |
| Duplicate event ID (replay) | 200 but no new run |
| External trigger webhook with valid token | 200, run created |
| External trigger webhook with invalid token | 404 |
| Malformed JSON body | 400 |

### 3.6: Session & Rate Limiting — S1

| Test | What it verifies |
|------|-----------------|
| Login creates 64-char hex session | Token format correct |
| Session validates within 24h | Returns user context |
| Session expired after 24h | Returns null |
| 5 failed login attempts → rate limited | 429 on 6th |
| Rate limit resets after 15 min | Allows retry |
| Logout invalidates session | Subsequent requests fail |

---

## Phase 4: E2E / Smoke Tests (Against Real Testnet)

These extend the existing bash scripts but with better structure.

### 4.1: Migrate bash scripts to Vitest — S2

Convert `test-templates.sh` and `test-workflows.sh` into Vitest test files that:
- Start the dev server programmatically (or use a running instance)
- Authenticate properly
- Create, configure, execute, and verify workflows
- Clean up created workflows after test

### 4.2: Template Coverage (all 11) — S2

One test per template with real testnet Brale API calls, verifying:
- Run status = succeeded
- Expected number of events logged
- Correct Brale API endpoints called (from event logs)
- Correct amounts and transfer types in API calls

### 4.3: Full Lifecycle — S2

| Test | What it verifies |
|------|-----------------|
| Create → configure → save → test-run → verify logs | End-to-end happy path |
| Create → activate → simulate webhook → verify run created | Webhook trigger path |
| Create → activate → deactivate → simulate webhook → no run | Deactivated workflow ignored |
| Create → delete → verify 404 | Cleanup works |

---

## Phase 5: Financial Safety Tests — S0

These specifically verify money-safety invariants.

### 5.1: Split Arithmetic Invariants

| Test | What it verifies |
|------|-----------------|
| Sum of split amounts = original amount (to the penny) | No rounding loss |
| Split with odd percentages (33/33/34) | Remainder handled correctly |
| Split with very small amounts ($0.01 split 50/50) | Both get $0.01 or one gets $0.00 (documented behavior) |
| Split with very large amounts ($999,999.99) | No precision loss |

### 5.2: Guardrail Enforcement (Once Wired)

| Test | What it verifies |
|------|-----------------|
| Transfer of $101 with maxAmountPerRun = $100 | Blocked before API call |
| Two $60 transfers with maxAmountPerDay = $100 | Second blocked |
| Transfer with disallowed valueType | Blocked |
| Transfer with disallowed transferType | Blocked |

### 5.3: Condition Gate Safety

| Test | What it verifies |
|------|-----------------|
| Condition reads from webhook-normalized payload, not raw | Can't spoof balance |
| Test-run payload validated against trigger schema | Can't bypass gates |
| Condition with missing field → defaults to blocking (not passing) | Safe default |

### 5.4: Idempotency Under Retry

| Test | What it verifies |
|------|-----------------|
| Same workflow step retried → same idempotency key | No duplicate transfer |
| Different workflow run → different key | Independent transfers |
| Concurrent split transfers → unique keys per split index | No collision |

---

## Test Count Summary

| Phase | S0 | S1 | S2 | S3 | Total |
|-------|----|----|----|----|-------|
| Phase 0 (fixes, not tests) | 6 | — | — | — | 6 fixes |
| Phase 2 (unit) | 22 | 20 | 18 | — | ~60 tests |
| Phase 3 (integration) | 15 | 24 | — | — | ~39 tests |
| Phase 4 (E2E) | — | — | 15 | — | ~15 tests |
| Phase 5 (financial safety) | 12 | — | — | — | ~12 tests |
| **Total** | **49** | **44** | **33** | — | **~126 tests + 6 fixes** |

---

## Recommended Execution Order

1. **Phase 0** — Security hardening (fix auth, guardrails, Zod validation, cookies, timeouts, schema)
2. **Phase 1** — Install Vitest + CI
3. **Phase 5** — Financial safety tests (highest stakes)
4. **Phase 2.2 + 2.3** — Condition evaluator + amount parsing (most dangerous pure functions)
5. **Phase 3.2** — Engine error paths (partial failure scenarios)
6. **Phase 3.3** — Auth enforcement tests
7. **Phase 2** (remaining) — All other unit tests
8. **Phase 3** (remaining) — All other integration tests
9. **Phase 4** — E2E tests
