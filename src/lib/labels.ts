/**
 * Value Layer display formatting.
 * Formats transfers using the grammar: ValueType TransferType Amount
 */

const CHAIN_LABELS: Record<string, string> = {
  solana: "Solana",
  base: "Base",
  ethereum: "Ethereum",
  polygon: "Polygon",
  avalanche: "Avalanche",
  arbitrum: "Arbitrum",
  optimism: "Optimism",
  stellar: "Stellar",
  algorand: "Algorand",
  celo: "Celo",
  bnb: "BNB",
  canton: "Canton",
  starknet: "Starknet",
  viction: "Viction",
  tempo: "Tempo",
  radius: "Radius",
  monad: "Monad",
  pulsechain: "PulseChain",
  wire: "Wire",
  ach_credit: "ACH",
  ach_debit: "ACH Debit",
  rtp_credit: "RTP",
  same_day_ach_credit: "Same-Day ACH",
};

const VALUE_TYPE_LABELS: Record<string, string> = {
  USD: "USD",
  USDC: "USDC",
  SBC: "SBC",
  USDT: "USDT",
  RLUSD: "RLUSD",
  PYUSD: "PYUSD",
  ETH: "ETH",
  SOL: "SOL",
};

export function formatTransferType(transferType: string): string {
  return CHAIN_LABELS[transferType] || transferType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatValueType(valueType: string): string {
  return VALUE_TYPE_LABELS[valueType] || valueType.toUpperCase();
}

export function formatTransferLeg(valueType: string, transferType: string, amount?: string): string {
  const vt = formatValueType(valueType);
  const tt = formatTransferType(transferType);
  if (amount) {
    return `${amount} ${vt} ${tt}`;
  }
  return `${vt} ${tt}`;
}

export function formatTransferRoute(
  sourceValueType: string,
  sourceTransferType: string,
  destValueType: string,
  destTransferType: string,
): string {
  const source = `${formatValueType(sourceValueType)} ${formatTransferType(sourceTransferType)}`;
  const dest = `${formatValueType(destValueType)} ${formatTransferType(destTransferType)}`;
  return `${source} \u2192 ${dest}`;
}
