import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { ReferPage } from "@/components/academy-site/pages/refer";
import { REFER_HREF, REFER_META } from "@/content/academy/refer";
import { siteReferral } from "@/lib/site-referral-live";
import { referralIsOn } from "@/modules/academy-platform/site-referral";

export function generateMetadata(): Metadata {
  if (!isAcademyMode()) return {};
  return academyMeta({ path: REFER_HREF, title: REFER_META.title, description: REFER_META.description });
}

// The page exists only while the owner has the referral program on (Fees, Referrals). Off, or not known yet, it is "not found": a page
// that promises a credit the academy is not giving would be worse than no page.
export default async function ReferRoute() {
  if (!isAcademyMode()) notFound();
  const program = await siteReferral();
  if (!referralIsOn(program)) notFound();
  return <ReferPage percent={program.percent} />;
}
