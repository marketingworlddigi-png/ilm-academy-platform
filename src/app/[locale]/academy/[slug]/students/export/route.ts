import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getStudents, requireScope } from "@/modules/academy-platform/data";
import { familyBadge } from "@/modules/academy-platform/student-add";

export const dynamic = "force-dynamic";

/** A cell that starts with = + - @ is read as a formula by spreadsheets, so it is prefixed to stay plain text. */
function cell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** The academy's student list as a CSV file, for its own records. Only the academy's owner or administrators can download it. */
export async function GET(_req: Request, ctx: RouteContext<"/[locale]/academy/[slug]/students/export">) {
  const { locale, slug } = await ctx.params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "students");
  const students = migrated ? await getStudents(academy.id) : null;
  if (!students) return new Response("The student list is not available yet.", { status: 503 });
  const head = ["Roll number", "Name", "Email", "Phone", "Gender", "Country", "Status", "Joined", "Courses", "Lessons done", "Last active", "Family"];
  const lines = [head.map(cell).join(",")];
  for (const s of students) {
    lines.push([s.roll_code, s.full_name, s.email, s.phone, s.gender, s.country, s.status, s.joined_at?.slice(0, 10), s.course_count, s.lessons_done, s.last_active?.slice(0, 10), s.family ? familyBadge(s.family.relation).replace("Family · ", "") : ""].map(cell).join(","));
  }
  // The byte-order mark makes Excel read Urdu and Arabic names correctly.
  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${academy.slug}-students.csv"`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    },
  });
}
