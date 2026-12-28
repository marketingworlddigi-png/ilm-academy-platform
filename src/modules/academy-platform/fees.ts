import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { call } from "./data";
import type { StoredRate } from "./exchange-rates";
import { storedRates } from "./rate-refresh";

// The fee ledger (migration 33, made multi-currency by migration 51). Every fee row is in its own currency (the currency of the
// student's country, set when the fee was charged) with the exchange rate written on it; its amounts are whole minor units of that
// currency (cents, pence, paisa: the column names keep "paisa"). The academy's totals are in US cents. Reads go through functions
// that check the fees scope; every change goes through a function too.

export type FeeState = "due" | "overdue" | "paid" | "cancelled";
export type PaymentStatus = "pending" | "approved" | "rejected" | "voided";
export type PaymentMethod = "cash" | "bank_transfer" | "payoneer" | "jazzcash" | "easypaisa" | "card" | "paypal" | "wise" | "zelle" | "interac" | "other";

export type LedgerRow = {
  fee_id: string; charge_id: string; student_id: string; student_name: string; batch_id: string | null; batch_name: string | null; title: string;
  installment_no: number; installment_of: number; amount_paisa: number; discount_paisa: number; net_paisa: number; paid_paisa: number;
  pending_paisa: number; balance_paisa: number; due_on: string; state: FeeState; note: string | null; discount_note: string | null;
  created_at: string; total_rows: number;
  /** Before migration 51 is run these two are missing; read them through feeCurrency() / feeRate(). */
  currency?: string; rate?: number;
};

export type MyFeeRow = Omit<LedgerRow, "charge_id" | "student_id" | "student_name" | "batch_id" | "batch_name" | "discount_note" | "created_at" | "total_rows">;

export type PaymentRow = {
  payment_id: string; fee_id: string; student_id: string; student_name: string; fee_title: string; installment_no: number; installment_of: number;
  amount_paisa: number; method: PaymentMethod; reference: string | null; paid_on: string; status: PaymentStatus; source: "academy" | "student" | "gateway";
  proof_path: string | null; note: string | null; receipt_no: string | null; reject_reason: string | null; decided_at: string | null;
  created_at: string; total_rows: number; currency?: string;
};

/** Totals across all students, in US cents (each fee converted back with the rate locked on it). */
export type FeeSummary = {
  billed_paisa: number; collected_paisa: number; outstanding_paisa: number; overdue_paisa: number; overdue_students: number; pending_count: number; pending_paisa: number;
};
export type FeeMonth = { month: string; billed_paisa: number; collected_paisa: number };
export type FeeSettings = { payment_instructions: string | null; receipt_prefix: string; next_receipt: number; receipt_footer: string | null };

export type Receipt = {
  receipt_no: string; status: "approved" | "voided"; void_reason: string | null; amount_paisa: number; method: PaymentMethod; reference: string | null;
  paid_on: string; issued_at: string | null; student_name: string; received_by: string | null; fee_title: string; installment_no: number; installment_of: number;
  fee_net_paisa: number; fee_paid_paisa: number; fee_balance_paisa: number; academy_name: string; academy_slug: string; footer: string | null;
  currency?: string;
};

/** Until migration 51 is run every fee is in rupees, which is what the old screens showed. After it, the row says what it is in. */
export const LEGACY_CURRENCY = "PKR";
export const feeCurrency = (row: { currency?: string | null } | null | undefined): string => row?.currency || LEGACY_CURRENCY;

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Cash", bank_transfer: "Bank transfer", payoneer: "Payoneer", jazzcash: "JazzCash", easypaisa: "Easypaisa", card: "Card", paypal: "PayPal", wise: "Wise",
  zelle: "Zelle", interac: "Interac e-Transfer", other: "Other",
};

/** Payment methods that only make sense in one currency; every other method is offered for any currency. */
const METHOD_ONLY_IN: Partial<Record<PaymentMethod, string>> = { jazzcash: "PKR", easypaisa: "PKR", zelle: "USD", interac: "CAD" };

const METHOD_ORDER: PaymentMethod[] = ["bank_transfer", "payoneer", "paypal", "wise", "zelle", "interac", "card", "jazzcash", "easypaisa", "other"];

/** What a student can choose when paying a fee in this currency. Cash is recorded by the academy, so students cannot choose it. */
export const studentMethodsFor = (currency: string): PaymentMethod[] => METHOD_ORDER.filter((m) => !METHOD_ONLY_IN[m] || METHOD_ONLY_IN[m] === currency);
/**
 * Ways to pay that the one-academy site does not take: its public FAQ says Payoneer or an international bank transfer, no PayPal or cards,
 * and Zelle and Interac only work between US or Canadian banks. In academy mode the student's list leaves them out. The database still
 * accepts every method, and the academy can still record any of them when it receives one.
 */
export const NOT_OFFERED_IN_ACADEMY_MODE: PaymentMethod[] = ["paypal", "wise", "zelle", "interac", "card"];
/** The student's list for this currency, without the methods the one-academy site does not take when `academyMode` is set. */
export const studentMethodsShown = (currency: string, academyMode: boolean): PaymentMethod[] =>
  studentMethodsFor(currency).filter((m) => !(academyMode && NOT_OFFERED_IN_ACADEMY_MODE.includes(m)));
/** What the academy can record when it receives a payment in this currency. */
export const allMethodsFor = (currency: string): PaymentMethod[] => ["cash", ...studentMethodsFor(currency)];

/** Every method a form might send, for checking what came in. */
export const STUDENT_METHODS: PaymentMethod[] = METHOD_ORDER;
export const ALL_METHODS: PaymentMethod[] = ["cash", ...METHOD_ORDER];

export const FEE_STATE_LABEL: Record<FeeState, string> = { due: "Due", overdue: "Overdue", paid: "Paid", cancelled: "Cancelled" };
export const FEE_STATE_TONE: Record<FeeState, "ok" | "info" | "warn" | "bad" | "neutral"> = { due: "info", overdue: "bad", paid: "ok", cancelled: "neutral" };
export const PAYMENT_LABEL: Record<PaymentStatus, string> = { pending: "Waiting for approval", approved: "Approved", rejected: "Rejected", voided: "Voided" };
export const PAYMENT_TONE: Record<PaymentStatus, "ok" | "info" | "warn" | "bad" | "neutral"> = { pending: "warn", approved: "ok", rejected: "bad", voided: "neutral" };

export type LedgerFilter = {
  state?: "due" | "overdue" | "open" | "paid" | "cancelled" | null; student?: string | null; batch?: string | null; charge?: string | null;
  from?: string | null; to?: string | null; limit?: number; offset?: number;
};

export async function getLedger(academyId: string, f: LedgerFilter = {}): Promise<LedgerRow[] | null> {
  return call<LedgerRow[]>("fee_ledger", {
    p_academy: academyId, p_state: f.state ?? null, p_student: f.student ?? null, p_batch: f.batch ?? null, p_charge: f.charge ?? null,
    p_from: f.from ?? null, p_to: f.to ?? null, p_limit: f.limit ?? 200, p_offset: f.offset ?? 0,
  });
}

export type PaymentFilter = { status?: PaymentStatus | null; from?: string | null; to?: string | null; limit?: number; offset?: number };

export async function getPayments(academyId: string, f: PaymentFilter = {}): Promise<PaymentRow[] | null> {
  return call<PaymentRow[]>("fee_payment_list", {
    p_academy: academyId, p_status: f.status ?? null, p_from: f.from ?? null, p_to: f.to ?? null, p_limit: f.limit ?? 200, p_offset: f.offset ?? 0,
  });
}

export const getFeeSummary = cache(async (academyId: string, from: string | null = null, to: string | null = null): Promise<FeeSummary | null> => {
  const rows = await call<FeeSummary[]>("fee_summary", { p_academy: academyId, p_from: from, p_to: to });
  return rows?.[0] ?? null;
});

export const getFeeMonthly = cache((academyId: string, months = 12) => call<FeeMonth[]>("fee_monthly", { p_academy: academyId, p_months: months }));

export const getFeeSettings = cache(async (academyId: string): Promise<FeeSettings | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("fee_settings").select("payment_instructions, receipt_prefix, next_receipt, receipt_footer").eq("academy_id", academyId).maybeSingle();
  return (data as FeeSettings | null) ?? { payment_instructions: null, receipt_prefix: "R", next_receipt: 1, receipt_footer: null };
});

/** The academy's saved exchange rates. Null until migration 51 has been run (the function does not exist yet), which is how the
 *  charge screen knows to tell the academy about the update instead of offering a form that cannot work. */
export const getFeeRates = cache(async (academyId: string): Promise<StoredRate[] | null> => storedRates(await createClient(), academyId));

export const getMyFees = cache((academyId: string) => call<MyFeeRow[]>("my_fees", { p_academy: academyId }));

/** The student's own payments (all statuses), newest first, with the fee each one was for. */
export type MyPaymentRow = {
  id: string; fee_id: string; amount_paisa: number; method: PaymentMethod; reference: string | null; paid_on: string; status: PaymentStatus;
  receipt_no: string | null; reject_reason: string | null; created_at: string; fee_title: string; currency: string;
};
export const getMyPayments = cache(async (academyId: string, userId: string): Promise<MyPaymentRow[]> => {
  const supabase = await createClient();
  const cols = "id, fee_id, amount_paisa, method, reference, paid_on, status, receipt_no, reject_reason, created_at";
  // The fee's currency comes with it once migration 51 is run; before that the column is not there and the fee is in rupees.
  let { data } = await supabase.from("fee_payments").select(`${cols}, student_fees(title, currency)`)
    .eq("academy_id", academyId).eq("student_id", userId).order("created_at", { ascending: false }).limit(100);
  if (!data) {
    ({ data } = (await supabase.from("fee_payments").select(`${cols}, student_fees(title)`)
      .eq("academy_id", academyId).eq("student_id", userId).order("created_at", { ascending: false }).limit(100)) as unknown as { data: typeof data });
  }
  return (data ?? []).map((r) => {
    const f = [r.student_fees].flat()[0] as { title?: string; currency?: string } | undefined;
    return {
      id: r.id, fee_id: r.fee_id, amount_paisa: r.amount_paisa, method: r.method as PaymentMethod, reference: r.reference, paid_on: r.paid_on,
      status: r.status as PaymentStatus, receipt_no: r.receipt_no, reject_reason: r.reject_reason, created_at: r.created_at,
      fee_title: f?.title ?? "Fee", currency: f?.currency || LEGACY_CURRENCY,
    };
  });
});

export const getReceipt = cache((paymentId: string) => call<Receipt>("get_receipt", { p_payment: paymentId }));

/** A short-lived link to a payment proof, for fee staff to look at. Null if it cannot be opened. */
export async function proofUrl(path: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.storage.from("fee-proofs").createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
