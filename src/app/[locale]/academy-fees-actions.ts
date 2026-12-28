"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { amountToMinor, formatMoney } from "@/modules/academy-platform/currency";
import { ALL_METHODS } from "@/modules/academy-platform/fees";
import { refreshRates, storedRates } from "@/modules/academy-platform/rate-refresh";
import { finish, localeOf, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// Fees: charging students, recording and approving payments, receipts. The database functions check the fees scope; these actions
// read the form, call them, and come back to the page with a plain message. The academy prices in US dollars (stored as cents); each
// student's fee is then converted into the currency of their own country. Later amounts (a discount edit, a payment received) are
// typed in the fee's own currency, so "5,000", "$50", "GBP 30" and "2500.50" all work and anything else is rejected.

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const optText = (max: number, msg: string) => z.string().trim().max(max, msg).optional().transform((v) => v || null);
const optId = z.preprocess(blank, z.uuid("Choose from the list").nullable());
const dateField = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg);

/** A price in US dollars, $1 to $10,000, as whole cents. */
const dollars = (msg: string) => z.preprocess(amountToMinor, z.number({ error: msg }).int(msg).min(100, msg).max(1_000_000, msg));
/** An optional discount in US dollars, as whole cents (empty means none). */
const optDollars = (msg: string) => z.preprocess((v) => (v === "" || v == null ? 0 : amountToMinor(v)), z.number({ error: msg }).int(msg).min(0, msg).max(1_000_000, msg));
/** An amount in the fee's own currency, as whole minor units. */
const money = (msg: string) => z.preprocess(amountToMinor, z.number({ error: msg }).int(msg).min(100, msg).max(2_000_000_000, msg));
const optMoney = (msg: string) => z.preprocess((v) => (v === "" || v == null ? 0 : amountToMinor(v)), z.number({ error: msg }).int(msg).min(0, msg).max(2_000_000_000, msg));

/** The currency a fee is in, for the message after a payment. Before migration 51 the column is missing and the fee is in rupees. */
async function currencyOfFee(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], feeId: string): Promise<string> {
  const { data } = await supabase.from("student_fees").select("currency").eq("id", feeId).maybeSingle();
  return (data as { currency?: string } | null)?.currency || "PKR";
}

/** A fee or a payment is named by id; its academy's slug gives the page to come back to. */
async function rowCtx(fd: FormData, table: "student_fees" | "fee_payments", field: string) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get(field));
  const { data } = id.success ? await supabase.from(table).select("id, academies!inner(slug)").eq("id", id.data).maybeSingle() : { data: null };
  const academy = data && [data.academies].flat()[0];
  if (!id.success || !data || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  return { l, supabase, id: id.data, base: `/academy/${academy.slug}` };
}

// ------------------------------------------------------------------ settings

const settingsSchema = z.object({
  payment_instructions: optText(1500, "Keep the payment instructions under 1500 characters"),
  receipt_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, "The receipt prefix is 1 to 6 letters or digits"),
  receipt_footer: optText(300, "Keep the receipt footer under 300 characters"),
});

export async function saveFeeSettings(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees/settings`;
  const parsed = settingsSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { error } = await supabase.rpc("save_fee_settings", {
    p_academy: academyId, p_instructions: parsed.data.payment_instructions, p_prefix: parsed.data.receipt_prefix, p_footer: parsed.data.receipt_footer,
  });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Saved. Students see these payment instructions when they pay.");
}

// ------------------------------------------------------------------ charging

const chargeSchema = z.object({
  title: z.string().trim().min(2, "Give the fee a name of 2 to 140 characters").max(140, "Give the fee a name of 2 to 140 characters"),
  amount: dollars("Enter the full fee in US dollars, between $1 and $10,000, for example 50"),
  currency_mode: z.enum(["local", "usd"], { error: "Choose whether to bill in each student's own currency or in US dollars" }).default("local"),
  due_on: dateField("Choose the first due date"),
  batch_id: optId,
  course_id: optId,
  discount: optDollars("Enter the discount in US dollars, or leave it empty"),
  discount_note: optText(140, "Keep the discount reason under 140 characters"),
  installments: z.coerce.number({ error: "Choose 1 to 24 instalments" }).int().min(1, "Choose 1 to 24 instalments").max(24, "Choose 1 to 24 instalments"),
  every_months: z.coerce.number({ error: "Instalments can be 1 to 12 months apart" }).int().min(1, "Instalments can be 1 to 12 months apart").max(12, "Instalments can be 1 to 12 months apart"),
  note: optText(300, "Keep the note under 300 characters"),
});

export async function chargeFees(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees/charge`;
  const parsed = chargeSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const students = z.array(z.uuid()).safeParse(fd.getAll("students").map(String));
  if (!students.success) return finish(l, here, "error", "Choose from the list of students.");
  if (students.data.length === 0 && !d.batch_id) return finish(l, here, "error", "Choose at least one student, or a whole batch.");
  // Before migration 51 there is no exchange-rate table and the old function does not take a currency mode: say so instead of failing oddly.
  const have = await storedRates(supabase, academyId);
  if (have === null) return finish(l, here, "error", "Fees in dollars need database update 51, which has not been run yet. Run it in the Supabase SQL editor, then try again.");
  // Bring the exchange rates up to date first (only missing or day-old live ones; rates typed by hand are kept). If the feed cannot be
  // reached the charge still goes ahead when every rate it needs is already saved; otherwise the database names the missing rate.
  const refreshed = d.currency_mode === "local" ? await refreshRates(supabase, academyId) : { ok: true, updated: 0, message: null };
  const { data, error } = await supabase.rpc("create_fees", {
    p_academy: academyId, p_title: d.title, p_amount_paisa: d.amount, p_due_on: d.due_on, p_students: students.data.length ? students.data : null,
    p_batch: d.batch_id, p_course: d.course_id, p_discount_paisa: d.discount, p_discount_note: d.discount_note,
    p_installments: d.installments, p_every_months: d.installments > 1 ? d.every_months : 1, p_note: d.note, p_currency_mode: d.currency_mode,
  });
  if (error) {
    const why = platformErrorMessage(error);
    return finish(l, here, "error", !refreshed.ok && refreshed.message && /exchange rate/i.test(why) ? `${why} ${refreshed.message}` : why);
  }
  const r = (data ?? {}) as { students?: number; fees?: number; currencies?: Record<string, number> };
  const n = Number(r.students ?? 0);
  const split = Object.entries(r.currencies ?? {}).filter(([, k]) => k > 0).sort(([a], [b]) => a.localeCompare(b)).map(([c, k]) => `${k} in ${c}`);
  return finish(l, `${base}/fees`, "notice",
    `${formatMoney(d.amount, "USD")} charged to ${n} student${n === 1 ? "" : "s"}${Number(r.fees) > n ? ` in ${d.installments} instalments` : ""}${split.length > 1 || (split[0] && !split[0].endsWith(" in USD")) ? `, billed ${split.join(", ")}` : ""}. They can see it on their dashboard.`);
}

// ------------------------------------------------------------------ exchange rates

const rateSchema = z.object({
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Choose a currency"),
  rate: z.preprocess((v) => (typeof v === "string" ? Number(v.replace(/[,\s]/g, "")) : v), z.number({ error: "Enter the rate as a number, for example 0.79" }).min(0.001, "That rate is not believable. Check it.").max(100_000, "That rate is not believable. Check it.")),
});

/** The academy types one rate by hand: how many units of the currency one US dollar buys. It stays until the academy asks for live rates again. */
export async function saveFeeRate(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees/settings`;
  const parsed = rateSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const { error } = await supabase.rpc("save_fee_rates", { p_academy: academyId, p_rates: { [parsed.data.currency]: parsed.data.rate }, p_source: "manual" });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", `Saved. One US dollar is now ${parsed.data.rate} ${parsed.data.currency} for this academy until you refresh the rates.`);
}

/** Fetch today's rates. By default rates typed by hand are kept; "everything" replaces those too. */
export async function refreshFeeRates(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees/settings`;
  const result = await refreshRates(supabase, academyId, { replaceManual: fd.get("scope") === "everything" });
  if (!result.ok) return finish(l, here, "error", result.message ?? "Could not update the rates. Try again.");
  return finish(l, here, "notice", result.updated === 0 ? "The rates are already up to date." : `Rates updated for ${result.updated} currenc${result.updated === 1 ? "y" : "ies"}.`);
}

const editSchema = z.object({
  title: z.string().trim().min(2, "Give the fee a name of 2 to 140 characters").max(140, "Give the fee a name of 2 to 140 characters"),
  due_on: dateField("Choose a due date"),
  discount: optMoney("Enter the discount as an amount, or leave it empty"),
  discount_note: optText(140, "Keep the discount reason under 140 characters"),
  note: optText(300, "Keep the note under 300 characters"),
});

export async function updateFee(fd: FormData) {
  const { l, supabase, id, base } = await rowCtx(fd, "student_fees", "fee_id");
  const here = `${base}/fees`;
  const parsed = editSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const { error } = await supabase.rpc("update_fee", { p_fee: id, p_title: d.title, p_due_on: d.due_on, p_discount_paisa: d.discount, p_discount_note: d.discount_note, p_note: d.note });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Fee updated.");
}

export async function cancelCharge(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees`;
  const charge = idSchema.safeParse(fd.get("charge_id"));
  if (!charge.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const reason = optText(300, "Keep the reason under 300 characters").safeParse(fd.get("reason") ?? undefined);
  if (!reason.success) return finish(l, here, "error", firstIssue(reason.error));
  const { data, error } = await supabase.rpc("cancel_charge", { p_academy: academyId, p_charge: charge.data, p_reason: reason.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  const r = (data ?? {}) as { cancelled?: number; kept?: number };
  const c = Number(r.cancelled ?? 0), k = Number(r.kept ?? 0);
  return finish(l, here, "notice", c === 0 ? "Nothing was cancelled: every fee in that charge already has a payment on it." : `${c} fee${c === 1 ? "" : "s"} cancelled${k > 0 ? `. ${k} kept because a payment was already received` : ""}.`);
}

// ------------------------------------------------------------------ payments

const paymentSchema = z.object({
  amount: money("Enter the amount received, for example 25 or 2500"),
  method: z.enum(ALL_METHODS as [string, ...string[]], { error: "Choose how it was paid" }),
  reference: z.string().trim().max(64, "The reference is 3 to 64 characters").optional().refine((v) => !v || v.length >= 3, "The reference is 3 to 64 characters").transform((v) => v || null),
  paid_on: z.preprocess(blank, dateField("Choose the date it was paid").nullable()),
  note: optText(300, "Keep the note under 300 characters"),
});

export async function recordPayment(fd: FormData) {
  const { l, supabase, id, base } = await rowCtx(fd, "student_fees", "fee_id");
  const here = `${base}/fees`;
  const parsed = paymentSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const { data, error } = await supabase.rpc("record_fee_payment", { p_fee: id, p_amount_paisa: d.amount, p_method: d.method, p_reference: d.reference, p_paid_on: d.paid_on, p_note: d.note });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, `/receipt/${String(data)}`, "notice", `${formatMoney(d.amount, await currencyOfFee(supabase, id))} recorded. The receipt is ready to print.`);
}

export async function decidePayment(fd: FormData) {
  const { l, supabase, id, base } = await rowCtx(fd, "fee_payments", "payment_id");
  const here = `${base}/fees/payments`;
  const approve = fd.get("decision") === "approve";
  const reason = optText(300, "Keep the reason under 300 characters").safeParse(fd.get("reason") ?? undefined);
  if (!reason.success) return finish(l, here, "error", firstIssue(reason.error));
  if (!approve && !reason.data) return finish(l, here, "error", "Tell the student why the payment was rejected.");
  const { error } = await supabase.rpc("decide_fee_payment", { p_payment: id, p_approve: approve, p_reason: reason.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", approve ? "Payment approved. The receipt is ready and the student has been told." : "Payment rejected. The student has been told why.");
}

export async function voidPayment(fd: FormData) {
  const { l, supabase, id, base } = await rowCtx(fd, "fee_payments", "payment_id");
  const here = `${base}/fees/payments`;
  const reason = z.string().trim().min(3, "Say why this payment is being voided (3 to 300 characters)").max(300, "Say why this payment is being voided (3 to 300 characters)").safeParse(fd.get("reason"));
  if (!reason.success) return finish(l, here, "error", firstIssue(reason.error));
  const { error } = await supabase.rpc("void_fee_payment", { p_payment: id, p_reason: reason.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Payment voided. Its receipt number stays on file, marked void.");
}
