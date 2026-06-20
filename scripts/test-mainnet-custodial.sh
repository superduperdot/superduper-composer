#!/usr/bin/env bash
set -euo pipefail

###############################################################################
# LIVE AUTOMATION TEST — $1 SBC between internal custodial wallets
#
# Safety:
#   - Both source and destination are internal Brale custodial wallets
#   - Money never leaves Brale custody
#   - Guardrails cap each run at $1.00
#   - Only base_sepolia and solana_devnet transfer types are allowed
#
# Prerequisites:
#   - Dev server running on localhost:3001
#   - Passphrase set (logged-in session in D1)
#   - EVM custodial wallet has >= $1 SBC on Base Sepolia
###############################################################################

BASE="http://localhost:3001"

# Pull the latest session token from D1
COOKIE=$(cd /Users/bpmilne/superduper-composer && \
  npx wrangler d1 execute composer-db --local \
    --command "SELECT token FROM sessions ORDER BY created_at DESC LIMIT 1;" \
    --json 2>/dev/null \
  | python3 -c "import sys,json; r=json.load(sys.stdin); print(r[0]['results'][0]['token'])")

if [ -z "$COOKIE" ]; then
  echo "❌ No active session found. Log in first at $BASE"
  exit 1
fi

# ── Mainnet IDs ──────────────────────────────────────────────────────────────
CONN="29dddd21b5509ccea2d15f00267df5f5"       # mainnet connection
EVM_W="e3e7fe7cbc0902b6d1928c8a4609849d"      # internal custodial (Avalanche/EVM) — supports base
SOL_W="f2df189f9902656c2fe0e150b2d4140b"      # internal custodial (Solana)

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
    ERR=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('error','')[:120])" 2>/dev/null || echo "")
    echo "  ❌ FAIL — expected=$EXPECT got=$STATUS (run=$RUN_ID) $ERR"
    FAIL=$((FAIL + 1))
    RESULTS+=("❌ $NAME — expected=$EXPECT got=$STATUS $ERR")
  fi

  # Print event log
  cd /Users/bpmilne/superduper-composer
  npx wrangler d1 execute composer-db --local \
    --command "SELECT event_type, message FROM workflow_run_events WHERE run_id='$RUN_ID' ORDER BY created_at;" \
    --json 2>/dev/null | python3 -c "
import sys,json
data = json.load(sys.stdin)
events = data[0]['results']
print(f'     {len(events)} log events recorded')
for r in events:
    et = r['event_type']
    if 'api_call' in et or 'completed' in et or 'failed' in et or 'halted' in et or 'resolve' in et:
        print(f'     [{et:20s}] {r[\"message\"][:120]}')
"
  echo ""
}

echo ""
echo "═══════════════════════════════════════════════════════════════════"
echo "  SUPER DUPER COMPOSER — LIVE CUSTODIAL TRANSFER TEST"
echo "  All transfers stay within Brale internal custodial wallets"
echo '  Max $1.00 SBC per test — guardrails enforced'
echo "═══════════════════════════════════════════════════════════════════"
echo ""
echo "  Connection:  $CONN"
echo "  Source:      $EVM_W (EVM custodial — Base Sepolia)"
echo "  Destination: $SOL_W (Solana custodial — Solana Devnet)"
echo ""

# ── Test 1: Smoke test (LOG only, no money) ──────────────────────────────────
echo '▸ Test 1: LOG-only smoke test (no money moves)'
create_and_run 'Smoke Test' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Smoke test","config":{"message":"Engine smoke test — no money moved"}}],"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["SBC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

# ── Test 2: $1 USDC internal transfer (EVM Base → Solana) ────────────────────
echo '▸ Test 2: $0.01 SBC internal transfer (Solana Devnet → EVM Base Sepolia custodial)'
create_and_run '$0.01 Internal Transfer' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"log-pre","type":"noop.log","label":"Pre-transfer check","config":{"message":"Initiating 0.01 SBC transfer: Solana custodial (Devnet) to EVM custodial (Base Sepolia)"}},{"id":"xfer","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Internal 0.01 transfer","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"log-post","type":"noop.log","label":"Transfer submitted","config":{"message":"Transfer submitted to Brale — check run events for transfer ID and status"}}],"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["SBC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

# ── Test 3: Condition-gated transfer ─────────────────────────────────────────
echo '▸ Test 3: Condition gate — IF amount >= 1 → transfer (tests guardrails + conditions)'
create_and_run 'Condition-Gated Transfer' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"check","type":"condition","label":"Amount >= 1","config":{"field":"amount","operator":"gte","value":"1.00"}},{"id":"xfer","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Conditional 0.01 transfer","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"log-done","type":"noop.log","label":"Done","config":{"message":"Condition-gated transfer completed"}}],"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["SBC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}}}' \
  '{"triggerPayload":{"amount":"5.00"}}' \
  "succeeded"

# ── Test 4: Condition blocks transfer (halts, no money moves) ────────────────
echo '▸ Test 4: Condition blocks transfer — amount too low (no money moves)'
create_and_run 'Condition Blocks Transfer' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"check","type":"condition","label":"Amount >= 100","config":{"field":"amount","operator":"gte","value":"100.00"}},{"id":"xfer","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Should NOT execute","config":{"sourceWalletId":"'"$EVM_W"'","destinationWalletId":"'"$SOL_W"'","sourceTransferType":"base_sepolia","sourceValueType":"SBC","destTransferType":"solana_devnet","destValueType":"SBC","amount":{"value":"1.00","currency":"USD"}},"onFailure":"stop"}],"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["SBC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}}}' \
  '{"triggerPayload":{"amount":"5.00"}}' \
  "succeeded"

# ── Test 5: Return transfer — Solana → EVM Base (round-trip the $1 back) ─────
echo '▸ Test 5: Full pipeline — LOG → WAIT → IF → TRANSFER → LOG'
create_and_run 'Full Pipeline Test' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Pipeline start","config":{"message":"Full pipeline test: LOG, WAIT, IF, TRANSFER, LOG"}},{"id":"s2","type":"wait","label":"Brief pause","config":{"duration":"1s"}},{"id":"s3","type":"condition","label":"Amount > 0","config":{"field":"amount","operator":"gt","value":"0"}},{"id":"s4","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Pipeline transfer","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"s5","type":"noop.log","label":"Pipeline complete","config":{"message":"Full pipeline executed successfully"}}],"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["SBC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}}}' \
  '{"triggerPayload":{"amount":"5.00"}}' \
  "succeeded"

echo ""
echo "═══════════════════════════════════════════════════════════════════"
echo "  TEST RESULTS: $PASS passed, $FAIL failed"
echo "═══════════════════════════════════════════════════════════════════"
for r in "${RESULTS[@]}"; do
  echo "  $r"
done
echo ""
echo "  Note: Brale transfers are async. Check the Brale dashboard to"
echo "  confirm transfers completed. Test 5 (return) may need to be"
echo "  re-run once the initial transfers settle."
echo "═══════════════════════════════════════════════════════════════════"
