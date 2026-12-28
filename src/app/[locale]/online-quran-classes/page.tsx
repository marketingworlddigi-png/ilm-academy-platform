import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { PLACES_META, PlacesIndex } from "@/components/academy-site/pages/landing";

export function generateMetadata(): Metadata {
  if (!isAcademyMode()) return {};
  return academyMeta({ path: "/online-quran-classes", title: PLACES_META.title, description: PLACES_META.description });
}

export default function PlacesRoute() {
  if (!isAcademyMode()) notFound();
  return <PlacesIndex />;
}
