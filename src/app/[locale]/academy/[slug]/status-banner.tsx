import Link from "next/link";
import { href, type Locale } from "@/lib/i18n/config";
import { fmtDay, daysUntil } from "@/modules/academy-platform/format";
import type { Billing } from "@/modules/academy-platform/types";
import type { AcademyRow } from "@/modules/academy-platform/data";
import { Icon } from "@/components/dash/icons";

const TONE = {
  info: "border-[#bfdde3] bg-[#e8f4f6] text-primary-dark",
  warn: "border-[#f0d9a6] bg-[#fdf3dc] text-[#6b3f00]",
  bad: "border-[#f0c4be] bg-[#fcebe8] text-[#8a1f12]",
} as const;

/** One strip at the top of every dashboard page: what the academy needs to know right now, if anything. */
export function StatusBanner({ locale, academy, billing, migrated }: { locale: Locale; academy: AcademyRow; billing: Billing | null; migrated: boolean }) {
  const billingHref = href(locale, `/academy/${academy.slug}/billing`);
  let tone: keyof typeof TONE | null = null;
  let text: React.ReactNode = null;
  let link: [string, string] | null = null;

  if (!migrated) {
    tone = "warn";
    text = "Some dashboard features need a database update (migration 25) that has not been run yet. Ask the platform team to run it.";
  } else if (academy.status !== "active") {
    tone = academy.status === "suspended" || academy.status === "rejected" ? "bad" : "warn";
    text = (
      <>
        {academy.status === "pending" && "Your academy is waiting for review. Students cannot see it until it is approved."}
        {academy.status === "needs_info" && "The reviewer needs more information before approving your academy."}
        {academy.status === "rejected" && "Your academy was not approved."}
        {academy.status === "suspended" && "Your academy is suspended. Its page and courses are hidden from students."}
        {academy.status_note && <> <strong>Note from the reviewer:</strong> {academy.status_note}</>}
      </>
    );
    link = [href(locale, `/academy/${academy.slug}/settings`), "Open settings"];
  } else if (billing?.state === "lapsed") {
    tone = "bad";
    text = "Your subscription has lapsed. Current students keep learning, but new students cannot join until you renew.";
    link = [billingHref, "Renew now"];
  } else if (billing?.state === "grace") {
    tone = "warn";
    const due = billing.status === "trialing" ? billing.trial_ends_at : billing.paid_through;
    text = `Your payment is overdue${due ? ` (it was due ${fmtDay(due)})` : ""}. Pay soon to keep admitting new students.`;
    link = [billingHref, "Pay now"];
  } else if (billing?.state === "trial") {
    const left = daysUntil(billing.trial_ends_at);
    if (left !== null && left <= 7) {
      tone = "info";
      text = `Your free trial ends in ${Math.max(left, 0)} day${left === 1 ? "" : "s"}. Choose a plan to keep your academy running.`;
      link = [billingHref, "Choose a plan"];
    }
  }
  if (!tone) return null;
  return (
    <div role="status" className={`flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2.5 text-[0.86rem] sm:px-6 lg:px-9 ${TONE[tone]}`}>
      <Icon name="alert" className="h-4 w-4" />
      <span className="min-w-0 flex-1">{text}</span>
      {link && <Link href={link[0]} className="font-semibold underline underline-offset-2">{link[1]}</Link>}
    </div>
  );
}
