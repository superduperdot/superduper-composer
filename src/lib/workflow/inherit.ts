/**
 * Step inheritance: computes what config a step should auto-inherit from
 * upstream steps in the workflow. This is the core "IFTTT magic" — when
 * a trigger watches a wallet for funds, downstream steps automatically
 * know the connection, source wallet, chain, and value type.
 *
 * Rules:
 * 1. connectionId flows from the first step that sets one (usually the trigger)
 * 2. sourceWalletId flows from the trigger's walletId, or from the previous
 *    action step's destinationWalletId (funds move A→B, then B is the next source)
 * 3. transferType (chain) is inferred from the source wallet's chain
 * 4. valueType is inferred from the trigger's filter, or the previous step's
 *    output value type (e.g. a swap's toValueType becomes the next step's valueType)
 * 5. Pass-through steps (IF, WAIT, APPROVE, LOG, NOTIFY) don't change the
 *    flowing context — they pass everything through
 */

import type { MockStep } from "@/lib/mock-data";

export interface InheritedFields {
  connectionId?: string;
  connectionLabel?: string;
  sourceWalletId?: string;
  sourceWalletLabel?: string;
  transferType?: string;
  valueType?: string;
  inheritedFrom?: string;
}

interface WalletLookup {
  id: string;
  name: string;
  chain: string;
  connectionId?: string;
  transferTypes?: string[];
}

const PASS_THROUGH_TYPES = new Set(["IF", "WAIT", "APPROVE", "LOG", "NOTIFY"]);
const ACTION_TYPES = new Set(["SEND", "SWAP", "SPLIT"]);

export function computeInheritedFields(
  steps: MockStep[],
  stepIndex: number,
  wallets: WalletLookup[],
): InheritedFields {
  if (stepIndex <= 0) return {};

  const currentStep = steps[stepIndex];
  if (!currentStep) return {};

  if (!ACTION_TYPES.has(currentStep.type)) return {};

  const inherited: InheritedFields = {};

  for (let i = stepIndex - 1; i >= 0; i--) {
    const upstream = steps[i];
    if (!upstream) continue;

    if (upstream.type === "WHEN") {
      const triggerType = upstream.config.triggerType as string;

      if (!inherited.connectionId && upstream.config.connectionId) {
        inherited.connectionId = upstream.config.connectionId as string;
        inherited.connectionLabel = `from trigger`;
      }

      if (triggerType === "wallet_received" && upstream.config.walletId) {
        if (!inherited.sourceWalletId) {
          inherited.sourceWalletId = upstream.config.walletId as string;
          inherited.sourceWalletLabel = `wallet that received funds`;

          const wallet = wallets.find((w) => w.id === upstream.config.walletId);
          if (wallet) {
            if (!inherited.transferType) {
              inherited.transferType = wallet.transferTypes?.[0] ?? wallet.chain;
            }
          }
        }

        if (!inherited.valueType && upstream.config.filterValueType) {
          inherited.valueType = upstream.config.filterValueType as string;
        }
      }

      inherited.inheritedFrom = upstream.label || "Trigger";
      break;
    }

    if (PASS_THROUGH_TYPES.has(upstream.type)) {
      continue;
    }

    if (ACTION_TYPES.has(upstream.type)) {
      if (!inherited.connectionId && upstream.config.connectionId) {
        inherited.connectionId = upstream.config.connectionId as string;
        inherited.connectionLabel = `from "${upstream.label}"`;
      }

      if (upstream.type === "SEND") {
        const destType = (upstream.config.destinationType as string) ?? "wallet";
        if (destType === "wallet" && upstream.config.destinationWalletId) {
          if (!inherited.sourceWalletId) {
            inherited.sourceWalletId = upstream.config.destinationWalletId as string;
            inherited.sourceWalletLabel = `destination of "${upstream.label}"`;

            const wallet = wallets.find((w) => w.id === upstream.config.destinationWalletId);
            if (wallet && !inherited.transferType) {
              inherited.transferType = wallet.transferTypes?.[0] ?? wallet.chain;
            }
          }
        }

        if (!inherited.valueType) {
          inherited.valueType = (upstream.config.destValueType as string) || (upstream.config.valueType as string);
        }
      }

      if (upstream.type === "SWAP") {
        if (!inherited.sourceWalletId && upstream.config.sourceWalletId) {
          inherited.sourceWalletId = upstream.config.sourceWalletId as string;
          inherited.sourceWalletLabel = `same wallet as "${upstream.label}"`;
        }

        if (!inherited.valueType && upstream.config.toValueType) {
          inherited.valueType = upstream.config.toValueType as string;
        }
        if (!inherited.transferType && upstream.config.toTransferType) {
          inherited.transferType = upstream.config.toTransferType as string;
        } else if (!inherited.transferType && upstream.config.transferType) {
          inherited.transferType = upstream.config.transferType as string;
        }
      }

      inherited.inheritedFrom = upstream.label || upstream.type;
      break;
    }
  }

  return inherited;
}
