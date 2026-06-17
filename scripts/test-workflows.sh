#!/usr/bin/env bash
set -euo pipefail

BASE="http://localhost:3001"
COOKIE=$(cd /Users/bpmilne/superduper-composer && npx wrangler d1 execute composer-db --local --command "SELECT token FROM sessions ORDER BY created_at DESC LIMIT 1;" --json 2>/dev/null | python3 -c "import sys,json; r=json.load(sys.stdin); print(r[0]['results'][0]['token'])")

CONN="a54865127f1e15f0d7b5ad32bcf0a2e7"
SOL_W="51d4b552069f513a694a40db3ca9f7c9"
EVM_W="81e549dfbab26ebf88f38e0dcfe46b47"
EXT_SOL="7fa0445590b0320d61f47200cb2a96d7"
EXT_BASE="97adea67f10c76bb6c1843e03da6237a"

PASS=0
FAIL=0
RESULTS=()

create_and_run() {
  local NAME="$1"
  local DEF="$2"
  local PAYLOAD="$3"
  local EXPECT="$4"

  # Create workflow
  local WF_ID
  WF_ID=$(curl -s -X POST "$BASE/api/workflows" \
    -H "Cookie: session=$COOKIE" \
    -H "Content-Type: application/json" \
    -d "{\"name\": \"$NAME\"}" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")

  # Save definition
  curl -s -X PUT "$BASE/api/workflows/$WF_ID" \
    -H "Cookie: session=$COOKIE" \
    -H "Content-Type: application/json" \
    -d "$DEF" > /dev/null

  # Run
  local RESULT
  RESULT=$(curl -s -X POST "$BASE/api/workflows/$WF_ID/test-run" \
    -H "Cookie: session=$COOKIE" \
    -H "Content-Type: application/json" \
    -d "$PAYLOAD")

  local STATUS
  STATUS=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('status','unknown'))")
  local RUN_ID
  RUN_ID=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('runId','?'))")

  if [ "$STATUS" = "$EXPECT" ]; then
    echo "  ✅ PASS — status=$STATUS (run=$RUN_ID)"
    PASS=$((PASS + 1))
    RESULTS+=("✅ $NAME")
  else
    local ERR
    ERR=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('error','')[:80])" 2>/dev/null || echo "")
    echo "  ❌ FAIL — expected=$EXPECT got=$STATUS (run=$RUN_ID) $ERR"
    FAIL=$((FAIL + 1))
    RESULTS+=("❌ $NAME — expected=$EXPECT got=$STATUS $ERR")
  fi

  # Print log summary
  cd /Users/bpmilne/superduper-composer
  npx wrangler d1 execute composer-db --local --command "SELECT event_type, message FROM workflow_run_events WHERE run_id='$RUN_ID' ORDER BY created_at;" --json 2>/dev/null | python3 -c "
import sys,json
data = json.load(sys.stdin)
events = data[0]['results']
print(f'     {len(events)} log events recorded')
for r in events:
    et = r['event_type']
    if 'api_call' in et or 'completed' in et or 'failed' in et or 'halted' in et:
        print(f'     [{et:20s}] {r[\"message\"][:100]}')
"
  echo ""
}

echo "═══════════════════════════════════════════════════════════════"
echo "  SUPER DUPER COMPOSER — WORKFLOW ENGINE TEST SUITE"
echo "═══════════════════════════════════════════════════════════════"
echo ""

# ── Test 1: LOG-only ────────────────────────────────────────────
echo "▸ Test 1: LOG-only (simplest baseline)"
create_and_run "Test 1: LOG only" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"noop.log\",\"label\":\"Hello World\",\"config\":{\"message\":\"Test 1 — LOG step executed successfully\"}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ── Test 2: IF PASS → LOG ──────────────────────────────────────
echo "▸ Test 2: IF condition PASS → LOG"
create_and_run "Test 2: IF pass → LOG" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"condition\",\"label\":\"Amount >= 5\",\"config\":{\"field\":\"amount\",\"operator\":\"gte\",\"value\":\"5.00\"}},{\"id\":\"s2\",\"type\":\"noop.log\",\"label\":\"Passed\",\"config\":{\"message\":\"Condition passed — amount was >= 5.00\"}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"10.00\"}}" \
  "succeeded"

# ── Test 3: IF FAIL → halt ─────────────────────────────────────
echo "▸ Test 3: IF condition FAIL → workflow halts"
create_and_run "Test 3: IF fail halts" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"condition\",\"label\":\"Amount >= 100\",\"config\":{\"field\":\"amount\",\"operator\":\"gte\",\"value\":\"100.00\"}},{\"id\":\"s2\",\"type\":\"noop.log\",\"label\":\"Should NOT run\",\"config\":{\"message\":\"ERROR: This should not have executed\"}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"5.00\"}}" \
  "succeeded"

# ── Test 4: WAIT → LOG ─────────────────────────────────────────
echo "▸ Test 4: WAIT → LOG (timing)"
create_and_run "Test 4: WAIT then LOG" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"wait\",\"label\":\"Wait 1s\",\"config\":{\"duration\":\"1s\"}},{\"id\":\"s2\",\"type\":\"noop.log\",\"label\":\"After wait\",\"config\":{\"message\":\"Resumed after wait\"}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ── Test 5: Single SEND (Solana → external) ────────────────────
echo "▸ Test 5: Single SEND (Solana devnet → external)"
create_and_run "Test 5: SEND Solana" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Send SBC\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ── Test 6: Single SWAP (Solana → Base Sepolia) ────────────────
echo "▸ Test 6: Single SWAP (cross-chain Solana → Base Sepolia)"
create_and_run "Test 6: SWAP cross-chain" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Swap SBC chains\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ── Test 7: IF → SWAP → SEND ───────────────────────────────────
echo "▸ Test 7: IF → SWAP → SEND (condition gates API calls)"
create_and_run "Test 7: IF SWAP SEND" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"condition\",\"label\":\"Amount > 0\",\"config\":{\"field\":\"amount\",\"operator\":\"gt\",\"value\":\"0\"}},{\"id\":\"s2\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Swap to Base Sep\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}},{\"id\":\"s3\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Send to external\",\"config\":{\"sourceWalletId\":\"$EVM_W\",\"destinationWalletId\":\"$EXT_BASE\",\"sourceTransferType\":\"base_sepolia\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"5.00\"}}" \
  "succeeded"

# ── Test 8: LOG → SEND → LOG ───────────────────────────────────
echo "▸ Test 8: LOG → SEND → LOG (sandwich pattern)"
create_and_run "Test 8: LOG SEND LOG" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"noop.log\",\"label\":\"Pre-transfer\",\"config\":{\"message\":\"About to send 0.10 SBC on Solana devnet\"}},{\"id\":\"s2\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Transfer SBC\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}},{\"id\":\"s3\",\"type\":\"noop.log\",\"label\":\"Post-transfer\",\"config\":{\"message\":\"Transfer complete\"}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ── Test 9: SEND → SEND → SEND (3 chained transfers) ──────────
echo "▸ Test 9: SEND → SEND → SEND (3 chained cross-chain)"
create_and_run "Test 9: Triple transfer" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Solana→BaseSep\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}},{\"id\":\"s2\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"BaseSep→External\",\"config\":{\"sourceWalletId\":\"$EVM_W\",\"destinationWalletId\":\"$EXT_BASE\",\"sourceTransferType\":\"base_sepolia\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}},{\"id\":\"s3\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Solana→ExtSol\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ── Test 10: Full pipeline (all step types) ─────────────────────
echo "▸ Test 10: WHEN → LOG → IF → WAIT → SWAP → SEND → LOG (full pipeline)"
create_and_run "Test 10: Full pipeline" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s0\",\"type\":\"when\",\"label\":\"Trigger\",\"config\":{\"triggerType\":\"wallet_received\"}},{\"id\":\"s1\",\"type\":\"noop.log\",\"label\":\"Start log\",\"config\":{\"message\":\"Full pipeline test starting\"}},{\"id\":\"s2\",\"type\":\"condition\",\"label\":\"Check amount\",\"config\":{\"field\":\"amount\",\"operator\":\"gte\",\"value\":\"1.00\"}},{\"id\":\"s3\",\"type\":\"wait\",\"label\":\"Brief pause\",\"config\":{\"duration\":\"1s\"}},{\"id\":\"s4\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Swap Solana→Base\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}},{\"id\":\"s5\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Send to external\",\"config\":{\"sourceWalletId\":\"$EVM_W\",\"destinationWalletId\":\"$EXT_BASE\",\"sourceTransferType\":\"base_sepolia\",\"sourceValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"amount\":{\"value\":\"0.10\",\"currency\":\"USD\"}}},{\"id\":\"s6\",\"type\":\"noop.log\",\"label\":\"Done\",\"config\":{\"message\":\"Full pipeline completed successfully\"}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"10.00\"}}" \
  "succeeded"

# ── Test 11: Webhook trigger simulation ─────────────────────────
echo "▸ Test 11: Simulated webhook → trigger match → run creation"
BRALE_ACCT="2s55NaiUtTNSIKKGy0iajrRyHq9"
WH_RESULT=$(curl -s -X POST "$BASE/api/webhooks/brale/$BRALE_ACCT" \
  -H "Content-Type: application/json" \
  -H "x-composer-test: true" \
  -d "{\"id\":\"test-suite-wh-$(date +%s)\",\"event_type\":\"transfer.completed\",\"data\":{\"id\":\"test-xfer\",\"status\":\"completed\",\"amount\":{\"value\":\"2.50\",\"currency\":\"USD\"},\"destination\":{\"address_id\":\"2s55QPf0rp1sSxJToQZxFVhMRy7\",\"transfer_type\":\"solana_devnet\",\"value_type\":\"SBC\"}}}")
WH_MATCHED=$(echo "$WH_RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('matched',0))")
if [ "$WH_MATCHED" -ge 1 ]; then
  echo "  ✅ PASS — webhook matched $WH_MATCHED workflow(s)"
  PASS=$((PASS + 1))
  RESULTS+=("✅ Test 11: Webhook trigger — matched $WH_MATCHED")
else
  echo "  ❌ FAIL — webhook matched 0 workflows"
  FAIL=$((FAIL + 1))
  RESULTS+=("❌ Test 11: Webhook trigger — matched 0")
fi
echo ""

# ── Test 12: Intentional error (bad destination) ────────────────
echo "▸ Test 12: Intentional error → verify error logging"
create_and_run "Test 12: Error handling" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"s1\",\"type\":\"noop.log\",\"label\":\"Pre-error log\",\"config\":{\"message\":\"About to attempt a bad transfer\"}},{\"id\":\"s2\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Bad transfer\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"NONEXISTENT_TOKEN\",\"destTransferType\":\"solana_devnet\",\"destValueType\":\"NONEXISTENT_TOKEN\",\"amount\":{\"value\":\"0.01\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "failed"

echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "  TEST RESULTS: $PASS passed, $FAIL failed"
echo "═══════════════════════════════════════════════════════════════"
for r in "${RESULTS[@]}"; do
  echo "  $r"
done
echo "═══════════════════════════════════════════════════════════════"
