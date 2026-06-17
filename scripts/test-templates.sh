#!/usr/bin/env bash
set -euo pipefail

BASE="http://localhost:3001"
COOKIE=$(cd /Users/bpmilne/superduper-composer && npx wrangler d1 execute composer-db --local --command "SELECT token FROM sessions ORDER BY created_at DESC LIMIT 1;" --json 2>/dev/null | python3 -c "import sys,json; r=json.load(sys.stdin); print(r[0]['results'][0]['token'])")

# Real testnet IDs
CONN="a54865127f1e15f0d7b5ad32bcf0a2e7"
SOL_W="51d4b552069f513a694a40db3ca9f7c9"       # internal Solana  (solana_devnet)
EVM_W="81e549dfbab26ebf88f38e0dcfe46b47"       # internal EVM     (base_sepolia, sepolia, etc.)
EXT_SOL="7fa0445590b0320d61f47200cb2a96d7"     # external Solana
EXT_BASE="97adea67f10c76bb6c1843e03da6237a"    # external Base Sepolia

PASS=0
FAIL=0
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

  local STATUS RUN_ID
  STATUS=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('status','unknown'))")
  RUN_ID=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('runId','?'))")

  if [ "$STATUS" = "$EXPECT" ]; then
    echo "  ✅ PASS — status=$STATUS (run=${RUN_ID:0:12}...)"
    PASS=$((PASS + 1))
    RESULTS+=("✅ $NAME")
  else
    local ERR
    ERR=$(echo "$RESULT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('error','')[:100])" 2>/dev/null || echo "")
    echo "  ❌ FAIL — expected=$EXPECT got=$STATUS"
    echo "     $ERR"
    FAIL=$((FAIL + 1))
    RESULTS+=("❌ $NAME — expected=$EXPECT got=$STATUS")
  fi

  # Show key events
  cd /Users/bpmilne/superduper-composer
  npx wrangler d1 execute composer-db --local --command "SELECT event_type, message FROM workflow_run_events WHERE run_id='$RUN_ID' ORDER BY created_at;" --json 2>/dev/null | python3 -c "
import sys,json
data = json.load(sys.stdin)
events = data[0]['results']
interesting = [e for e in events if any(k in e['event_type'] for k in ['api_call','completed','failed','halted','detail','resolve','warn','log','error'])]
print(f'     {len(events)} total events, {len(interesting)} key events:')
for r in interesting[-12:]:
    et = r['event_type']
    msg = r['message'][:110]
    if 'api_call' in et: icon = '📡'
    elif 'resolve' in et: icon = '🔗'
    elif 'failed' in et: icon = '❌'
    elif 'halted' in et: icon = '⏸️'
    elif 'completed' in et and 'run' in et: icon = '🏁'
    elif 'completed' in et: icon = '✅'
    elif 'warn' in et: icon = '⚠️'
    elif 'log' in et: icon = '📜'
    elif 'error' in et: icon = '💥'
    else: icon = '📋'
    print(f'     {icon} {msg}')
" 2>/dev/null
  echo ""
}

echo "═══════════════════════════════════════════════════════════════════"
echo "  SUPER DUPER COMPOSER — TEMPLATE TEST SUITE"
echo "  Testing all 11 engine templates with real testnet data"
echo "═══════════════════════════════════════════════════════════════════"
echo ""

# ──────────────────────────────────────────────────────────────────────
# Template 1: Auto Payout
# Pattern: wallet receives → bank payout
# Since we have no bank account, we test with transfer instead
# ──────────────────────────────────────────────────────────────────────
echo "▸ T1: Auto Payout (wallet received → transfer to external)"
create_and_run "TPL: Auto Payout" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"wallet.received_funds\",\"walletId\":\"$SOL_W\"},\"steps\":[{\"id\":\"payout\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Send to destination\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"5.00\",\"value_type\":\"SBC\",\"transfer_type\":\"solana_devnet\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 2: Auto Swap
# Pattern: wallet received → swap value types on same chain
# Using cross-chain (Solana→Base Sep) as a real swap
# ──────────────────────────────────────────────────────────────────────
echo "▸ T2: Auto Swap (receive SBC on Solana → swap to Base Sepolia)"
create_and_run "TPL: Auto Swap" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"wallet.received_funds\",\"walletId\":\"$SOL_W\"},\"steps\":[{\"id\":\"swap\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Swap SBC cross-chain\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"2.00\",\"value_type\":\"SBC\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 3: Swap and Payout
# Pattern: swap → then payout (2 sequential API calls)
# ──────────────────────────────────────────────────────────────────────
echo "▸ T3: Swap and Payout (swap Solana→Base Sep, then send to external)"
create_and_run "TPL: Swap and Payout" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"wallet.received_funds\",\"walletId\":\"$SOL_W\"},\"steps\":[{\"id\":\"swap\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Swap SBC to Base Sep\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}},{\"id\":\"payout\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Pay out on Base Sep\",\"config\":{\"sourceWalletId\":\"$EVM_W\",\"destinationWalletId\":\"$EXT_BASE\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"3.00\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 4: Split Settlement
# Pattern: split incoming funds across 2 destinations
# ──────────────────────────────────────────────────────────────────────
echo "▸ T4: Split Settlement (70% to EXT_SOL, 30% to EXT_BASE)"
create_and_run "TPL: Split Settlement" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"wallet.received_funds\",\"walletId\":\"$SOL_W\"},\"steps\":[{\"id\":\"split\",\"type\":\"split\",\"connectionId\":\"$CONN\",\"label\":\"Split 70/30\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"splits\":[{\"percentage\":70,\"destinationWalletId\":\"$EXT_SOL\",\"label\":\"Operating (70%)\"},{\"percentage\":30,\"destinationWalletId\":\"$EXT_BASE\",\"label\":\"Reserve (30%)\"}]}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"1.00\",\"sourceTransferType\":\"solana_devnet\",\"sourceValueType\":\"SBC\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 5: Delayed Payout
# Pattern: wait → then transfer
# ──────────────────────────────────────────────────────────────────────
echo "▸ T5: Delayed Payout (wait 2s → transfer)"
create_and_run "TPL: Delayed Payout" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"wallet.received_funds\",\"walletId\":\"$SOL_W\"},\"steps\":[{\"id\":\"wait\",\"type\":\"wait\",\"label\":\"Wait period\",\"config\":{\"duration\":\"2s\"}},{\"id\":\"payout\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Delayed send\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"2.00\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 6: Treasury Sweep
# Pattern: condition → transfer (only sweep if balance > threshold)
# ──────────────────────────────────────────────────────────────────────
echo "▸ T6a: Treasury Sweep — balance above threshold (should transfer)"
create_and_run "TPL: Treasury Sweep (pass)" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"check\",\"type\":\"condition\",\"label\":\"Balance > 0.50\",\"config\":{\"field\":\"balance\",\"operator\":\"gt\",\"value\":\"0.50\"}},{\"id\":\"sweep\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Sweep to treasury\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"balance\":\"10.00\"}}" \
  "succeeded"

echo "▸ T6b: Treasury Sweep — balance below threshold (should halt)"
create_and_run "TPL: Treasury Sweep (fail)" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"check\",\"type\":\"condition\",\"label\":\"Balance > 100\",\"config\":{\"field\":\"balance\",\"operator\":\"gt\",\"value\":\"100.00\"}},{\"id\":\"sweep\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Sweep to treasury\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"balance\":\"5.00\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 7: Approval Payout
# Pattern: condition → approval → transfer
# Approval step returns {skipped} in test mode
# ──────────────────────────────────────────────────────────────────────
echo "▸ T7: Approval Payout (condition pass → approval skip → transfer)"
create_and_run "TPL: Approval Payout" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"wallet.received_funds\",\"walletId\":\"$SOL_W\"},\"steps\":[{\"id\":\"check\",\"type\":\"condition\",\"label\":\"Amount > 1\",\"config\":{\"field\":\"amount\",\"operator\":\"gt\",\"value\":\"1.00\"}},{\"id\":\"approve\",\"type\":\"approval\",\"label\":\"Require approval\",\"config\":{\"message\":\"Large payout needs approval\",\"timeout\":\"4h\"}},{\"id\":\"send\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Execute payout\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"5.00\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 8: Timed Payment
# Pattern: single scheduled transfer
# ──────────────────────────────────────────────────────────────────────
echo "▸ T8: Timed Payment (scheduled single transfer)"
create_and_run "TPL: Timed Payment" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"transfer\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Scheduled transfer\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 9: Webhook-to-Payment
# Pattern: log → transfer (webhook triggers it)
# ──────────────────────────────────────────────────────────────────────
echo "▸ T9: Webhook-to-Payment (log + transfer)"
create_and_run "TPL: Webhook-to-Payment" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"webhook.received\"},\"steps\":[{\"id\":\"log\",\"type\":\"noop.log\",\"label\":\"Log webhook\",\"config\":{\"message\":\"External webhook received, processing payment\"}},{\"id\":\"transfer\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Execute payment\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EXT_SOL\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"solana_devnet\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"webhook_source\":\"stripe\",\"event\":\"invoice.paid\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 10: Fiat Deposit Auto-Mint
# Pattern: log → cross-type transfer (fiat → token)
# ──────────────────────────────────────────────────────────────────────
echo "▸ T10: Fiat Deposit Auto-Mint (log + cross-chain transfer)"
create_and_run "TPL: Fiat Auto-Mint" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"deposit.fiat_received\"},\"steps\":[{\"id\":\"log\",\"type\":\"noop.log\",\"label\":\"Log fiat deposit\",\"config\":{\"message\":\"Fiat deposit received — minting SBC on Base Sepolia\"}},{\"id\":\"mint\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Mint stablecoins\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"fiat_amount\":\"100.00\",\"currency\":\"USD\"}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# Template 11: Cross-Connection Sweep
# Pattern: withdraw from source → deposit to destination (2 transfers)
# Using same connection since we only have one, but different chains
# ──────────────────────────────────────────────────────────────────────
echo "▸ T11: Cross-Connection Sweep (2 sequential transfers)"
create_and_run "TPL: Cross-Connection Sweep" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"manual.run\"},\"steps\":[{\"id\":\"withdraw\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Withdraw from Solana\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}},{\"id\":\"deposit\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Deposit to Base Sep external\",\"config\":{\"sourceWalletId\":\"$EVM_W\",\"destinationWalletId\":\"$EXT_BASE\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{}}" \
  "succeeded"

# ──────────────────────────────────────────────────────────────────────
# BONUS: Full complex template combining many patterns
# WHEN → LOG → IF → WAIT → SWAP → IF → SEND → LOG
# ──────────────────────────────────────────────────────────────────────
echo "▸ BONUS: Complex multi-pattern (WHEN→LOG→IF→WAIT→SWAP→IF→SEND→LOG)"
create_and_run "TPL: Complex Multi-Pattern" \
  "{\"definition\":{\"version\":1,\"trigger\":{\"type\":\"wallet.received_funds\",\"walletId\":\"$SOL_W\"},\"steps\":[{\"id\":\"s0\",\"type\":\"when\",\"label\":\"Trigger\",\"config\":{}},{\"id\":\"s1\",\"type\":\"noop.log\",\"label\":\"Log receipt\",\"config\":{\"message\":\"Incoming SBC deposit — starting complex pipeline\"}},{\"id\":\"s2\",\"type\":\"condition\",\"label\":\"Min amount\",\"config\":{\"field\":\"amount\",\"operator\":\"gte\",\"value\":\"0.50\"}},{\"id\":\"s3\",\"type\":\"wait\",\"label\":\"Brief hold\",\"config\":{\"duration\":\"1s\"}},{\"id\":\"s4\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Swap to Base Sep\",\"config\":{\"sourceWalletId\":\"$SOL_W\",\"destinationWalletId\":\"$EVM_W\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"solana_devnet\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}},{\"id\":\"s5\",\"type\":\"condition\",\"label\":\"Second gate\",\"config\":{\"field\":\"amount\",\"operator\":\"gt\",\"value\":\"0\"}},{\"id\":\"s6\",\"type\":\"brale.transfer\",\"connectionId\":\"$CONN\",\"label\":\"Send external\",\"config\":{\"sourceWalletId\":\"$EVM_W\",\"destinationWalletId\":\"$EXT_BASE\",\"sourceValueType\":\"SBC\",\"sourceTransferType\":\"base_sepolia\",\"destValueType\":\"SBC\",\"destTransferType\":\"base_sepolia\",\"amount\":{\"value\":\"0.05\",\"currency\":\"USD\"}}},{\"id\":\"s7\",\"type\":\"noop.log\",\"label\":\"Done\",\"config\":{\"message\":\"Complex pipeline completed\"}}],\"guardrails\":{}}}" \
  "{\"triggerPayload\":{\"amount\":\"5.00\",\"value_type\":\"SBC\"}}" \
  "succeeded"

echo ""
echo "═══════════════════════════════════════════════════════════════════"
echo "  TEMPLATE TEST RESULTS: $PASS passed, $FAIL failed"
echo "═══════════════════════════════════════════════════════════════════"
for r in "${RESULTS[@]}"; do
  echo "  $r"
done
echo "═══════════════════════════════════════════════════════════════════"
