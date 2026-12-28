import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { AudiencePage } from "@/components/academy-site/pages/landing";
import { AUDIENCES, audienceBySlug } from "@/content/academy/audiences";

type Props = { params: Promise<{ locale: string; audience: string }> };

export const generateStaticParams = () => (isAcademyMode() ? AUDIENCES.map((a) => ({ audience: a.slug })) : []);
export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = audienceBySlug((await params).audience);
  if (!isAcademyMode() || !a) return {};
  return academyMeta({ path: `/for/${a.slug}`, title: a.seoTitle, description: a.description });
}

export default async function AudienceRoute({ params }: Props) {
  const a = audienceBySlug((await params).audience);
  if (!isAcademyMode() || !a) notFound();
  return <AudiencePage audience={a} />;
}
