import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { PolicyPage } from "@/components/academy-site/pages/info";
import { policyBySlug } from "@/content/academy/policies";

const policy = () => policyBySlug("terms");

export function generateMetadata(): Metadata {
  const p = policy();
  if (!isAcademyMode() || !p) return {};
  return academyMeta({ path: "/terms", title: p.seoTitle, description: p.description });
}

export default function TermsRoute() {
  const p = policy();
  if (!isAcademyMode() || !p) notFound();
  return <PolicyPage policy={p} />;
}
