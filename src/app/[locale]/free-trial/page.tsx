import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { FreeTrialPage, TRIAL_META } from "@/components/academy-site/pages/info";
import { cleanReferralCode } from "@/modules/academy-platform/referral-code";

export function generateMetadata(): Metadata {
  if (!isAcademyMode()) return {};
  return academyMeta({ path: "/free-trial", title: TRIAL_META.title, description: TRIAL_META.description });
}

export default async function FreeTrialRoute({ searchParams }: { searchParams: Promise<{ course?: string | string[]; ref?: string | string[] }> }) {
  if (!isAcademyMode()) notFound();
  const { course, ref } = await searchParams;
  return <FreeTrialPage course={Array.isArray(course) ? course[0] : course} referral={cleanReferralCode(ref)} />;
}
