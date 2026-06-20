import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: string | number, currency = "USD"): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (isNaN(num)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function timeAgo(date: string | Date): string {
  const now = Date.now();
  const then = new Date(date).getTime();
  const diff = now - then;

  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(date).toLocaleDateString();
}

const EXPLORER_MAP: Record<string, { url: string; label: string }> = {
  solana: { url: "https://explorer.solana.com/tx/", label: "Solana Explorer" },
  solana_devnet: { url: "https://explorer.solana.com/tx/", label: "Solana Explorer (Devnet)" },
  base: { url: "https://basescan.org/tx/", label: "BaseScan" },
  base_sepolia: { url: "https://sepolia.basescan.org/tx/", label: "BaseScan (Sepolia)" },
  ethereum: { url: "https://etherscan.io/tx/", label: "Etherscan" },
  sepolia: { url: "https://sepolia.etherscan.io/tx/", label: "Etherscan (Sepolia)" },
  polygon: { url: "https://polygonscan.com/tx/", label: "PolygonScan" },
  amoy: { url: "https://amoy.polygonscan.com/tx/", label: "PolygonScan (Amoy)" },
  avalanche: { url: "https://snowtrace.io/tx/", label: "Snowtrace" },
  fuji: { url: "https://testnet.snowtrace.io/tx/", label: "Snowtrace (Fuji)" },
};

export function getExplorerUrl(transferType: string, txHash: string): { url: string; label: string } | null {
  const explorer = EXPLORER_MAP[transferType];
  if (!explorer || !txHash) return null;
  const suffix = transferType === "solana_devnet" ? "?cluster=devnet" : "";
  return { url: `${explorer.url}${txHash}${suffix}`, label: explorer.label };
}
