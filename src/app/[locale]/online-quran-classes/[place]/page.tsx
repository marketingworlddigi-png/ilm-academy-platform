import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { PlacePage } from "@/components/academy-site/pages/landing";
import { PLACES, placeBySlug } from "@/content/academy/places";

type Props = { params: Promise<{ locale: string; place: string }> };

export const generateStaticParams = () => (isAcademyMode() ? PLACES.map((p) => ({ place: p.slug })) : []);
export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = placeBySlug((await params).place);
  if (!isAcademyMode() || !p) return {};
  return academyMeta({ path: `/online-quran-classes/${p.slug}`, title: p.seoTitle, description: p.description });
}

export default async function PlaceRoute({ params }: Props) {
  const p = placeBySlug((await params).place);
  if (!isAcademyMode() || !p) notFound();
  return <PlacePage place={p} />;
}
