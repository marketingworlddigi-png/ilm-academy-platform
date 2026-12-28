import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAcademyMode } from "@/lib/site-mode";
import { academyMeta } from "@/components/academy-site/meta";
import { TeachersPage } from "@/components/academy-site/pages/info";
import { TEACHERS } from "@/content/academy/policies";

export function generateMetadata(): Metadata {
  if (!isAcademyMode()) return {};
  return academyMeta({ path: "/teachers", title: TEACHERS.seoTitle, description: TEACHERS.description });
}

export default function TeachersRoute() {
  if (!isAcademyMode()) notFound();
  return <TeachersPage />;
}
