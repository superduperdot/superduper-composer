/**
 * Brale API coverage data — canonical value_type and transfer_type identifiers.
 * Source: https://docs.brale.xyz/coverage/transfer-types and value-types
 *
 * These are used in the Composer UI dropdowns and validated before engine execution.
 */

export interface TransferTypeOption {
  id: string;
  name: string;
  category: "onchain" | "offchain" | "testnet";
}

export interface ValueTypeOption {
  id: string;
  name: string;
  currency: string;
  issuer?: string;
  supportedTransferTypes?: string[];
}

export const TRANSFER_TYPES: TransferTypeOption[] = [
  // Onchain mainnet
  { id: "algorand", name: "Algorand", category: "onchain" },
  { id: "arbitrum", name: "Arbitrum", category: "onchain" },
  { id: "avalanche", name: "Avalanche", category: "onchain" },
  { id: "base", name: "Base", category: "onchain" },
  { id: "canton", name: "Canton", category: "onchain" },
  { id: "celo", name: "Celo", category: "onchain" },
  { id: "classic", name: "Ethereum Classic", category: "onchain" },
  { id: "coreum", name: "Coreum", category: "onchain" },
  { id: "ethereum", name: "Ethereum", category: "onchain" },
  { id: "hedera", name: "Hedera", category: "onchain" },
  { id: "kusama", name: "Polkadot / Kusama", category: "onchain" },
  { id: "monad", name: "Monad", category: "onchain" },
  { id: "optimism", name: "Optimism", category: "onchain" },
  { id: "polygon", name: "Polygon", category: "onchain" },
  { id: "pulsechain", name: "PulseChain", category: "onchain" },
  { id: "radius", name: "Radius", category: "onchain" },
  { id: "solana", name: "Solana", category: "onchain" },
  { id: "spark", name: "Spark", category: "onchain" },
  { id: "starknet", name: "Starknet", category: "onchain" },
  { id: "stellar", name: "Stellar", category: "onchain" },
  { id: "tempo", name: "Tempo", category: "onchain" },
  { id: "tron", name: "Tron", category: "onchain" },
  { id: "vechain", name: "VeChain", category: "onchain" },
  { id: "worldchain", name: "Worldchain", category: "onchain" },
  { id: "xion", name: "Xion", category: "onchain" },
  { id: "xrp_ledger", name: "XRP Ledger", category: "onchain" },
  // Offchain
  { id: "wire", name: "Wire Transfer", category: "offchain" },
  { id: "ach_debit", name: "ACH Debit", category: "offchain" },
  { id: "ach_credit", name: "ACH Credit", category: "offchain" },
  { id: "same_day_ach_credit", name: "Same Day ACH Credit", category: "offchain" },
  { id: "rtp_credit", name: "RTP Credit", category: "offchain" },
  // Testnet
  { id: "amoy", name: "Polygon Amoy Testnet", category: "testnet" },
  { id: "base_sepolia", name: "Base Sepolia Testnet", category: "testnet" },
  { id: "canton_testnet", name: "Canton Testnet", category: "testnet" },
  { id: "monad_testnet", name: "Monad Testnet", category: "testnet" },
  { id: "pulsechain_testnet", name: "PulseChain Testnet", category: "testnet" },
  { id: "radius_testnet", name: "Radius Testnet", category: "testnet" },
  { id: "sepolia", name: "Ethereum Sepolia Testnet", category: "testnet" },
  { id: "solana_devnet", name: "Solana Devnet", category: "testnet" },
  { id: "starknet_testnet", name: "Starknet Testnet", category: "testnet" },
  { id: "tempo_testnet", name: "Tempo Testnet", category: "testnet" },
  { id: "tron_testnet", name: "Tron Testnet", category: "testnet" },
  { id: "worldchain_testnet", name: "Worldchain Sepolia Testnet", category: "testnet" },
  { id: "xion_testnet", name: "Xion Testnet", category: "testnet" },
];

export const VALUE_TYPES: ValueTypeOption[] = [
  // Offchain
  { id: "USD", name: "US Dollar", currency: "USD" },
  // Major stablecoins
  { id: "USDC", name: "USD Coin", currency: "USD", issuer: "Circle", supportedTransferTypes: ["arbitrum", "avalanche", "base", "celo", "ethereum", "hedera", "optimism", "polygon", "solana"] },
  { id: "USDT", name: "Tether USD", currency: "USD", issuer: "Tether", supportedTransferTypes: ["tron"] },
  { id: "RLUSD", name: "Ripple USD", currency: "USD", issuer: "Ripple", supportedTransferTypes: ["xrp_ledger", "ethereum"] },
  { id: "PYUSD", name: "PayPal USD", currency: "USD", issuer: "Paxos", supportedTransferTypes: ["ethereum"] },
  { id: "USDP", name: "Pax Dollar", currency: "USD", issuer: "Paxos" },
  // Brale-issued
  { id: "SBC", name: "Stablecoin (Brale)", currency: "USD", issuer: "Brale" },
  { id: "USDGLO", name: "Glo Dollar", currency: "USD", issuer: "Brale" },
  { id: "CFUSD", name: "Coinflow USD", currency: "USD", issuer: "Brale" },
  { id: "MXNe", name: "Real MXN", currency: "MXN", issuer: "Brale" },
  { id: "CSC", name: "Canton Stable Coin", currency: "USD", issuer: "Brale" },
  { id: "dUSD", name: "Decent Dollar", currency: "USD", issuer: "Brale" },
  { id: "hodl", name: "HodlUSD", currency: "USD", issuer: "Brale" },
  { id: "pUSD", name: "Purple USD", currency: "USD", issuer: "Brale" },
  { id: "rUSD", name: "Rain USD", currency: "USD", issuer: "Brale" },
  { id: "USD+", name: "Perena USD+", currency: "USD", issuer: "Brale" },
];

export function getTransferTypesByCategory(category: "onchain" | "offchain" | "testnet"): TransferTypeOption[] {
  return TRANSFER_TYPES.filter((t) => t.category === category);
}

/**
 * Filter transfer types by Brale environment.
 * - "testnet" → only testnet chains + offchain rails
 * - "mainnet" (or anything else) → only mainnet onchain + offchain rails
 */
export function getTransferTypesForEnvironment(environment: string | undefined): TransferTypeOption[] {
  if (environment === "testnet") {
    return TRANSFER_TYPES.filter((t) => t.category === "testnet" || t.category === "offchain");
  }
  return TRANSFER_TYPES.filter((t) => t.category === "onchain" || t.category === "offchain");
}

export function isOffchainTransferType(transferType: string): boolean {
  return ["wire", "ach_debit", "ach_credit", "same_day_ach_credit", "rtp_credit"].includes(transferType);
}

export function getValueTypesForTransferType(transferType: string): ValueTypeOption[] {
  if (isOffchainTransferType(transferType)) {
    return VALUE_TYPES.filter((v) => v.id === "USD");
  }
  return VALUE_TYPES.filter((v) => {
    if (v.id === "USD") return false;
    if (!v.supportedTransferTypes) return true;
    return v.supportedTransferTypes.includes(transferType);
  });
}
