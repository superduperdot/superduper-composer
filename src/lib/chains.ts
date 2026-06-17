export type ChainEcosystem = "evm" | "solana" | "cosmos" | "stellar" | "move" | "substrate" | "other" | "offchain";

export interface ChainMeta {
  name: string;
  ticker: string;
  color: string;
  ecosystem: ChainEcosystem;
  explorerUrl?: string;
}

export const ECOSYSTEM_LABELS: Record<ChainEcosystem, string> = {
  evm: "EVM Chains",
  solana: "Solana",
  cosmos: "Cosmos / App Chains",
  stellar: "Stellar",
  move: "Move Chains",
  substrate: "Substrate / Polkadot",
  other: "Other",
  offchain: "Fiat Rails",
};

export const ECOSYSTEM_ORDER: ChainEcosystem[] = ["evm", "solana", "stellar", "cosmos", "substrate", "move", "other", "offchain"];

export const CHAINS: Record<string, ChainMeta> = {
  // EVM mainnet
  ethereum: { name: "Ethereum", ticker: "ETH", color: "#627EEA", ecosystem: "evm", explorerUrl: "https://etherscan.io/tx/" },
  arbitrum: { name: "Arbitrum", ticker: "ARB", color: "#28A0F0", ecosystem: "evm", explorerUrl: "https://arbiscan.io/tx/" },
  avalanche: { name: "Avalanche", ticker: "AVAX", color: "#E84142", ecosystem: "evm", explorerUrl: "https://snowtrace.io/tx/" },
  base: { name: "Base", ticker: "BASE", color: "#0052FF", ecosystem: "evm", explorerUrl: "https://basescan.org/tx/" },
  celo: { name: "Celo", ticker: "CELO", color: "#35D07F", ecosystem: "evm" },
  classic: { name: "Ethereum Classic", ticker: "ETC", color: "#3AB83A", ecosystem: "evm" },
  monad: { name: "Monad", ticker: "MON", color: "#7C3AED", ecosystem: "evm" },
  optimism: { name: "Optimism", ticker: "OP", color: "#FF0420", ecosystem: "evm", explorerUrl: "https://optimistic.etherscan.io/tx/" },
  polygon: { name: "Polygon", ticker: "MATIC", color: "#8247E5", ecosystem: "evm", explorerUrl: "https://polygonscan.com/tx/" },
  pulsechain: { name: "PulseChain", ticker: "PLS", color: "#3B82F6", ecosystem: "evm" },
  worldchain: { name: "Worldchain", ticker: "WLD", color: "#000000", ecosystem: "evm" },
  bnb: { name: "BNB Chain", ticker: "BNB", color: "#F0B90B", ecosystem: "evm" },
  viction: { name: "Viction", ticker: "VIC", color: "#87CEEB", ecosystem: "evm" },
  // Solana
  solana: { name: "Solana", ticker: "SOL", color: "#9945FF", ecosystem: "solana", explorerUrl: "https://solscan.io/tx/" },
  // Stellar
  stellar: { name: "Stellar", ticker: "XLM", color: "#000000", ecosystem: "stellar" },
  // Cosmos / app chains
  canton: { name: "Canton", ticker: "CANTON", color: "#4A90D9", ecosystem: "cosmos" },
  coreum: { name: "Coreum", ticker: "CORE", color: "#25D695", ecosystem: "cosmos" },
  xion: { name: "Xion", ticker: "XION", color: "#000000", ecosystem: "cosmos" },
  spark: { name: "Spark", ticker: "SPARK", color: "#F59E0B", ecosystem: "cosmos" },
  tempo: { name: "Tempo", ticker: "TEMPO", color: "#6366F1", ecosystem: "cosmos" },
  radius: { name: "Radius", ticker: "RAD", color: "#FF6B35", ecosystem: "cosmos" },
  // Substrate
  kusama: { name: "Polkadot / Kusama", ticker: "KSM", color: "#E6007A", ecosystem: "substrate" },
  // Other
  algorand: { name: "Algorand", ticker: "ALGO", color: "#000000", ecosystem: "other" },
  hedera: { name: "Hedera", ticker: "HBAR", color: "#000000", ecosystem: "other" },
  starknet: { name: "Starknet", ticker: "STRK", color: "#EC796B", ecosystem: "other" },
  tron: { name: "Tron", ticker: "TRX", color: "#FF0013", ecosystem: "other", explorerUrl: "https://tronscan.org/#/transaction/" },
  vechain: { name: "VeChain", ticker: "VET", color: "#15BDFF", ecosystem: "other" },
  xrp_ledger: { name: "XRP Ledger", ticker: "XRP", color: "#23292F", ecosystem: "other" },
  // Offchain
  wire: { name: "Wire Transfer", ticker: "WIRE", color: "#6B7280", ecosystem: "offchain" },
  ach_credit: { name: "ACH Credit", ticker: "ACH", color: "#6B7280", ecosystem: "offchain" },
  ach_debit: { name: "ACH Debit", ticker: "ACH", color: "#6B7280", ecosystem: "offchain" },
  same_day_ach_credit: { name: "Same-Day ACH", ticker: "ACH", color: "#6B7280", ecosystem: "offchain" },
  rtp_credit: { name: "RTP", ticker: "RTP", color: "#6B7280", ecosystem: "offchain" },
  // EVM testnets
  fuji: { name: "Avalanche Fuji", ticker: "AVAX", color: "#E84142", ecosystem: "evm" },
  mordor: { name: "ETC Mordor", ticker: "ETC", color: "#3AB83A", ecosystem: "evm" },
  amoy: { name: "Polygon Amoy", ticker: "MATIC", color: "#8247E5", ecosystem: "evm" },
  base_sepolia: { name: "Base Sepolia", ticker: "BASE", color: "#0052FF", ecosystem: "evm" },
  sepolia: { name: "Ethereum Sepolia", ticker: "ETH", color: "#627EEA", ecosystem: "evm" },
  monad_testnet: { name: "Monad Testnet", ticker: "MON", color: "#7C3AED", ecosystem: "evm" },
  pulsechain_testnet: { name: "PulseChain Testnet", ticker: "PLS", color: "#3B82F6", ecosystem: "evm" },
  worldchain_testnet: { name: "Worldchain Testnet", ticker: "WLD", color: "#000000", ecosystem: "evm" },
  // Other testnets
  canton_testnet: { name: "Canton Testnet", ticker: "CANTON", color: "#4A90D9", ecosystem: "cosmos" },
  radius_testnet: { name: "Radius Testnet", ticker: "RAD", color: "#FF6B35", ecosystem: "cosmos" },
  tempo_testnet: { name: "Tempo Testnet", ticker: "TEMPO", color: "#6366F1", ecosystem: "cosmos" },
  xion_testnet: { name: "Xion Testnet", ticker: "XION", color: "#000000", ecosystem: "cosmos" },
  stellar_testnet: { name: "Stellar Testnet", ticker: "XLM", color: "#000000", ecosystem: "stellar" },
  solana_devnet: { name: "Solana Devnet", ticker: "SOL", color: "#9945FF", ecosystem: "solana" },
  starknet_testnet: { name: "Starknet Testnet", ticker: "STRK", color: "#EC796B", ecosystem: "other" },
  tron_testnet: { name: "Tron Testnet", ticker: "TRX", color: "#FF0013", ecosystem: "other" },
  coreum_testnet: { name: "Coreum Testnet", ticker: "CORE", color: "#25D695", ecosystem: "cosmos" },
  hedera_testnet: { name: "Hedera Testnet", ticker: "HBAR", color: "#000000", ecosystem: "other" },
};

const OFFCHAIN_SET = new Set(["wire", "ach_credit", "ach_debit", "rtp_credit", "same_day_ach_credit"]);
const TESTNET_SUFFIXES = ["_testnet", "_devnet", "_sepolia"];
const TESTNET_EXACT = new Set(["amoy", "sepolia", "fuji", "mordor"]);
const isTestnet = (k: string) => TESTNET_SUFFIXES.some((s) => k.endsWith(s)) || TESTNET_EXACT.has(k);

export const ONCHAIN_TRANSFER_TYPES = Object.keys(CHAINS).filter(
  (k) => !OFFCHAIN_SET.has(k) && !isTestnet(k),
);

export const OFFCHAIN_TRANSFER_TYPES = ["wire", "ach_credit", "ach_debit", "rtp_credit", "same_day_ach_credit"];

export const TESTNET_TRANSFER_TYPES = Object.keys(CHAINS).filter(isTestnet);

export function getChainExplorerUrl(chain: string, txHash: string): string | null {
  const meta = CHAINS[chain];
  if (!meta?.explorerUrl) return null;
  return `${meta.explorerUrl}${txHash}`;
}
