export type KsuidString = string;

export type AccountStatus = "complete" | "pending" | "rejected";
export type TransferStatus = "pending" | "processing" | "complete" | "canceled" | "failed";
export type AddressType = "internal" | "external";
export type AddressStatus = "active" | "pending" | "archived";
export type AutomationStatus = "active" | "pending" | "archived";

export interface BraleAccount {
  id: KsuidString;
  name: string;
  status: AccountStatus;
  created: string;
  updated?: string;
}

export interface BraleAddressDetail {
  transfer_type: string;
  value_type?: string;
  address?: string;
  routing_number?: string;
  account_number?: string;
  bank_name?: string;
}

export interface BraleAddress {
  id: KsuidString;
  type: AddressType;
  name?: string;
  status?: AddressStatus;
  transfer_types?: string[];
  value_types?: string[];
  details?: BraleAddressDetail[];
  [key: string]: unknown;
}

export interface BralePaymentDetails {
  received_at?: string | null;
  sender_name?: string | null;
  sender_bank_name?: string | null;
  sender_bank_routing_number?: string | null;
  payment_reference?: string | null;
  imad?: string | null;
  trace_number?: string | null;
}

export interface BraleTransferLeg {
  address_id?: string;
  value_type: string;
  transfer_type: string;
  transaction_id?: string;
  financial_institution_id?: string;
  payment_details?: BralePaymentDetails;
  wire_memo?: string;
}

export interface BraleTransfer {
  id: KsuidString;
  status: TransferStatus;
  amount: { value: string; currency: string };
  source: BraleTransferLeg;
  destination: BraleTransferLeg;
  created_at: string;
  updated_at: string;
  automation_id?: string;
  note?: string | null;
  failure?: string | null;
  wire_instructions?: Record<string, unknown>;
}

export interface BraleBalance {
  balance: string;
  value_type: string;
  transfer_type: string;
}

export interface BraleAutomation {
  id: KsuidString;
  status: AutomationStatus;
  name?: string;
  description?: string;
  funding_instructions?: {
    routing_number?: string;
    account_number?: string;
    bank_name?: string;
    beneficiary_name?: string;
    reference?: string;
  };
  created_at: string;
  updated_at?: string;
}

export interface WebhookSubscription {
  id: KsuidString;
  sharedSecret: string;
  events: string[];
  url: string;
  status: string;
}

export interface WebhookSubscriptionListItem {
  id: KsuidString;
  events: string[];
  url: string;
  status: string;
}

export interface EventType {
  event_type: string;
  summary: string;
}

export interface ListTransfersOptions {
  pageSize?: number;
  cursor?: string;
  valueType?: string;
  transferType?: string;
  transactionId?: string;
  automationId?: string;
}

export interface ListTransfersResult {
  transfers: BraleTransfer[];
  pagination: { next?: string; prev?: string };
}

export interface CreateTransferLeg {
  address_id?: string;
  transfer_type: string;
  value_type: string;
  wire_memo?: string;
}

export interface CreateTransferParams {
  amount: { value: string; currency: string };
  source: CreateTransferLeg;
  destination: CreateTransferLeg;
  brand?: { account_id: string };
  note?: string;
}

export interface CreateAutomationParams {
  name: string;
  source: {
    value_type: string;
    transfer_type: string;
  };
  destination: {
    address_id: string;
    value_type: string;
    transfer_type: string;
  };
  brand?: { account_id: string };
}

export interface BraleApiError {
  code: string;
  message: string;
  detail?: string;
  status: number;
}
