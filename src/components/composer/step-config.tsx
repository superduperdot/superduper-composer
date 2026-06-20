"use client";

import { useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TRANSFER_TYPES, VALUE_TYPES, getValueTypesForTransferType, getTransferTypesForEnvironment } from "@/lib/brale/coverage";
import { computeInheritedFields, type InheritedFields } from "@/lib/workflow/inherit";
import type { MockStep } from "@/lib/mock-data";
import type { StepType } from "./step-card";
import type { ComposerContext } from "@/app/(dashboard)/workflows/[id]/page";

interface StepConfigProps {
  step: MockStep | null;
  allSteps?: MockStep[];
  stepIndex?: number;
  onUpdate: (stepId: string, config: Record<string, unknown>) => void;
  onUpdateStep?: (stepId: string, updates: Partial<MockStep>) => void;
  context?: ComposerContext;
  validationErrors?: string[];
}

function InheritedBadge({ from }: { from: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent-muted px-2 py-0.5 text-[10px] font-medium text-accent">
      <svg className="h-2.5 w-2.5" viewBox="0 0 10 10" fill="none"><path d="M5 1v6M5 7L3 5M5 7l2-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
      {from}
    </span>
  );
}

function InheritedField({ label, value, from }: { label: string; value: string; from: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-text-3">{label}</Label>
        <InheritedBadge from={from} />
      </div>
      <div className="flex items-center rounded-[var(--radius-md)] border border-border/50 bg-surface-2/50 px-3 py-2">
        <span className="text-sm text-text-2">{value}</span>
      </div>
    </div>
  );
}

function TransferTypeItems({ types }: { types: ReturnType<typeof getTransferTypesForEnvironment> }) {
  const onchain = types.filter(t => t.category === "onchain");
  const offchain = types.filter(t => t.category === "offchain");
  const testnet = types.filter(t => t.category === "testnet");
  return (
    <>
      {onchain.length > 0 && (
        <>
          <SelectItem value="__heading_onchain" disabled><span className="text-text-3 text-xs font-semibold">Onchain</span></SelectItem>
          {onchain.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
        </>
      )}
      {offchain.length > 0 && (
        <>
          <SelectItem value="__heading_offchain" disabled><span className="text-text-3 text-xs font-semibold">Offchain (Fiat)</span></SelectItem>
          {offchain.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
        </>
      )}
      {testnet.length > 0 && (
        <>
          <SelectItem value="__heading_testnet" disabled><span className="text-text-3 text-xs font-semibold">Testnet</span></SelectItem>
          {testnet.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
        </>
      )}
    </>
  );
}

function TriggerConfig({ step, onUpdate, context }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"]; context?: ComposerContext }) {
  const triggerType = (step.config.triggerType as string) ?? "";

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Trigger Type</Label>
        <Select
          value={triggerType}
          onValueChange={(v) => onUpdate(step.id, { triggerType: v })}
        >
          <SelectTrigger><SelectValue placeholder="Select trigger" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="wallet_received">Wallet Received Funds</SelectItem>
            <SelectItem value="deposit">Deposit Received (Automation)</SelectItem>
            <SelectItem value="schedule">Scheduled (Cron)</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
            <SelectItem value="webhook">Inbound Webhook</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {triggerType === "wallet_received" && (
        <>
          <div className="space-y-2">
            <Label>Connection</Label>
            <Select
              value={(step.config.connectionId as string) ?? ""}
              onValueChange={(v) => onUpdate(step.id, { connectionId: v })}
            >
              <SelectTrigger><SelectValue placeholder="Select connection" /></SelectTrigger>
              <SelectContent>
                {context?.connections?.length ? (
                  context.connections.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name} ({c.environment})</SelectItem>
                  ))
                ) : (
                  <SelectItem value="__none" disabled>No connections</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Watch Wallet</Label>
            <p className="text-xs text-text-3 -mt-1">
              Select which wallet to watch for incoming transactions.
            </p>
            <Select
              value={(step.config.walletId as string) ?? ""}
              onValueChange={(v) => onUpdate(step.id, { walletId: v })}
            >
              <SelectTrigger><SelectValue placeholder="Select wallet" /></SelectTrigger>
              <SelectContent>
                {context?.wallets?.length ? (
                  context.wallets
                    .filter((w) => (!step.config.connectionId || w.connectionId === step.config.connectionId) && w.addressType !== "external")
                    .map((w) => (
                      <SelectItem key={w.id} value={w.id} textValue={walletTextValue(w)}>
                        <WalletLabel w={w} />
                      </SelectItem>
                    ))
                ) : (
                  <SelectItem value="__none" disabled>No wallets synced</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Filter by Value Type <span className="text-text-3 font-normal">(optional)</span></Label>
            <Select
              value={(step.config.filterValueType as string) ?? "any"}
              onValueChange={(v) => onUpdate(step.id, { filterValueType: v === "any" ? undefined : v })}
            >
              <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any value type</SelectItem>
                {VALUE_TYPES.map((v) => (
                  <SelectItem key={v.id} value={v.id}>{v.name} ({v.id})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Minimum Amount <span className="text-text-3 font-normal">(optional)</span></Label>
            <Input
              type="number"
              value={(step.config.minAmount as string) ?? ""}
              onChange={(e) => onUpdate(step.id, { minAmount: e.target.value || undefined })}
              placeholder="0.00"
            />
            <p className="text-xs text-text-3">Only trigger if amount &ge; this value.</p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-blue-400/20 bg-blue-400/5 p-3">
            <p className="text-xs text-blue-300">
              When activated, Composer will subscribe to Brale webhooks for <code className="font-mono">transfer.completed</code> events on this account and match incoming transfers to this wallet.
            </p>
          </div>
        </>
      )}

      {triggerType === "deposit" && (
        <>
          <div className="space-y-2">
            <Label>Connection</Label>
            <Select
              value={(step.config.connectionId as string) ?? ""}
              onValueChange={(v) => onUpdate(step.id, { connectionId: v })}
            >
              <SelectTrigger><SelectValue placeholder="Select connection" /></SelectTrigger>
              <SelectContent>
                {context?.connections?.length ? (
                  context.connections.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name} ({c.environment})</SelectItem>
                  ))
                ) : (
                  <SelectItem value="__none" disabled>No connections</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Automation</Label>
            <Select
              value={(step.config.depositAccountId as string) ?? ""}
              onValueChange={(v) => onUpdate(step.id, { depositAccountId: v })}
            >
              <SelectTrigger><SelectValue placeholder="Select automation" /></SelectTrigger>
              <SelectContent>
                {context?.depositAccounts?.length ? (
                  context.depositAccounts.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name} ({d.valueType})</SelectItem>
                  ))
                ) : (
                  <SelectItem value="__none" disabled>No automations</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
        </>
      )}

      {triggerType === "schedule" && (
        <div className="space-y-2">
          <Label>Cron Expression</Label>
          <Input
            value={(step.config.cron as string) ?? ""}
            onChange={(e) => onUpdate(step.id, { cron: e.target.value })}
            placeholder="0 0 * * *"
          />
          <p className="text-xs text-text-3">e.g. &quot;0 17 * * 1-5&quot; for weekdays at 5pm</p>
        </div>
      )}

      {triggerType === "webhook" && (
        <div className="rounded-[var(--radius-md)] border border-border bg-surface p-3">
          <p className="text-xs text-text-2">
            A unique webhook URL will be generated when you activate this workflow. You can POST events to it to trigger execution.
          </p>
        </div>
      )}
    </div>
  );
}

function truncAddr(addr: string | undefined, headLen = 6, tailLen = 4): string {
  if (!addr) return "";
  if (addr.length <= headLen + tailLen + 2) return addr;
  return `${addr.slice(0, headLen)}…${addr.slice(-tailLen)}`;
}

function walletTextValue(w: { name: string; chain: string; address?: string }): string {
  const chainLabel = TRANSFER_TYPES.find((t) => t.id === w.chain)?.name ?? w.chain;
  if (w.address) return `${chainLabel} · ${truncAddr(w.address, 6, 4)}`;
  return chainLabel;
}

function WalletLabel({ w }: { w: { name: string; chain: string; address?: string; braleAddressId?: string } }) {
  const chainLabel = TRANSFER_TYPES.find((t) => t.id === w.chain)?.name ?? w.chain;
  return (
    <span className="flex flex-col gap-0.5 py-0.5">
      <span className="text-sm text-text-1">{chainLabel}</span>
      {w.address && (
        <span className="font-mono text-[11px] text-text-3 leading-none">{truncAddr(w.address, 8, 6)}</span>
      )}
    </span>
  );
}

function TransferConfig({ step, onUpdate, context, stepType, inherited }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"]; context?: ComposerContext; stepType: "SEND" | "SWAP"; inherited: InheritedFields }) {
  const effectiveConnectionId = (step.config.connectionId as string) || inherited.connectionId || "";
  const effectiveSourceWalletId = (step.config.sourceWalletId as string) || inherited.sourceWalletId || "";
  const effectiveTransferType = (step.config.transferType as string) || inherited.transferType || "";
  const effectiveValueType = (step.config.valueType as string) || inherited.valueType || "";

  const activeConnection = context?.connections?.find((c) => c.id === effectiveConnectionId);
  const envTransferTypes = getTransferTypesForEnvironment(activeConnection?.environment);

  const destTransferType = (step.config.destTransferType as string) || effectiveTransferType;
  const isWireDest = destTransferType === "wire" || ((step.config.destinationType as string) === "bank" && effectiveTransferType === "wire");

  const filteredValueTypes = effectiveTransferType
    ? getValueTypesForTransferType(effectiveTransferType)
    : VALUE_TYPES;
  const filteredDestValueTypes = destTransferType
    ? getValueTypesForTransferType(destTransferType)
    : VALUE_TYPES;

  const connName = context?.connections?.find((c) => c.id === effectiveConnectionId);
  const walletName = context?.wallets?.find((w) => w.id === effectiveSourceWalletId);
  const ttName = TRANSFER_TYPES.find((t) => t.id === effectiveTransferType)?.name;
  const vtName = VALUE_TYPES.find((v) => v.id === effectiveValueType)?.name;

  return (
    <div className="space-y-4">
      {inherited.connectionId && !step.config.connectionId ? (
        <InheritedField label="Connection" value={connName ? `${connName.name} (${connName.environment})` : effectiveConnectionId} from={inherited.connectionLabel ?? "upstream"} />
      ) : (
        <div className="space-y-2">
          <Label>Connection</Label>
          <Select
            value={effectiveConnectionId}
            onValueChange={(v) => onUpdate(step.id, { connectionId: v })}
          >
            <SelectTrigger><SelectValue placeholder="Select connection" /></SelectTrigger>
            <SelectContent>
              {context?.connections?.length ? (
                context.connections.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name} ({c.environment})</SelectItem>
                ))
              ) : (
                <SelectItem value="__none" disabled>No connections</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      )}

      {inherited.sourceWalletId && !step.config.sourceWalletId ? (
        <InheritedField label="Source Wallet" value={walletName ? `${walletName.name} (${walletName.chain})` : effectiveSourceWalletId} from={inherited.sourceWalletLabel ?? "upstream"} />
      ) : (
        <div className="space-y-2">
          <Label>Source Wallet</Label>
          <Select
            value={effectiveSourceWalletId}
            onValueChange={(v) => onUpdate(step.id, { sourceWalletId: v })}
          >
            <SelectTrigger><SelectValue placeholder="Select source wallet" /></SelectTrigger>
            <SelectContent>
              {context?.wallets?.length ? (
                context.wallets
                  .filter((w) => {
                    if (effectiveConnectionId && w.connectionId !== effectiveConnectionId) return false;
                    if (w.addressType === "external") return false;
                    return true;
                  })
                  .map((w) => (
                    <SelectItem key={w.id} value={w.id} textValue={walletTextValue(w)}>
                      <WalletLabel w={w} />
                    </SelectItem>
                  ))
              ) : (
                <SelectItem value="__none" disabled>No wallets synced</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {inherited.transferType && !step.config.transferType ? (
          <InheritedField label="Source Chain" value={ttName ?? effectiveTransferType} from="upstream" />
        ) : (
          <div className="space-y-2">
            <Label>Source Transfer Type</Label>
            <Select
              value={effectiveTransferType}
              onValueChange={(v) => onUpdate(step.id, { transferType: v })}
            >
              <SelectTrigger><SelectValue placeholder="Chain / rail" /></SelectTrigger>
              <SelectContent>
                <TransferTypeItems types={envTransferTypes} />
              </SelectContent>
            </Select>
          </div>
        )}

        {inherited.valueType && !step.config.valueType ? (
          <InheritedField label="Source Value Type" value={vtName ? `${vtName} (${effectiveValueType})` : effectiveValueType} from="upstream" />
        ) : (
          <div className="space-y-2">
            <Label>Source Value Type</Label>
            <Select
              value={effectiveValueType || "__any"}
              onValueChange={(v) => onUpdate(step.id, { valueType: v === "__any" ? undefined : v })}
            >
              <SelectTrigger><SelectValue placeholder="Value type" /></SelectTrigger>
              <SelectContent>
                {inherited.inheritedFrom && !inherited.valueType && (
                  <SelectItem value="__any">Any (use incoming)</SelectItem>
                )}
                {filteredValueTypes.map((v) => (
                  <SelectItem key={v.id} value={v.id}>{v.name} ({v.id})</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!effectiveValueType && inherited.inheritedFrom && (
              <p className="text-xs text-text-3">Trigger accepts any value type. Pick one, or leave as &quot;Any&quot; to match whatever arrives.</p>
            )}
          </div>
        )}
      </div>

      {stepType === "SEND" && (
        <>
          <div className="h-px bg-border" />
          <div className="space-y-2">
            <Label>Destination Type</Label>
            <Select
              value={(step.config.destinationType as string) ?? "wallet"}
              onValueChange={(v) => onUpdate(step.id, { destinationType: v })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="wallet">Wallet (Internal Address)</SelectItem>
                <SelectItem value="bank">Bank Account (Offchain Address)</SelectItem>
                <SelectItem value="external">External Address (EOA)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </>
      )}

      {(step.config.destinationType === "wallet" || stepType !== "SEND") && stepType !== "SWAP" && (
        <div className="space-y-2">
          <Label>Destination Wallet</Label>
          <Select
            value={(step.config.destinationWalletId as string) ?? ""}
            onValueChange={(v) => onUpdate(step.id, { destinationWalletId: v })}
          >
            <SelectTrigger><SelectValue placeholder="Select wallet" /></SelectTrigger>
            <SelectContent>
              {context?.wallets
                ?.filter((w) => {
                  if (step.config.connectionId && w.connectionId !== step.config.connectionId) return false;
                  const tt = destTransferType || effectiveTransferType;
                  if (tt && w.transferTypes && w.transferTypes.length > 0 && !w.transferTypes.includes(tt)) return false;
                  return true;
                })
                .map((w) => (
                  <SelectItem key={w.id} value={w.id} textValue={walletTextValue(w)}>
                    <WalletLabel w={w} />
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {step.config.destinationType === "bank" && (() => {
        const offchainTypes = [
          { id: "rtp_credit", name: "RTP (Real-Time Payments)" },
          { id: "ach_credit", name: "ACH Credit" },
          { id: "same_day_ach_credit", name: "Same-Day ACH Credit" },
          { id: "wire", name: "Wire Transfer" },
        ];
        const selectedRail = (step.config.destTransferType as string) || "";
        const filteredBanks = (context?.bankAccounts ?? [])
          .filter((b) => {
            if (step.config.connectionId && b.connectionId !== step.config.connectionId) return false;
            if (selectedRail && b.transferType !== selectedRail) return false;
            return true;
          });

        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Payment Rail</Label>
              <Select
                value={selectedRail}
                onValueChange={(v) => onUpdate(step.id, { destTransferType: v, bankAccountId: "" })}
              >
                <SelectTrigger><SelectValue placeholder="Select payment rail" /></SelectTrigger>
                <SelectContent>
                  {offchainTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Bank Account</Label>
              {filteredBanks.length > 0 ? (
                <Select
                  value={(step.config.bankAccountId as string) ?? ""}
                  onValueChange={(v) => onUpdate(step.id, { bankAccountId: v })}
                >
                  <SelectTrigger><SelectValue placeholder="Select bank account" /></SelectTrigger>
                  <SelectContent>
                    {filteredBanks.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name} ({b.transferType})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="rounded-[var(--radius-md)] border border-border bg-surface-raised/50 p-3 space-y-2">
                  <p className="text-xs text-text-2">
                    No {selectedRail ? offchainTypes.find((t) => t.id === selectedRail)?.name : "bank"} addresses found on this account.
                  </p>
                  <p className="text-xs text-text-3">
                    Add a bank address in{" "}
                    <a href="https://app.brale.xyz" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                      Brale
                    </a>
                    {" "}with the appropriate payment rail, then re-sync your connection.
                  </p>
                </div>
              )}
            </div>

            {selectedRail === "wire" && (
              <div className="space-y-2">
                <Label>Wire Memo <span className="text-text-3 font-normal">(optional)</span></Label>
                <Input
                  value={(step.config.wireMemo as string) ?? ""}
                  onChange={(e) => onUpdate(step.id, { wireMemo: e.target.value })}
                  placeholder="Reference or memo for the wire"
                />
              </div>
            )}
          </div>
        );
      })()}

      {step.config.destinationType === "external" && (
        <div className="space-y-2">
          <Label>External Address</Label>
          <Input
            value={(step.config.externalAddress as string) ?? ""}
            onChange={(e) => onUpdate(step.id, { externalAddress: e.target.value })}
            placeholder="0x... or blockchain address"
          />
          <p className="text-xs text-text-3">The on-chain address of an external (non-custodial) wallet.</p>
        </div>
      )}

      {stepType === "SEND" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Dest Transfer Type</Label>
            <Select
              value={(step.config.destTransferType as string) || effectiveTransferType}
              onValueChange={(v) => onUpdate(step.id, { destTransferType: v })}
            >
              <SelectTrigger><SelectValue placeholder="Same as source" /></SelectTrigger>
              <SelectContent>
                <TransferTypeItems types={envTransferTypes} />
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Dest Value Type</Label>
            <Select
              value={(step.config.destValueType as string) || (step.config.valueType as string) || ""}
              onValueChange={(v) => onUpdate(step.id, { destValueType: v })}
            >
              <SelectTrigger><SelectValue placeholder="Same as source" /></SelectTrigger>
              <SelectContent>
                {filteredDestValueTypes.map((v) => (
                  <SelectItem key={v.id} value={v.id}>{v.name} ({v.id})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {stepType === "SWAP" && (
        <>
          <div className="h-px bg-border" />
          <p className="text-xs font-semibold text-text-2">Swap Destination</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>To Transfer Type</Label>
              <Select
                value={(step.config.toTransferType as string) ?? ""}
                onValueChange={(v) => onUpdate(step.id, { toTransferType: v })}
              >
                <SelectTrigger><SelectValue placeholder="Same chain" /></SelectTrigger>
                <SelectContent>
                  <TransferTypeItems types={envTransferTypes.filter(t => t.category !== "offchain")} />
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>To Value Type</Label>
              <Select
                value={(step.config.toValueType as string) ?? ""}
                onValueChange={(v) => onUpdate(step.id, { toValueType: v })}
              >
                <SelectTrigger><SelectValue placeholder="Target" /></SelectTrigger>
                <SelectContent>
                  {VALUE_TYPES.filter(v => v.id !== "USD").map((v) => (
                    <SelectItem key={v.id} value={v.id}>{v.name} ({v.id})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="rounded-[var(--radius-md)] border border-blue-400/20 bg-blue-400/5 p-3">
            <p className="text-xs text-blue-300">
              Stablecoin swaps are 1:1 with no slippage. Cross-chain swaps burn on the source chain and mint on the destination.
            </p>
          </div>
        </>
      )}

      <div className="h-px bg-border" />
      <div className="space-y-2">
        <Label>Amount</Label>
        <div className="flex gap-2">
          <Input
            type="number"
            className="flex-1"
            value={(step.config.amount as string) ?? ""}
            onChange={(e) => onUpdate(step.id, { amount: e.target.value })}
            placeholder="0.00"
          />
          <div className="flex items-center rounded-[var(--radius-md)] border border-border bg-surface-2 px-3">
            <span className="text-xs font-mono text-text-2">USD</span>
          </div>
        </div>
        <p className="text-xs text-text-3">
          Amount in USD. Brale transfers always use <code className="font-mono">currency: &quot;USD&quot;</code>. Leave blank to use the full incoming amount.
        </p>
      </div>

      {isWireDest && (
        <div className="space-y-2">
          <Label>Wire Memo <span className="text-text-3 font-normal">(optional)</span></Label>
          <Input
            value={(step.config.wireMemo as string) ?? ""}
            onChange={(e) => onUpdate(step.id, { wireMemo: e.target.value })}
            placeholder="Invoice 1048"
          />
          <p className="text-xs text-text-3">Payment reference sent with outbound wire transfers.</p>
        </div>
      )}
    </div>
  );
}

function ConditionConfig({ step, onUpdate, context }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"]; context?: ComposerContext }) {
  const field = (step.config.field as string) ?? "";
  const isBalance = field === "walletBalance";
  const internalWallets = (context?.wallets ?? []).filter((w) => w.addressType === "internal");

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Field</Label>
        <Select
          value={field}
          onValueChange={(v) => onUpdate(step.id, { field: v })}
        >
          <SelectTrigger><SelectValue placeholder="Select field" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="amount">Trigger Amount</SelectItem>
            <SelectItem value="valueType">Trigger Value Type</SelectItem>
            <SelectItem value="transferType">Trigger Transfer Type</SelectItem>
            <SelectItem value="walletBalance">Wallet Balance</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isBalance && (
        <>
          <div className="space-y-2">
            <Label>Wallet to Check</Label>
            <Select
              value={(step.config.balanceWalletId as string) ?? ""}
              onValueChange={(v) => {
                const wallet = internalWallets.find((w) => w.id === v);
                onUpdate(step.id, {
                  balanceWalletId: v,
                  balanceValueType: wallet?.valueTypes?.[0] ?? "USDC",
                  balanceTransferType: wallet?.transferTypes?.[0] ?? wallet?.chain ?? "",
                });
              }}
            >
              <SelectTrigger><SelectValue placeholder="Select wallet" /></SelectTrigger>
              <SelectContent>
                {internalWallets.length > 0 ? (
                  internalWallets.map((w) => (
                    <SelectItem key={w.id} value={w.id} textValue={walletTextValue(w)}>
                      <WalletLabel w={w} />
                    </SelectItem>
                  ))
                ) : (
                  <SelectItem value="__none" disabled>No custodial wallets synced</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Value Type</Label>
              <Select
                value={(step.config.balanceValueType as string) ?? ""}
                onValueChange={(v) => onUpdate(step.id, { balanceValueType: v })}
              >
                <SelectTrigger><SelectValue placeholder="e.g. USDC" /></SelectTrigger>
                <SelectContent>
                  {VALUE_TYPES.map((v) => (
                    <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Transfer Type</Label>
              <Select
                value={(step.config.balanceTransferType as string) ?? ""}
                onValueChange={(v) => onUpdate(step.id, { balanceTransferType: v })}
              >
                <SelectTrigger><SelectValue placeholder="e.g. base" /></SelectTrigger>
                <SelectContent>
                  <TransferTypeItems types={getTransferTypesForEnvironment(undefined)} />
                </SelectContent>
              </Select>
            </div>
          </div>
        </>
      )}

      <div className="space-y-2">
        <Label>Operator</Label>
        <Select
          value={(step.config.operator as string) ?? ""}
          onValueChange={(v) => onUpdate(step.id, { operator: v })}
        >
          <SelectTrigger><SelectValue placeholder="Select operator" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="eq">equals</SelectItem>
            <SelectItem value="neq">not equals</SelectItem>
            <SelectItem value="gt">greater than</SelectItem>
            <SelectItem value="gte">greater than or equal</SelectItem>
            <SelectItem value="lt">less than</SelectItem>
            <SelectItem value="lte">less than or equal</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Value</Label>
        <Input
          value={(step.config.value as string) ?? ""}
          onChange={(e) => onUpdate(step.id, { value: e.target.value })}
          placeholder={isBalance ? "e.g. 1000.00" : "Enter value"}
        />
        {isBalance && (
          <p className="text-xs text-text-3">The workflow will continue only if the wallet balance meets this condition.</p>
        )}
      </div>
    </div>
  );
}

function WaitConfig({ step, onUpdate }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"] }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Duration</Label>
          <Input
            type="number"
            value={(step.config.duration as string) ?? ""}
            onChange={(e) => onUpdate(step.id, { duration: e.target.value })}
            placeholder="5"
            min={1}
          />
        </div>
        <div className="space-y-2">
          <Label>Unit</Label>
          <Select
            value={(step.config.unit as string) ?? "minutes"}
            onValueChange={(v) => onUpdate(step.id, { unit: v })}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="seconds">Seconds</SelectItem>
              <SelectItem value="minutes">Minutes</SelectItem>
              <SelectItem value="hours">Hours</SelectItem>
              <SelectItem value="days">Days</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

function ApprovalConfig({ step, onUpdate }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"] }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Approval Message</Label>
        <Input
          value={(step.config.message as string) ?? ""}
          onChange={(e) => onUpdate(step.id, { message: e.target.value })}
          placeholder="Please approve this transfer"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label>Timeout</Label>
          <Input
            type="number"
            value={(step.config.timeout as string) ?? "24"}
            onChange={(e) => onUpdate(step.id, { timeout: e.target.value })}
            min={1}
          />
        </div>
        <div className="space-y-2">
          <Label>Unit</Label>
          <Select
            value={(step.config.timeoutUnit as string) ?? "hours"}
            onValueChange={(v) => onUpdate(step.id, { timeoutUnit: v })}
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="minutes">Minutes</SelectItem>
              <SelectItem value="hours">Hours</SelectItem>
              <SelectItem value="days">Days</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="text-xs text-text-3">
        The workflow will pause until approved or the timeout expires.
      </p>
    </div>
  );
}

function NotifyConfig({ step, onUpdate }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"] }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Notification Type</Label>
        <Select
          value={(step.config.notifyType as string) ?? "webhook"}
          onValueChange={(v) => onUpdate(step.id, { notifyType: v })}
        >
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="webhook">Webhook</SelectItem>
            <SelectItem value="email">Email</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>{step.config.notifyType === "email" ? "Email Address" : "Webhook URL"}</Label>
        <Input
          value={(step.config.target as string) ?? ""}
          onChange={(e) => onUpdate(step.id, { target: e.target.value })}
          placeholder={step.config.notifyType === "email" ? "you@example.com" : "https://hooks.example.com/notify"}
        />
      </div>
    </div>
  );
}

function LogConfig({ step, onUpdate }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"] }) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Log Message</Label>
        <Input
          value={(step.config.logMessage as string) ?? ""}
          onChange={(e) => onUpdate(step.id, { logMessage: e.target.value })}
          placeholder="Transfer completed successfully"
        />
      </div>
      <div className="space-y-2">
        <Label>Log Level</Label>
        <Select
          value={(step.config.logLevel as string) ?? "info"}
          onValueChange={(v) => onUpdate(step.id, { logLevel: v })}
        >
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="info">Info</SelectItem>
            <SelectItem value="warn">Warning</SelectItem>
            <SelectItem value="error">Error</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function SplitStepConfig({ step, onUpdate, context, inherited }: { step: MockStep; onUpdate: StepConfigProps["onUpdate"]; context?: ComposerContext; inherited: InheritedFields }) {
  const effectiveConnectionId = (step.config.connectionId as string) || inherited.connectionId || "";
  const effectiveSourceWalletId = (step.config.sourceWalletId as string) || inherited.sourceWalletId || "";
  const effectiveTransferType = (step.config.transferType as string) || inherited.transferType || "";
  const effectiveValueType = (step.config.valueType as string) || inherited.valueType || "";

  const activeConnection = context?.connections?.find((c) => c.id === effectiveConnectionId);
  const envTransferTypes = getTransferTypesForEnvironment(activeConnection?.environment);

  const connName = context?.connections?.find((c) => c.id === effectiveConnectionId);
  const walletName = context?.wallets?.find((w) => w.id === effectiveSourceWalletId);
  const ttName = TRANSFER_TYPES.find((t) => t.id === effectiveTransferType)?.name;
  const vtName = VALUE_TYPES.find((v) => v.id === effectiveValueType)?.name;

  const filteredValueTypes = effectiveTransferType
    ? getValueTypesForTransferType(effectiveTransferType)
    : VALUE_TYPES;

  const splits = (step.config.splits as Array<Record<string, unknown>>) ?? [];
  const totalPct = splits.reduce((sum, s) => sum + Number(s.percentage ?? 0), 0);

  function updateSplit(idx: number, update: Record<string, unknown>) {
    const next = [...splits];
    next[idx] = { ...next[idx], ...update };
    onUpdate(step.id, { splits: next });
  }
  function addSplit() {
    const next = [...splits, { percentage: 0, label: `Split ${splits.length + 1}`, destinationWalletId: "" }];
    onUpdate(step.id, { splits: next });
  }
  function removeSplit(idx: number) {
    const next = splits.filter((_, i) => i !== idx);
    onUpdate(step.id, { splits: next });
  }

  return (
    <div className="space-y-4">
      {inherited.connectionId && !step.config.connectionId ? (
        <InheritedField label="Connection" value={connName ? `${connName.name} (${connName.environment})` : effectiveConnectionId} from={inherited.connectionLabel ?? "upstream"} />
      ) : (
        <div className="space-y-2">
          <Label>Connection</Label>
          <Select value={effectiveConnectionId} onValueChange={(v) => onUpdate(step.id, { connectionId: v })}>
            <SelectTrigger><SelectValue placeholder="Select connection" /></SelectTrigger>
            <SelectContent>
              {context?.connections?.length ? (
                context.connections.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name} ({c.environment})</SelectItem>
                ))
              ) : (
                <SelectItem value="__none" disabled>No connections</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      )}

      {inherited.sourceWalletId && !step.config.sourceWalletId ? (
        <InheritedField label="Source Wallet" value={walletName ? `${walletName.name} (${walletName.chain})` : effectiveSourceWalletId} from={inherited.sourceWalletLabel ?? "upstream"} />
      ) : (
        <div className="space-y-2">
          <Label>Source Wallet</Label>
          <p className="text-xs text-text-3 -mt-1">Funds will be split from this wallet.</p>
          <Select value={effectiveSourceWalletId} onValueChange={(v) => onUpdate(step.id, { sourceWalletId: v })}>
            <SelectTrigger><SelectValue placeholder="Select source wallet" /></SelectTrigger>
            <SelectContent>
              {context?.wallets?.length ? (
                context.wallets
                  .filter((w) => {
                    if (effectiveConnectionId && w.connectionId !== effectiveConnectionId) return false;
                    if (w.addressType === "external") return false;
                    return true;
                  })
                  .map((w) => <SelectItem key={w.id} value={w.id} textValue={walletTextValue(w)}><WalletLabel w={w} /></SelectItem>)
              ) : (
                <SelectItem value="__none" disabled>No wallets synced</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {inherited.transferType && !step.config.transferType ? (
          <InheritedField label="Transfer Type" value={ttName ?? effectiveTransferType} from="upstream" />
        ) : (
          <div className="space-y-2">
            <Label>Transfer Type</Label>
            <Select value={effectiveTransferType} onValueChange={(v) => onUpdate(step.id, { transferType: v })}>
              <SelectTrigger><SelectValue placeholder="Chain / rail" /></SelectTrigger>
              <SelectContent><TransferTypeItems types={envTransferTypes} /></SelectContent>
            </Select>
          </div>
        )}
        {inherited.valueType && !step.config.valueType ? (
          <InheritedField label="Value Type" value={vtName ? `${vtName} (${effectiveValueType})` : effectiveValueType} from="upstream" />
        ) : (
          <div className="space-y-2">
            <Label>Value Type</Label>
            <Select value={effectiveValueType || "__any"} onValueChange={(v) => onUpdate(step.id, { valueType: v === "__any" ? undefined : v })}>
              <SelectTrigger><SelectValue placeholder="Value type" /></SelectTrigger>
              <SelectContent>
                {inherited.inheritedFrom && !inherited.valueType && <SelectItem value="__any">Any (use incoming)</SelectItem>}
                {filteredValueTypes.map((v) => <SelectItem key={v.id} value={v.id}>{v.name} ({v.id})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="h-px bg-border" />
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-text-2">Split Destinations</p>
        <span className={`text-xs font-mono ${Math.abs(totalPct - 100) < 0.01 ? "text-success" : "text-warning"}`}>
          {totalPct}%{Math.abs(totalPct - 100) >= 0.01 && " (must be 100%)"}
        </span>
      </div>

      {splits.map((s, idx) => (
        <div key={idx} className="rounded-[var(--radius-md)] border border-border bg-surface-2/30 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={(s.label as string) ?? ""}
              onChange={(e) => updateSplit(idx, { label: e.target.value })}
              placeholder={`Split ${idx + 1}`}
              className="flex-1 h-7 text-xs"
            />
            <Input
              type="number"
              value={String(s.percentage ?? "")}
              onChange={(e) => updateSplit(idx, { percentage: Number(e.target.value) })}
              placeholder="%"
              className="w-16 h-7 text-xs text-right"
              min={0}
              max={100}
            />
            <span className="text-xs text-text-3">%</span>
            {splits.length > 1 && (
              <button type="button" onClick={() => removeSplit(idx)} className="text-text-3 hover:text-error text-xs">
                x
              </button>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-text-3">Destination</Label>
            <Select
              value={(s.destinationWalletId as string) ?? ""}
              onValueChange={(v) => updateSplit(idx, { destinationWalletId: v })}
            >
              <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Select wallet" /></SelectTrigger>
              <SelectContent>
                {context?.wallets
                  ?.filter((w) => {
                    if (effectiveConnectionId && w.connectionId !== effectiveConnectionId) return false;
                    return true;
                  })
                  .map((w) => (
                    <SelectItem key={w.id} value={w.id} textValue={walletTextValue(w)}><WalletLabel w={w} /></SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={addSplit}
        className="w-full rounded-[var(--radius-md)] border border-dashed border-text-3 py-1.5 text-xs text-text-3 hover:border-accent hover:text-accent transition-colors"
      >
        + Add destination
      </button>

      {Math.abs(totalPct - 100) >= 0.01 && (
        <div className="rounded-[var(--radius-md)] border border-warning/30 bg-warning/5 p-2">
          <p className="text-xs text-warning">
            Split percentages add up to {totalPct}% — they must total exactly 100%.
          </p>
        </div>
      )}
    </div>
  );
}

function getConfigPanel(step: MockStep, onUpdate: StepConfigProps["onUpdate"], context?: ComposerContext, inherited?: InheritedFields) {
  switch (step.type) {
    case "WHEN":
      return <TriggerConfig step={step} onUpdate={onUpdate} context={context} />;
    case "SWAP":
    case "SEND":
      return <TransferConfig step={step} onUpdate={onUpdate} context={context} stepType={step.type as "SWAP" | "SEND"} inherited={inherited ?? {}} />;
    case "SPLIT":
      return <SplitStepConfig step={step} onUpdate={onUpdate} context={context} inherited={inherited ?? {}} />;
    case "IF":
      return <ConditionConfig step={step} onUpdate={onUpdate} context={context} />;
    case "WAIT":
      return <WaitConfig step={step} onUpdate={onUpdate} />;
    case "APPROVE":
      return <ApprovalConfig step={step} onUpdate={onUpdate} />;
    case "NOTIFY":
      return <NotifyConfig step={step} onUpdate={onUpdate} />;
    case "LOG":
      return <LogConfig step={step} onUpdate={onUpdate} />;
    default:
      return null;
  }
}

export function StepConfig({ step, allSteps, stepIndex, onUpdate, onUpdateStep, context, validationErrors }: StepConfigProps) {
  const inherited = useMemo<InheritedFields>(() => {
    if (!step || !allSteps || stepIndex == null || stepIndex < 0) return {};
    return computeInheritedFields(allSteps, stepIndex, context?.wallets ?? []);
  }, [step, allSteps, stepIndex, context?.wallets]);

  if (!step) {
    return (
      <div className="flex h-full flex-col border-l border-border bg-surface">
        <div className="border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold text-text-1">Configuration</h3>
        </div>
        <div className="flex flex-1 items-center justify-center p-4">
          <p className="text-sm text-text-3 text-center">
            Select a step to configure it.
          </p>
        </div>
      </div>
    );
  }

  const hasInherited = inherited.connectionId || inherited.sourceWalletId || inherited.transferType || inherited.valueType;

  return (
    <div className="flex h-full flex-col border-l border-border bg-surface">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold text-text-1">Configure: {step.type}</h3>
        <p className="text-xs text-text-3 mt-0.5">{step.label}</p>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Step Label</Label>
            <Input
              value={step.label}
              onChange={(e) => onUpdateStep?.(step.id, { label: e.target.value })}
              placeholder="Step label"
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Input
              value={step.description}
              onChange={(e) => onUpdateStep?.(step.id, { description: e.target.value })}
              placeholder="What does this step do?"
            />
          </div>
          {hasInherited && (
            <div className="rounded-[var(--radius-md)] border border-accent/20 bg-accent-muted/30 p-2.5">
              <p className="text-[11px] text-accent leading-relaxed">
                Some fields are auto-filled from <strong>{inherited.inheritedFrom ?? "upstream step"}</strong>.
                Only configure what&apos;s different.
              </p>
            </div>
          )}
          <div className="h-px bg-border" />
          {getConfigPanel(step, onUpdate, context, inherited)}
          {validationErrors && validationErrors.length > 0 && (
            <>
              <div className="h-px bg-border" />
              <div className="rounded-[var(--radius-md)] border border-error/30 bg-error/5 p-2.5 space-y-1">
                {validationErrors.map((err, i) => (
                  <p key={i} className="text-[11px] text-error leading-relaxed">{err}</p>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
