import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { requireScope } from "@/modules/academy-platform/data";
import { feeCurrency, getLedger, getPayments, METHOD_LABEL, PAYMENT_LABEL, FEE_STATE_LABEL, type LedgerFilter } from "@/modules/academy-platform/fees";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const rs = (paisa: number) => (paisa / 100).toFixed(2);

/** A cell that starts with = + - @ is read as a formula by spreadsheets, so it is prefixed to stay plain text. */
function cell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** The fee ledger or the receipts book as a CSV file, for the academy's own accounts. Only people with the fees scope can download it. */
export async function GET(req: Request, ctx: RouteContext<"/[locale]/academy/[slug]/fees/export">) {
  const { locale, slug } = await ctx.params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "fees");
  if (!migrated) return new Response("Fees are not available yet.", { status: 503 });
  const q = new URL(req.url).searchParams;
  const kind = q.get("kind") === "payments" ? "payments" : "ledger";
  const from = DATE.test(q.get("from") ?? "") ? q.get("from") : null;
  const to = DATE.test(q.get("to") ?? "") ? q.get("to") : null;
  const lines: string[] = [];

  if (kind === "ledger") {
    const state = q.get("state");
    const f: LedgerFilter = {
      state: state && ["due", "overdue", "open", "paid", "cancelled"].includes(state) ? (state as LedgerFilter["state"]) : state === "all" ? null : "open",
      student: UUID.test(q.get("student") ?? "") ? q.get("student") : null, batch: UUID.test(q.get("batch") ?? "") ? q.get("batch") : null, from, to, limit: 5000,
    };
    const rows = await getLedger(academy.id, f);
    if (!rows) return new Response("The ledger could not be loaded.", { status: 503 });
    // Every money column is in the fee's own currency (the Currency column). Old fees from before dollar pricing are in rupees.
    lines.push(["Student", "Fee", "Instalment", "Batch", "Due date", "Currency", "Fee", "Discount", "To pay", "Paid", "Waiting approval", "Left", "Rate (per US dollar)", "Status"].map(cell).join(","));
    for (const r of rows) {
      lines.push([r.student_name, r.title, `${r.installment_no} of ${r.installment_of}`, r.batch_name, r.due_on, feeCurrency(r), rs(r.amount_paisa), rs(r.discount_paisa), rs(r.net_paisa), rs(r.paid_paisa), rs(r.pending_paisa),
        r.state === "cancelled" ? "0.00" : rs(r.balance_paisa), r.rate ?? "", FEE_STATE_LABEL[r.state]].map(cell).join(","));
    }
  } else {
    const rows = await getPayments(academy.id, { status: null, from, to, limit: 5000 });
    if (!rows) return new Response("The receipts could not be loaded.", { status: 503 });
    lines.push(["Receipt", "Date paid", "Student", "Fee", "Instalment", "Currency", "Amount", "How", "Transaction ID", "Status", "Entered by"].map(cell).join(","));
    for (const p of rows) {
      lines.push([p.receipt_no, p.paid_on, p.student_name, p.fee_title, `${p.installment_no} of ${p.installment_of}`, p.currency ?? "PKR", rs(p.amount_paisa), METHOD_LABEL[p.method], p.reference, PAYMENT_LABEL[p.status],
        p.source === "student" ? "Student, approved by academy" : "Academy"].map(cell).join(","));
    }
  }
  // The byte-order mark makes Excel read Urdu and Arabic names correctly.
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${academy.slug}-fees-${kind}.csv"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
