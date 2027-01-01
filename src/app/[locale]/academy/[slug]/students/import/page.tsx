import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel } from "@/components/dash/ui";
import { can, getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { getBatches } from "@/modules/academy-platform/classroom";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { fmtDay } from "@/modules/academy-platform/format";
import { cancelPreregistration } from "../../../../student-import-actions";
import { ImportForm } from "./import-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Import students", robots: { index: false, follow: false } };

const SAMPLE = "Name,Email,Phone\nAyesha Khan,ayesha@example.com,0300 1234567\nBilal Ahmed,bilal@example.com,+92 321 7654321\n";
const WAITING_SHOWN = 200;

type Waiting = { id: string; email: string; full_name: string | null; course_id: string | null; batch_id: string | null; created_at: string };

export default async function ImportStudentsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/students/import">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, access, supabase, migrated } = await requireScope(locale, slug, "students");
  const { error, notice } = flashFrom(await searchParams);
  const back = href(locale, `/academy/${academy.slug}/students`);

  // The waiting list is a table from migration 36: when it is missing the whole page explains that instead of failing on the first import.
  const waitingQuery = migrated
    ? await supabase.from("student_preregistrations").select("id, email, full_name, course_id, batch_id, created_at", { count: "exact" })
      .eq("academy_id", academy.id).eq("status", "pending").order("created_at", { ascending: false }).limit(WAITING_SHOWN)
    : null;
  if (!waitingQuery || (waitingQuery.error && isMissingMigration(waitingQuery.error))) {
    return (
      <Page>
        <PageHead kicker="Students" title="Import students" />
        <Empty icon="alert" title="Importing needs the latest database update">Once it is applied, you can add a whole class from an Excel or Google Sheets file here.</Empty>
      </Page>
    );
  }

  const waiting = (waitingQuery.data ?? []) as Waiting[];
  const waitingTotal = waitingQuery.count ?? waiting.length;
  const putInBatch = can(access, "classes");
  const [courses, batches] = await Promise.all([getCourseOptions(academy.id), putInBatch ? getBatches(academy.id) : Promise.resolve(null)]);
  const courseName = new Map(courses.map((c) => [c.id, c.title]));
  const batchName = new Map((batches ?? []).map((b) => [b.id, b.name]));
  const openBatches = (batches ?? []).filter((b) => b.status !== "archived" && b.status !== "finished");

  return (
    <Page narrow>
      <PageHead kicker="Students" title="Import students"
        intro="Add a whole class at once from an Excel or Google Sheets file. You need one line for each student, with a name, an email address and a phone number."
        actions={<Link className="btn btn-ghost" href={back}>Back to students</Link>} />
      <Flash error={error} notice={notice} />

      <div className="mt-6 space-y-6">
        <Panel title="Add students" hint="Not sure how the file should look? Download the example, replace the lines with your students and upload it.">
          <p className="mb-4 text-[0.84rem]">
            <a className="font-semibold text-primary underline" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`} download="students-example.csv">Download an example file</a>
          </p>
          <ImportForm locale={locale} academyId={academy.id} courses={courses.map((c) => ({ id: c.id, label: c.status === "published" ? c.title : `${c.title} (${c.status})` }))}
            batches={batches ? openBatches.map((b) => ({ id: b.id, label: b.name })) : null} />
        </Panel>

        <Panel title="Waiting to sign up" hint="Students on your list who have no account yet. They join your academy, with the course and batch you chose, the first time they sign in with that email address.">
          {waiting.length === 0 ? (
            <p className="text-[0.86rem] text-ink-soft">Nobody is waiting. Everyone you import who already has an account joins straight away.</p>
          ) : (
            <>
              <ul className="divide-y divide-line">
                {waiting.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{w.full_name ?? "No name given"}</p>
                      <p className="break-all text-[0.78rem] text-ink-soft" dir="ltr">{w.email}</p>
                      <p className="text-[0.78rem] text-ink-soft">
                        Added {fmtDay(w.created_at)}
                        {w.course_id && courseName.get(w.course_id) ? ` · ${courseName.get(w.course_id)}` : ""}
                        {w.batch_id && batchName.get(w.batch_id) ? ` · ${batchName.get(w.batch_id)}` : ""}
                      </p>
                    </div>
                    <form action={cancelPreregistration}>
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="id" value={w.id} />
                      <button className="btn btn-ghost !px-3 !py-1.5 text-[0.8rem] text-danger" type="submit" aria-label={`Take ${w.full_name ?? w.email} off the waiting list`}>Take off the list</button>
                    </form>
                  </li>
                ))}
              </ul>
              {waitingTotal > waiting.length && <p className="mt-3 text-[0.78rem] text-ink-soft">Showing the latest {waiting.length} of {waitingTotal.toLocaleString("en-PK")}.</p>}
            </>
          )}
        </Panel>
      </div>
    </Page>
  );
}
