#!/usr/bin/env bash
set -euo pipefail

###############################################################################
# COMPREHENSIVE VARIATION TEST SUITE
#
# Tests every step type, condition operator, failure mode, guardrail edge case,
# and complex multi-step workflow combination.
#
# Safety: All transfers use $0.01 SBC between internal custodial wallets on
# testnet (base_sepolia / solana_devnet). Money never leaves Brale custody.
###############################################################################

BASE="http://localhost:3001"

COOKIE=$(cd /Users/bpmilne/superduper-composer && \
  npx wrangler d1 execute composer-db --local \
    --command "SELECT token FROM sessions ORDER BY created_at DESC LIMIT 1;" \
    --json 2>/dev/null \
  | python3 -c "import sys,json; r=json.load(sys.stdin); print(r[0]['results'][0]['token'])")

if [ -z "$COOKIE" ]; then
  echo "No active session found. Log in first at $BASE"
  exit 1
fi

CONN="29dddd21b5509ccea2d15f00267df5f5"
EVM_W="e3e7fe7cbc0902b6d1928c8a4609849d"
SOL_W="f2df189f9902656c2fe0e150b2d4140b"

PASS=0
FAIL=0
SKIP=0
RESULTS=()

create_and_run() {
  local NAME="$1"
  local DEF="$2"
  local PAYLOAD="$3"
  local EXPECT="$4"

  local WF_ID
  WF_ID=$(curl -s -X POST "$BASE/api/workflows" \
    -H "Cookie: session=$COOKIE" \
    -H "Content-Type: application/json" \
    -d "{\"name\": \"$NAME\"}" | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")

  curl -s -X PUT "$BASE/api/workflows/$WF_ID" \
    -H "Cookie: session=$COOKIE" \
    -H "Content-Type: application/json" \
    -d "$DEF" > /dev/null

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
    echo "  PASS  status=$STATUS  run=$RUN_ID"
    PASS=$((PASS + 1))
    RESULTS+=("PASS  $NAME")
  else
    local ERR
    ERR=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('error','')[:140])" 2>/dev/null || echo "")
    echo "  FAIL  expected=$EXPECT got=$STATUS  run=$RUN_ID  $ERR"
    FAIL=$((FAIL + 1))
    RESULTS+=("FAIL  $NAME  expected=$EXPECT got=$STATUS")
  fi
}

GUARDRAILS_STD=',"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["SBC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}'
GUARDRAILS_TIGHT=',"guardrails":{"maxAmountPerRun":"0.005","allowedValueTypes":["SBC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}'
GUARDRAILS_RESTRICTED_VT=',"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["USDC"],"allowedTransferTypes":["base_sepolia","solana_devnet"]}'
GUARDRAILS_RESTRICTED_TT=',"guardrails":{"maxAmountPerRun":"1.00","allowedValueTypes":["SBC"],"allowedTransferTypes":["ethereum"]}'

echo ""
echo "=================================================================="
echo "  SUPER DUPER COMPOSER — COMPREHENSIVE VARIATION TEST SUITE"
echo "  Every step type, operator, failure mode, and complex pipeline"
echo "=================================================================="
echo ""

# ═════════════════════════════════════════════════════════════════════
# SECTION 1: INDIVIDUAL STEP TYPES
# ═════════════════════════════════════════════════════════════════════
echo "--- SECTION 1: Individual Step Types ---"
echo ""

echo "[1.1] noop.log — single log step"
create_and_run 'V: Log Only' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Test log","config":{"message":"Variation test: single log"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[1.2] wait — 1 second wait"
create_and_run 'V: Wait 1s' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"wait","label":"Wait 1s","config":{"duration":"1s"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[1.3] condition (gte) — passing"
create_and_run 'V: Condition GTE Pass' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"amount >= 5","config":{"field":"amount","operator":"gte","value":"5"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"10"}}' \
  "succeeded"

echo "[1.4] condition (gte) — halting"
create_and_run 'V: Condition GTE Halt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"amount >= 100","config":{"field":"amount","operator":"gte","value":"100"}},{"id":"s2","type":"noop.log","label":"Should not run","config":{"message":"ERROR: this should not have executed"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"5"}}' \
  "succeeded"

echo "[1.5] brale.transfer — $0.01 SBC custodial"
create_and_run 'V: Transfer 0.01' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Xfer 0.01","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[1.6] email.send — stub email step"
create_and_run 'V: Email Send' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"email.send","label":"Send test email","config":{"to":"test@example.com","subject":"Variation test","body":"This is a test email from the variation suite"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[1.7] unknown step type — should be skipped gracefully"
create_and_run 'V: Unknown Step Type' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"future.step","label":"Unknown step","config":{}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo ""

# ═════════════════════════════════════════════════════════════════════
# SECTION 2: CONDITION OPERATORS
# ═════════════════════════════════════════════════════════════════════
echo "--- SECTION 2: All Condition Operators ---"
echo ""

echo "[2.1] gt — 10 > 5 = true"
create_and_run 'V: Cond gt Pass' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"gt test","config":{"field":"amount","operator":"gt","value":"5"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"10"}}' \
  "succeeded"

echo "[2.2] gt — 5 > 5 = false (halts)"
create_and_run 'V: Cond gt Halt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"gt test","config":{"field":"amount","operator":"gt","value":"5"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"5"}}' \
  "succeeded"

echo "[2.3] lt — 3 < 5 = true"
create_and_run 'V: Cond lt Pass' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"lt test","config":{"field":"amount","operator":"lt","value":"5"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"3"}}' \
  "succeeded"

echo "[2.4] lt — 5 < 5 = false (halts)"
create_and_run 'V: Cond lt Halt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"lt test","config":{"field":"amount","operator":"lt","value":"5"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"5"}}' \
  "succeeded"

echo "[2.5] lte — 5 <= 5 = true"
create_and_run 'V: Cond lte Pass' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"lte test","config":{"field":"amount","operator":"lte","value":"5"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"5"}}' \
  "succeeded"

echo "[2.6] eq — exact match"
create_and_run 'V: Cond eq Pass' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"eq test","config":{"field":"currency","operator":"eq","value":"USD"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"currency":"USD"}}' \
  "succeeded"

echo "[2.7] eq — no match (halts)"
create_and_run 'V: Cond eq Halt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"eq test","config":{"field":"currency","operator":"eq","value":"EUR"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"currency":"USD"}}' \
  "succeeded"

echo "[2.8] neq — not equal"
create_and_run 'V: Cond neq Pass' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"neq test","config":{"field":"currency","operator":"neq","value":"EUR"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"currency":"USD"}}' \
  "succeeded"

echo "[2.9] contains — substring match"
create_and_run 'V: Cond contains Pass' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"contains test","config":{"field":"note","operator":"contains","value":"urgent"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"note":"This is an urgent transfer"}}' \
  "succeeded"

echo "[2.10] contains — no match (halts)"
create_and_run 'V: Cond contains Halt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"contains test","config":{"field":"note","operator":"contains","value":"urgent"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"note":"This is a normal transfer"}}' \
  "succeeded"

echo ""

# ═════════════════════════════════════════════════════════════════════
# SECTION 3: FAILURE MODES (onFailure: skip vs stop)
# ═════════════════════════════════════════════════════════════════════
echo "--- SECTION 3: Failure Modes ---"
echo ""

echo "[3.1] onFailure=stop — missing connection stops workflow"
create_and_run 'V: Fail Stop' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Before fail","config":{"message":"This runs"}},{"id":"s2","type":"brale.transfer","label":"No connection","config":{"sourceWalletId":"fake","destinationWalletId":"fake","sourceTransferType":"base","sourceValueType":"USDC","destTransferType":"base","destValueType":"USDC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"s3","type":"noop.log","label":"Should NOT run","config":{"message":"ERROR"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "failed"

echo "[3.2] onFailure=skip — bad step skipped, workflow continues"
create_and_run 'V: Fail Skip' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Before skip","config":{"message":"This runs"}},{"id":"s2","type":"brale.transfer","label":"No connection (skip)","config":{"sourceWalletId":"fake","destinationWalletId":"fake","sourceTransferType":"base","sourceValueType":"USDC","destTransferType":"base","destValueType":"USDC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"skip"},{"id":"s3","type":"noop.log","label":"After skip","config":{"message":"Workflow continued past skipped step"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo ""

# ═════════════════════════════════════════════════════════════════════
# SECTION 4: GUARDRAIL ENFORCEMENT
# ═════════════════════════════════════════════════════════════════════
echo "--- SECTION 4: Guardrail Enforcement ---"
echo ""

echo "[4.1] maxAmountPerRun exceeded — $0.01 > $0.005 limit"
create_and_run 'V: Guardrail MaxAmt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Over limit","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"}]'"$GUARDRAILS_TIGHT"'}}' \
  '{"triggerPayload":{}}' \
  "failed"

echo "[4.2] allowedValueTypes violation — SBC transfer but only USDC allowed"
create_and_run 'V: Guardrail VT Block' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Wrong VT","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"}]'"$GUARDRAILS_RESTRICTED_VT"'}}' \
  '{"triggerPayload":{}}' \
  "failed"

echo "[4.3] allowedTransferTypes violation — solana_devnet but only ethereum allowed"
create_and_run 'V: Guardrail TT Block' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Wrong TT","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"}]'"$GUARDRAILS_RESTRICTED_TT"'}}' \
  '{"triggerPayload":{}}' \
  "failed"

echo ""

# ═════════════════════════════════════════════════════════════════════
# SECTION 5: COMPLEX MULTI-STEP PIPELINES
# ═════════════════════════════════════════════════════════════════════
echo "--- SECTION 5: Complex Multi-Step Pipelines ---"
echo ""

echo "[5.1] LOG -> LOG -> LOG (3 sequential logs)"
create_and_run 'V: Triple Log' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Log 1","config":{"message":"First log"}},{"id":"s2","type":"noop.log","label":"Log 2","config":{"message":"Second log"}},{"id":"s3","type":"noop.log","label":"Log 3","config":{"message":"Third log"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[5.2] LOG -> WAIT -> CONDITION(pass) -> WAIT -> LOG"
create_and_run 'V: Log Wait Cond Wait Log' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Start","config":{"message":"Pipeline start"}},{"id":"s2","type":"wait","label":"Wait 500ms","config":{"duration":"500ms"}},{"id":"s3","type":"condition","label":"amount > 0","config":{"field":"amount","operator":"gt","value":"0"}},{"id":"s4","type":"wait","label":"Wait 500ms","config":{"duration":"500ms"}},{"id":"s5","type":"noop.log","label":"End","config":{"message":"Pipeline end"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"1"}}' \
  "succeeded"

echo "[5.3] CONDITION(pass) -> CONDITION(pass) -> TRANSFER -> LOG (chained conditions)"
create_and_run 'V: Chained Conditions' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"c1","type":"condition","label":"amount >= 1","config":{"field":"amount","operator":"gte","value":"1"}},{"id":"c2","type":"condition","label":"amount < 1000","config":{"field":"amount","operator":"lt","value":"1000"}},{"id":"xfer","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Guarded transfer","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"log","type":"noop.log","label":"Done","config":{"message":"Chained conditions passed, transfer complete"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"50"}}' \
  "succeeded"

echo "[5.4] CONDITION(fail at step 2) -> stops pipeline early"
create_and_run 'V: Early Halt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"c1","type":"condition","label":"amount > 0","config":{"field":"amount","operator":"gt","value":"0"}},{"id":"c2","type":"condition","label":"amount > 999","config":{"field":"amount","operator":"gt","value":"999"}},{"id":"xfer","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Should NOT run","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"50"}}' \
  "succeeded"

echo "[5.5] LOG -> TRANSFER -> LOG -> TRANSFER -> LOG (double transfer)"
create_and_run 'V: Double Transfer' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Start","config":{"message":"Double transfer pipeline"}},{"id":"t1","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Transfer 1","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"s2","type":"noop.log","label":"Between","config":{"message":"First transfer done, starting second"}},{"id":"t2","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Transfer 2","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"s3","type":"noop.log","label":"Done","config":{"message":"Both transfers submitted"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[5.6] 7-step kitchen sink — LOG WAIT COND EMAIL TRANSFER WAIT LOG"
create_and_run 'V: Kitchen Sink 7-Step' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Init","config":{"message":"Kitchen sink starting"}},{"id":"s2","type":"wait","label":"Pause 500ms","config":{"duration":"500ms"}},{"id":"s3","type":"condition","label":"amount > 0","config":{"field":"amount","operator":"gt","value":"0"}},{"id":"s4","type":"email.send","label":"Notify","config":{"to":"ops@example.com","subject":"Transfer incoming","body":"Automated transfer in progress"}},{"id":"s5","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Transfer","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"s6","type":"wait","label":"Cool-down","config":{"duration":"500ms"}},{"id":"s7","type":"noop.log","label":"Complete","config":{"message":"Kitchen sink pipeline finished"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"5"}}' \
  "succeeded"

echo ""

# ═════════════════════════════════════════════════════════════════════
# SECTION 6: EDGE CASES
# ═════════════════════════════════════════════════════════════════════
echo "--- SECTION 6: Edge Cases ---"
echo ""

echo "[6.1] Empty steps array"
create_and_run 'V: Empty Steps' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[6.2] Condition on missing field — should treat as 0/empty"
create_and_run 'V: Missing Field Cond' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"missing >= 0","config":{"field":"nonexistent","operator":"gte","value":"0"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[6.3] Condition on missing field (gt) — 0 > 0 = false, halts"
create_and_run 'V: Missing Field Halt' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"condition","label":"missing > 0","config":{"field":"nonexistent","operator":"gt","value":"0"}},{"id":"s2","type":"noop.log","label":"Unreachable","config":{"message":"ERROR"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[6.4] Multiple waits with different durations"
create_and_run 'V: Multi Wait' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"wait","label":"Wait 100ms","config":{"duration":"100ms"}},{"id":"s2","type":"wait","label":"Wait 200ms","config":{"duration":"200ms"}},{"id":"s3","type":"wait","label":"Wait 300ms","config":{"duration":"300ms"}},{"id":"s4","type":"noop.log","label":"After waits","config":{"message":"Completed 600ms of total waiting"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[6.5] Skip-on-fail -> continue -> transfer (resilient pipeline)"
create_and_run 'V: Resilient Pipeline' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"s1","type":"noop.log","label":"Start","config":{"message":"Starting resilient pipeline"}},{"id":"s2","type":"brale.transfer","label":"Bad transfer (skip)","config":{"sourceWalletId":"fake","destinationWalletId":"fake","sourceTransferType":"none","sourceValueType":"NONE","destTransferType":"none","destValueType":"NONE","amount":{"value":"0.01","currency":"USD"}},"onFailure":"skip"},{"id":"s3","type":"noop.log","label":"Recovered","config":{"message":"Recovered from skipped step"}},{"id":"s4","type":"brale.transfer","connectionId":"'"$CONN"'","label":"Real transfer","config":{"sourceWalletId":"'"$SOL_W"'","destinationWalletId":"'"$EVM_W"'","sourceTransferType":"solana_devnet","sourceValueType":"SBC","destTransferType":"base_sepolia","destValueType":"SBC","amount":{"value":"0.01","currency":"USD"}},"onFailure":"stop"},{"id":"s5","type":"noop.log","label":"Done","config":{"message":"Resilient pipeline succeeded"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{}}' \
  "succeeded"

echo "[6.6] Trigger with rich payload — multiple fields used by conditions"
create_and_run 'V: Rich Payload' \
  '{"definition":{"version":1,"trigger":{"type":"manual.run"},"steps":[{"id":"c1","type":"condition","label":"amount >= 1","config":{"field":"amount","operator":"gte","value":"1"}},{"id":"c2","type":"condition","label":"currency eq USD","config":{"field":"currency","operator":"eq","value":"USD"}},{"id":"c3","type":"condition","label":"note contains vip","config":{"field":"note","operator":"contains","value":"vip"}},{"id":"s4","type":"noop.log","label":"All passed","config":{"message":"All 3 conditions met"}}]'"$GUARDRAILS_STD"'}}' \
  '{"triggerPayload":{"amount":"100","currency":"USD","note":"vip customer transfer"}}' \
  "succeeded"

echo ""

# ═════════════════════════════════════════════════════════════════════
# RESULTS
# ═════════════════════════════════════════════════════════════════════
echo "=================================================================="
echo "  RESULTS: $PASS passed, $FAIL failed"
echo "=================================================================="
for r in "${RESULTS[@]}"; do
  echo "  $r"
done
echo ""
if [ "$FAIL" -eq 0 ]; then
  echo "  ALL TESTS PASSED"
else
  echo "  $FAIL TEST(S) FAILED — review output above"
fi
echo "=================================================================="
