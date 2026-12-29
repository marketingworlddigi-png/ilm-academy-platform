import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { ENROLL_META, EnrollPage } from "@/components/academy-site/pages/info";
import { cleanReferralCode } from "@/modules/academy-platform/referral-code";

export function generateMetadata(): Metadata {
  if (!isAcademyMode()) return {};
  return academyMeta({ path: "/enroll", title: ENROLL_META.title, description: ENROLL_META.description });
}

export default async function EnrollRoute({ searchParams }: { searchParams: Promise<{ course?: string | string[]; ref?: string | string[] }> }) {
  if (!isAcademyMode()) notFound();
  const { course, ref } = await searchParams;
  return <EnrollPage course={Array.isArray(course) ? course[0] : course} referral={cleanReferralCode(ref)} />;
}
