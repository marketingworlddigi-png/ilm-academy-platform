import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { DeleteForm, Field, Flash, flashFrom, NameFields, StatusSelect } from "@/components/admin/ui";
import { Page, PageHead, Panel } from "@/components/dash/ui";
import { deleteSubject, updateSubject } from "../../../catalog-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Subject | Admin", robots: { index: false, follow: false } };

export default async function SubjectDetail({ params, searchParams }: PageProps<"/[locale]/admin/subjects/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !idSchema.safeParse(id).success) notFound();
  const { supabase } = await requireSuperAdmin(locale);
  const { error, notice } = flashFrom(await searchParams);
  const { data: subject } = await supabase.from("subjects").select("*").eq("id", id).maybeSingle();
  if (!subject) notFound();

  return (
    <Page narrow>
      <p className="mb-3 text-[0.95rem]"><Link className="font-semibold text-primary underline-offset-4 hover:underline" href={href(locale, "/admin/subjects")}>All subjects</Link></p>
      <PageHead title={subject.name_en} />
      <Flash error={error} notice={notice} />
      <Panel title="Subject details" className="mt-8">
        <form action={updateSubject} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={subject.id} />
          <NameFields v={subject} />
          <Field label="Slug" name="slug" defaultValue={subject.slug} required hint="Changing the slug changes public URLs." />
          <StatusSelect value={subject.status} />
          <Field label="Sort order" name="sort_order" type="number" defaultValue={subject.sort_order} />
          <div className="flex items-end"><button className="btn btn-primary" type="submit">Save changes</button></div>
        </form>
      </Panel>
      <DeleteForm action={deleteSubject} locale={locale} fields={{ id: subject.id }} what="subject" />
    </Page>
  );
}
