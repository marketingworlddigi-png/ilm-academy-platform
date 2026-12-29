import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";
import { buildAcademySitemap, buildSitemapPaths, sitemapMode } from "@/lib/seo";
import { createPublicClient } from "@/lib/supabase/public";
import { siteCoursesForRoute } from "@/lib/site-courses-live";
import { siteReferralForRoute } from "@/lib/site-referral-live";
import { referralIsOn } from "@/modules/academy-platform/site-referral";

export const revalidate = 3600;

// Anonymous client: row-level security returns only published boards, subjects and books.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // The academy site lists its own pages and asks the database for nothing, but only after the owner has launched (ALLOW_INDEXING=1 with a
  // real site address, see site-mode.ts). The platform sections are listed only if the owner has switched on platform indexing; until then empty.
  const mode = sitemapMode();
  if (mode === "academy") {
    const [courses, program] = await Promise.all([siteCoursesForRoute(), siteReferralForRoute()]);
    return buildAcademySitemap(courses, { referral: referralIsOn(program) }).map((e) => ({ url: absoluteUrl(e.path), lastModified: e.lastModified }));
  }
  if (mode === "none") return [];
  const db = createPublicClient();
  const [boards, levels, links, books, courses] = await Promise.all([
    db.from("boards").select("id, slug, updated_at").eq("status", "published"),
    db.from("levels").select("id, slug, board_id"),
    db.from("level_subjects").select("level_id, subjects!inner(slug, status)"),
    db.from("resources").select("id, updated_at").eq("status", "published").order("updated_at", { ascending: false }).limit(5000),
    db.from("courses").select("slug, updated_at, academies!inner(slug)").eq("status", "published").is("deleted_at", null).limit(5000),
  ]);
  const boardSlug = new Map((boards.data ?? []).map((b) => [b.id, b.slug]));
  const levelById = new Map((levels.data ?? []).filter((l) => boardSlug.has(l.board_id)).map((l) => [l.id, { slug: l.slug, board_slug: boardSlug.get(l.board_id)! }]));

  const entries = buildSitemapPaths({
    boards: (boards.data ?? []).map((b) => ({ slug: b.slug, updated_at: b.updated_at })),
    levels: [...levelById.values()],
    subjectLinks: (links.data ?? []).flatMap((r) => {
      const level = levelById.get(r.level_id);
      return [r.subjects].flat().filter((s) => s && s.status === "published" && level)
        .map((s) => ({ board_slug: level!.board_slug, level_slug: level!.slug, subject_slug: s.slug }));
    }),
    books: books.data ?? [],
    courses: (courses.data ?? []).flatMap((c) => { const a = [c.academies].flat()[0]; return a ? [{ academy_slug: a.slug, slug: c.slug, updated_at: c.updated_at }] : []; }),
  });
  return entries.map((e) => ({ url: absoluteUrl(e.path), lastModified: e.lastModified }));
}
