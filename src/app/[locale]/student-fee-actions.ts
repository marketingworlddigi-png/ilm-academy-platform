"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { href } from "@/lib/i18n/config";
import { msg } from "@/lib/i18n/format";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { amountToMinor } from "@/modules/academy-platform/currency";
import { FEE_PROOF_PREFIX_OK } from "@/modules/academy-platform/fee-proof";
import { finish, localeOf, raw } from "./admin/action-utils";

// A student tells the academy they paid a fee: transaction ID, amount and a screenshot. The browser has already put the screenshot in
// private Storage; this action checks the form and calls submit_fee_payment, which checks everything again in the database.

const HERE = "/learn/fees";

// The amount is in the currency of the fee being paid (dollars, pounds, rupees...). "2,500", "2500.50" or "$25" become the smallest unit
// (cents, pence, paisa); anything else is rejected. The database checks the amount again against what is still owed on the fee.
const AMOUNT = msg("Enter the amount you paid, for example 25 or 49.50");
const schema = z.object({
  amount: z.preprocess(amountToMinor, z.number({ error: AMOUNT }).int(AMOUNT).min(100, AMOUNT).max(500_000_000, AMOUNT)),
  method: z.enum(["bank_transfer", "payoneer", "paypal", "wise", "zelle", "interac", "card", "jazzcash", "easypaisa", "other"], { error: msg("Choose how you paid") }),
  reference: z.string().trim().min(4, msg("Enter the transaction ID shown on your receipt (4 to 64 characters)")).max(64, msg("Enter the transaction ID shown on your receipt (4 to 64 characters)")),
  paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg("Choose the date you paid")).optional().transform((v) => v || null),
  note: z.string().trim().max(300, msg("Keep the note under 300 characters")).optional().transform((v) => v || null),
});

export async function submitFeePayment(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const fee = idSchema.safeParse(fd.get("fee_id"));
  if (!fee.success) return finish(l, HERE, "error", msg("Fee not found"));
  const parsed = schema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, HERE, "error", parsed.error.issues[0]?.message ?? msg("Check the form and try again."));
  const { data: row } = await supabase.from("student_fees").select("academy_id").eq("id", fee.data).maybeSingle();
  const path = String(fd.get("path") ?? "");
  if (!row || !FEE_PROOF_PREFIX_OK(String(row.academy_id), user.id, fee.data, path)) return finish(l, HERE, "error", msg("Upload a screenshot or photo of your payment receipt"));
  const d = parsed.data;
  const { error } = await supabase.rpc("submit_fee_payment", {
    p_fee: fee.data, p_amount_paisa: d.amount, p_method: d.method, p_reference: d.reference, p_proof_path: path, p_paid_on: d.paid_on, p_note: d.note,
  });
  if (error) return finish(l, HERE, "error", platformErrorMessage(error));
  return finish(l, HERE, "notice", msg("Thank you. Your payment was sent to the academy. You will get a receipt as soon as they approve it."));
}

// A student types a discount code their academy gave them. The database applies it to every instalment of that fee together, or refuses with a reason.
const CODE = msg("Enter the discount code your academy gave you");

export async function redeemCoupon(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const fee = idSchema.safeParse(fd.get("fee_id"));
  if (!fee.success) return finish(l, HERE, "error", msg("Fee not found"));
  const code = z.string().trim().min(4, CODE).max(30, CODE).safeParse(fd.get("code"));
  if (!code.success) return finish(l, HERE, "error", CODE);
  const { error } = await supabase.rpc("redeem_coupon", { p_fee: fee.data, p_code: code.data });
  if (error) return finish(l, HERE, "error", platformErrorMessage(error));
  return finish(l, HERE, "notice", msg("Your discount code was applied. The new amounts are shown below."));
}

// A student spends a referral credit (migration 58) on one fee. The database checks that the credit and the fee are theirs, that the credit has
// not been used or expired, and that the fee has no discount and no payment sent yet; it refuses with a reason otherwise.
export async function useReferralCredit(fd: FormData) {
  const l = localeOf(fd);
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(l, href(l, HERE)));
  const fee = idSchema.safeParse(fd.get("fee_id"));
  if (!fee.success) return finish(l, HERE, "error", msg("Fee not found"));
  const credit = idSchema.safeParse(fd.get("credit_id"));
  if (!credit.success) return finish(l, HERE, "error", msg("Choose the credit you want to use"));
  const { error } = await supabase.rpc("use_referral_credit", { p_fee: fee.data, p_credit: credit.data });
  if (error) return finish(l, HERE, "error", platformErrorMessage(error));
  return finish(l, HERE, "notice", msg("Your referral credit was applied. The new amount is shown below."));
}
