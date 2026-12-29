import { FilterTabs } from "@/components/dash/filter-tabs";

/** The row of links at the top of every fees page. */
export function FeesNav({ base, active, pending, reviews }: {
  base: string; active: "ledger" | "charge" | "payments" | "online" | "coupons" | "referrals" | "reports" | "settings"; pending?: number; reviews?: number;
}) {
  return (
    <FilterTabs label="Fees sections" active={active} tabs={[
      { key: "ledger", label: "Ledger", href: base },
      { key: "charge", label: "Charge students", href: `${base}/charge` },
      { key: "payments", label: "Payments", href: `${base}/payments`, count: pending || undefined },
      { key: "online", label: "Online payments", href: `${base}/online`, count: reviews || undefined },
      { key: "coupons", label: "Discount codes", href: `${base}/coupons` },
      { key: "referrals", label: "Referrals", href: `${base}/referrals` },
      { key: "reports", label: "Reports", href: `${base}/reports` },
      { key: "settings", label: "Settings", href: `${base}/settings` },
    ]} />
  );
}
