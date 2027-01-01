import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { DeleteForm, Field, Flash, flashFrom, NameFields } from "@/components/admin/ui";
import { Page, PageHead, Panel } from "@/components/dash/ui";
import { deleteLevel, setLevelSubjects, updateLevel } from "../../../../../catalog-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Level | Admin", robots: { index: false, follow: false } };

export default async function LevelDetail({ params, searchParams }: PageProps<"/[locale]/admin/boards/[id]/levels/[levelId]">) {
  const { locale, id, levelId } = await params;
  if (!isLocale(locale) || !idSchema.safeParse(id).success || !idSchema.safeParse(levelId).success) notFound();
  const { supabase } = await requireSuperAdmin(locale);
  const { error, notice } = flashFrom(await searchParams);
  const [{ data: level }, { data: board }, { data: subjects }, { data: links }] = await Promise.all([
    supabase.from("levels").select("*").eq("id", levelId).eq("board_id", id).maybeSingle(),
    supabase.from("boards").select("id, name_en").eq("id", id).maybeSingle(),
    supabase.from("subjects").select("id, name_en, name_ur, status").order("sort_order").order("name_en"),
    supabase.from("level_subjects").select("subject_id").eq("level_id", levelId),
  ]);
  if (!level || !board) notFound();
  const linked = new Set((links ?? []).map((r) => r.subject_id));

  return (
    <Page narrow>
      <p className="mb-3 text-[0.95rem]">
        <Link className="font-semibold text-primary underline-offset-4 hover:underline" href={href(locale, "/admin/boards")}>All boards</Link>{" / "}
        <Link className="font-semibold text-primary underline-offset-4 hover:underline" href={href(locale, `/admin/boards/${board.id}`)}>{board.name_en}</Link>
      </p>
      <PageHead title={level.name_en} />
      <Flash error={error} notice={notice} />

      <Panel title="Level details" className="mt-8">
        <form action={updateLevel} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={level.id} />
          <input type="hidden" name="board_id" value={board.id} />
          <NameFields v={level} />
          <Field label="Slug" name="slug" defaultValue={level.slug} required />
          <Field label="Sort order" name="sort_order" type="number" defaultValue={level.sort_order} />
          <div className="flex items-end"><button className="btn btn-primary" type="submit">Save changes</button></div>
        </form>
      </Panel>

      <Panel title="Subjects taught at this level" className="mt-8">
        {(subjects ?? []).length === 0 ? (
          <p className="text-[0.95rem] text-ink-soft">No subjects exist yet. <Link className="underline" href={href(locale, "/admin/subjects")}>Create subjects first</Link>.</p>
        ) : (
          <form action={setLevelSubjects}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="level_id" value={level.id} />
            <input type="hidden" name="board_id" value={board.id} />
            <ul className="grid gap-2 sm:grid-cols-2">
              {(subjects ?? []).map((s) => (
                <li key={s.id}>
                  <label className="flex items-center gap-2 rounded-lg border border-line p-3 text-[0.95rem]">
                    <input type="checkbox" name="subject_id" value={s.id} defaultChecked={linked.has(s.id)} />
                    <span>{s.name_en}</span>
                    {s.name_ur && <span className="text-ink-soft" dir="rtl">{s.name_ur}</span>}
                    {s.status !== "published" && <span className="ms-auto text-[0.85rem] text-ink-soft">{s.status}</span>}
                  </label>
                </li>
              ))}
            </ul>
            <button className="btn btn-primary mt-4" type="submit">Save subjects</button>
          </form>
        )}
      </Panel>

      <DeleteForm action={deleteLevel} locale={locale} fields={{ id: level.id, board_id: board.id }} what="level" />
    </Page>
  );
}
