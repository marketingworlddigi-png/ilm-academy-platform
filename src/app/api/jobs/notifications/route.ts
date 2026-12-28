import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendQueuedEmails } from "@/modules/notifications/mailer";

// The scheduled job behind reminders and email. Point any scheduler (cron-job.org, a GitHub Action, Supabase pg_cron with pg_net) at
// this address every 10 to 15 minutes, with the header   Authorization: Bearer <CRON_SECRET>
//   GET /api/jobs/notifications               queue class and fee reminders, then send waiting emails
//   GET /api/jobs/notifications?prune=1       the same, plus delete old sent mail and old notifications, and tidy old online-payment
//                                             attempts (once a day is plenty)
//   GET /api/jobs/notifications?limit=50      send up to 50 emails in this run (default 20, most that a free Workers plan allows)
// Running it more often than needed is harmless: reminders are queued once per class or fee, and each email is claimed by one run only.

export const dynamic = "force-dynamic";

/** Compares two secrets without leaking, through timing, how much of the guess was right. */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const xa = new Uint8Array(x), ya = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < xa.length; i++) diff |= xa[i] ^ ya[i];
  return diff === 0;
}

async function run(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return NextResponse.json({ error: "CRON_SECRET is not set (use at least 16 characters)." }, { status: 503 });
  const given = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!(await sameSecret(given, secret))) return NextResponse.json({ error: "Not allowed." }, { status: 401 });

  const url = new URL(req.url);
  const limit = Math.max(1, Math.min(Number.parseInt(url.searchParams.get("limit") ?? "20", 10) || 20, 100));
  const result: Record<string, unknown> = {};

  try {
    const admin = createAdminClient();
    // Each step is separate, so one missing migration or one failure does not stop the others.
    for (const [key, fn, args] of [
      ["class_reminders", "queue_class_reminders", { p_hours: 24 }],
      ["fee_reminders", "queue_fee_reminders", { p_days: 3 }],
      ...(url.searchParams.get("prune") === "1"
        ? [["pruned", "prune_notifications", {}] as const, ["payments_tidied", "tidy_payment_attempts", {}] as const]
        : []),
    ] as const) {
      const { data, error } = await admin.rpc(fn, args);
      result[key] = error ? { error: `${error.code ?? ""} ${error.message}`.trim() } : data;
    }
    result.email = await sendQueuedEmails(limit);
  } catch (e) {
    console.error("notification job failed", e);
    return NextResponse.json({ ...result, error: e instanceof Error ? e.message : "The job failed." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, ...result });
}

export const GET = run;
export const POST = run;
