import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { FEES_META, FeesPage } from "@/components/academy-site/pages/info";

export function generateMetadata(): Metadata {
  if (!isAcademyMode()) return {};
  return academyMeta({ path: "/fees", title: FEES_META.title, description: FEES_META.description });
}

export default function FeesRoute() {
  if (!isAcademyMode()) notFound();
  return <FeesPage />;
}
