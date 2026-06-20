"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { CHAINS } from "@/lib/chains";

interface BalanceTuple {
  valueType: string;
  transferType: string;
  balance: string;
}

interface GroupedBalance {
  valueType: string;
  total: number;
  chains: { transferType: string; chainLabel: string; balance: string }[];
}

function formatUsd(val: string | number): string {
  const n = typeof val === "string" ? parseFloat(val) : val;
  if (isNaN(n)) return "$0.00";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function groupByValueType(balances: BalanceTuple[]): GroupedBalance[] {
  const map = new Map<string, GroupedBalance>();

  for (const b of balances) {
    const existing = map.get(b.valueType);
    const chainMeta = CHAINS[b.transferType];
    const chainLabel = chainMeta?.name ?? b.transferType;

    if (existing) {
      existing.total += parseFloat(b.balance);
      existing.chains.push({ transferType: b.transferType, chainLabel, balance: b.balance });
    } else {
      map.set(b.valueType, {
        valueType: b.valueType,
        total: parseFloat(b.balance),
        chains: [{ transferType: b.transferType, chainLabel, balance: b.balance }],
      });
    }
  }

  for (const group of map.values()) {
    group.chains.sort((a, b) => parseFloat(b.balance) - parseFloat(a.balance));
  }

  return [...map.values()].sort((a, b) => b.total - a.total);
}

function ValueTypeRow({ group }: { group: GroupedBalance }) {
  const [open, setOpen] = useState(false);
  const hasMultiple = group.chains.length > 1;

  return (
    <div className="rounded-md border border-border overflow-hidden">
      <button
        onClick={() => hasMultiple && setOpen(!open)}
        className={`flex w-full items-center justify-between px-3 py-2 transition-colors ${hasMultiple ? "hover:bg-surface cursor-pointer" : "cursor-default"}`}
        aria-expanded={hasMultiple ? open : undefined}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-text-1">{group.valueType}</span>
          {hasMultiple && (
            <span className="text-[10px] text-text-3">{group.chains.length} chains</span>
          )}
          {!hasMultiple && group.chains[0] && (
            <span className="text-[10px] text-text-3">on {group.chains[0].chainLabel}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-medium tabular-nums text-text-1">
            {formatUsd(group.total.toFixed(2))}
          </span>
          {hasMultiple && (
            open ? <ChevronUp className="h-3.5 w-3.5 text-text-3" /> : <ChevronDown className="h-3.5 w-3.5 text-text-3" />
          )}
        </div>
      </button>
      {open && hasMultiple && (
        <div className="border-t border-border bg-surface/50 px-3 py-2 space-y-1">
          {group.chains.map((chain) => (
            <div key={chain.transferType} className="flex items-center justify-between text-xs">
              <span className="text-text-3">{chain.chainLabel}</span>
              <span className="font-mono tabular-nums text-text-2">{formatUsd(chain.balance)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BalanceBreakdown({ balances }: { balances: BalanceTuple[] }) {
  const grouped = groupByValueType(balances);

  if (grouped.length === 0) {
    return (
      <p className="text-xs text-text-3 py-1">No balance data — sync to fetch</p>
    );
  }

  return (
    <div className="space-y-1">
      {grouped.map((group) => (
        <ValueTypeRow key={group.valueType} group={group} />
      ))}
    </div>
  );
}
