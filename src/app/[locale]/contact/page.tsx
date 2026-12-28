import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { ContactPage } from "@/components/academy-site/pages/info";
import { CONTACT } from "@/content/academy/policies";

export function generateMetadata(): Metadata {
  if (!isAcademyMode()) return {};
  return academyMeta({ path: "/contact", title: CONTACT.seoTitle, description: CONTACT.description });
}

export default function ContactRoute() {
  if (!isAcademyMode()) notFound();
  return <ContactPage />;
}
