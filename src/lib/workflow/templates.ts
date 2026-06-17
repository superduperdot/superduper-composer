import type { WorkflowTemplate } from "./types";

export const workflowTemplates: WorkflowTemplate[] = [
  {
    id: "auto-payout",
    name: "Auto Payout",
    description: "Automatically pay out received funds to a bank account",
    category: "payments",
    definition: {
      trigger: { type: "wallet.received_funds", walletId: "{{walletId}}" },
      steps: [
        {
          id: "payout",
          type: "brale.bank_payout",
          connectionId: "{{connectionId}}",
          label: "Send to bank",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            bankAccountId: "{{bankAccountId}}",
            sourceValueType: "{{sourceValueType}}",
            sourceTransferType: "{{sourceTransferType}}",
            transferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "auto-swap",
    name: "Auto Swap",
    description: "Automatically swap received tokens to a different value type",
    category: "treasury",
    definition: {
      trigger: { type: "wallet.received_funds", walletId: "{{walletId}}" },
      steps: [
        {
          id: "swap",
          type: "brale.swap",
          connectionId: "{{connectionId}}",
          label: "Swap tokens",
          config: {
            walletId: "{{walletId}}",
            fromValueType: "{{fromValueType}}",
            toValueType: "{{toValueType}}",
            transferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "swap-and-payout",
    name: "Swap and Payout",
    description: "Swap tokens then pay out to a bank account",
    category: "payments",
    definition: {
      trigger: { type: "wallet.received_funds", walletId: "{{walletId}}" },
      steps: [
        {
          id: "swap",
          type: "brale.swap",
          connectionId: "{{connectionId}}",
          label: "Swap to settlement token",
          config: {
            walletId: "{{walletId}}",
            fromValueType: "{{fromValueType}}",
            toValueType: "{{toValueType}}",
            transferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
        {
          id: "payout",
          type: "brale.bank_payout",
          connectionId: "{{connectionId}}",
          label: "Pay out to bank",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            bankAccountId: "{{bankAccountId}}",
            sourceValueType: "{{toValueType}}",
            sourceTransferType: "{{sourceTransferType}}",
            transferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "split-settlement",
    name: "Split Settlement",
    description: "Split incoming funds across multiple destinations",
    category: "payments",
    definition: {
      trigger: { type: "wallet.received_funds", walletId: "{{walletId}}" },
      steps: [
        {
          id: "split",
          type: "split",
          label: "Split funds",
          config: {
            splits: [
              { percentage: 70, destinationWalletId: "{{destinationA}}", label: "Operating" },
              { percentage: 30, destinationBankAccountId: "{{destinationB}}", label: "Reserve" },
            ],
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "delayed-payout",
    name: "Delayed Payout",
    description: "Wait a configured period before executing a payout",
    category: "payments",
    definition: {
      trigger: { type: "wallet.received_funds", walletId: "{{walletId}}" },
      steps: [
        {
          id: "wait",
          type: "wait",
          label: "Wait period",
          config: { duration: "24h" },
        },
        {
          id: "payout",
          type: "brale.bank_payout",
          connectionId: "{{connectionId}}",
          label: "Pay out to bank",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            bankAccountId: "{{bankAccountId}}",
            sourceValueType: "{{sourceValueType}}",
            sourceTransferType: "{{sourceTransferType}}",
            transferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "treasury-sweep",
    name: "Treasury Sweep",
    description: "Periodically sweep excess balance to a treasury wallet",
    category: "treasury",
    definition: {
      trigger: { type: "schedule.cron", expression: "0 0 * * *" },
      steps: [
        {
          id: "check-balance",
          type: "condition",
          label: "Check if balance exceeds threshold",
          config: {
            field: "trigger.balance",
            operator: "gt",
            value: "{{threshold}}",
          },
        },
        {
          id: "sweep",
          type: "brale.transfer",
          connectionId: "{{connectionId}}",
          label: "Sweep to treasury",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            destinationWalletId: "{{treasuryWalletId}}",
            sourceValueType: "{{valueType}}",
            sourceTransferType: "{{transferType}}",
            destValueType: "{{valueType}}",
            destTransferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: { maxAmountPerDay: "{{maxDaily}}" },
    },
  },
  {
    id: "approval-payout",
    name: "Approval Payout",
    description: "Require human approval before executing a large payout",
    category: "compliance",
    definition: {
      trigger: { type: "wallet.received_funds", walletId: "{{walletId}}" },
      steps: [
        {
          id: "check-amount",
          type: "condition",
          label: "Check if amount exceeds threshold",
          config: {
            field: "trigger.amount",
            operator: "gt",
            value: "{{threshold}}",
          },
        },
        {
          id: "request-approval",
          type: "approval",
          label: "Request approval",
          config: {
            message: "Large payout requires approval",
            timeout: "4h",
            notifyEmail: "{{approverEmail}}",
          },
        },
        {
          id: "payout",
          type: "brale.bank_payout",
          connectionId: "{{connectionId}}",
          label: "Execute payout",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            bankAccountId: "{{bankAccountId}}",
            sourceValueType: "{{sourceValueType}}",
            sourceTransferType: "{{sourceTransferType}}",
            transferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: { maxAmountPerRun: "{{maxPerRun}}" },
    },
  },
  {
    id: "timed-payment",
    name: "Timed Payment",
    description: "Execute a recurring payment on a cron schedule",
    category: "payments",
    definition: {
      trigger: { type: "schedule.cron", expression: "0 9 1 * *" },
      steps: [
        {
          id: "transfer",
          type: "brale.transfer",
          connectionId: "{{connectionId}}",
          label: "Scheduled transfer",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            destinationWalletId: "{{destinationWalletId}}",
            sourceValueType: "{{sourceValueType}}",
            sourceTransferType: "{{sourceTransferType}}",
            destValueType: "{{destValueType}}",
            destTransferType: "{{destTransferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "webhook-to-payment",
    name: "Webhook-to-Payment",
    description: "Receive an external webhook and trigger a payment",
    category: "integrations",
    definition: {
      trigger: { type: "webhook.received", endpointId: "{{endpointId}}" },
      steps: [
        {
          id: "log-event",
          type: "noop.log",
          label: "Log incoming webhook",
          config: { message: "Webhook received, initiating payment" },
        },
        {
          id: "transfer",
          type: "brale.transfer",
          connectionId: "{{connectionId}}",
          label: "Execute payment",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            destinationWalletId: "{{destinationWalletId}}",
            sourceValueType: "{{sourceValueType}}",
            sourceTransferType: "{{sourceTransferType}}",
            destValueType: "{{destValueType}}",
            destTransferType: "{{destTransferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "fiat-deposit-auto-mint",
    name: "Fiat Deposit Auto-Mint",
    description: "When fiat is deposited, automatically mint stablecoins",
    category: "treasury",
    definition: {
      trigger: { type: "deposit.fiat_received", depositAccountId: "{{depositAccountId}}" },
      steps: [
        {
          id: "log",
          type: "noop.log",
          label: "Log deposit received",
          config: { message: "Fiat deposit received, minting tokens" },
        },
        {
          id: "mint-transfer",
          type: "brale.transfer",
          connectionId: "{{connectionId}}",
          label: "Mint stablecoins",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            destinationWalletId: "{{destinationWalletId}}",
            sourceValueType: "{{fiatValueType}}",
            sourceTransferType: "{{fiatTransferType}}",
            destValueType: "{{tokenValueType}}",
            destTransferType: "{{tokenTransferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: {},
    },
  },
  {
    id: "cross-connection-sweep",
    name: "Cross-Connection Sweep",
    description: "Move funds between wallets across different Brale connections",
    category: "treasury",
    definition: {
      trigger: { type: "schedule.cron", expression: "0 */6 * * *" },
      steps: [
        {
          id: "withdraw",
          type: "brale.transfer",
          connectionId: "{{sourceConnectionId}}",
          label: "Withdraw from source",
          config: {
            sourceWalletId: "{{sourceWalletId}}",
            destinationWalletId: "{{intermediateWalletId}}",
            sourceValueType: "{{valueType}}",
            sourceTransferType: "{{transferType}}",
            destValueType: "{{valueType}}",
            destTransferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
        {
          id: "deposit",
          type: "brale.transfer",
          connectionId: "{{destConnectionId}}",
          label: "Deposit to destination",
          config: {
            sourceWalletId: "{{intermediateWalletId}}",
            destinationWalletId: "{{destinationWalletId}}",
            sourceValueType: "{{valueType}}",
            sourceTransferType: "{{transferType}}",
            destValueType: "{{valueType}}",
            destTransferType: "{{transferType}}",
            amount: { value: "{{amount}}", currency: "USD" },
          },
        },
      ],
      guardrails: { maxAmountPerRun: "{{maxPerRun}}" },
    },
  },
];
