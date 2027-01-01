import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { StorageMeter } from "@/components/dash/storage-meter";
import { LibraryUploader } from "@/components/library-uploader";
import { getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { getAcademyLibrary, getAcademyStorage, libraryUrls } from "@/modules/academy-platform/library";
import { KIND_LABEL, LIBRARY_KINDS, fmtBytes, linkSite, typeWord, type LibraryFile } from "@/modules/academy-platform/library-labels";
import { fmtDay } from "@/modules/academy-platform/format";
import { addLibraryFile, addLibraryLink, deleteLibraryFile, updateLibraryFile } from "../../../academy-library-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Library", robots: { index: false, follow: false } };

export default async function LibraryPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/library">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  const { error, notice } = flashFrom(await searchParams);

  const files = migrated ? await getAcademyLibrary(academy.id) : null;
  if (!files) {
    return (
      <Page>
        <PageHead kicker="Library" title="Class library" />
        <Empty icon="alert" title="The library needs the latest database update">Once it is applied, you can upload books, notes and worksheets here and your students can open them.</Empty>
      </Page>
    );
  }

  const [storage, courses] = await Promise.all([getAcademyStorage(academy.id), getCourseOptions(academy.id)]);
  const urls = await libraryUrls(files.map((f) => f.file_path));
  const spaceLeft = storage ? Math.max(0, storage.limit_bytes - storage.library_bytes - storage.recitation_bytes) : 0;
  const hidden = files.filter((f) => !f.is_visible).length;

  const courseSelect = (id: string, value: string | null) => (
    <select className="field" id={id} name="course" defaultValue={value ?? ""}>
      <option value="">Every student of the academy</option>
      {courses.map((c) => <option key={c.id} value={c.id}>Students of {c.title}</option>)}
    </select>
  );

  const editForm = (f: LibraryFile) => (
    <form action={updateLibraryFile} className="space-y-3">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="id" value={f.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor={`lf-title-${f.id}`}>Title</label>
          <input className="field" id={`lf-title-${f.id}`} name="title" required maxLength={120} defaultValue={f.title} />
        </div>
        <div>
          <label className="label" htmlFor={`lf-kind-${f.id}`}>What is it</label>
          <select className="field" id={`lf-kind-${f.id}`} name="kind" defaultValue={f.kind}>
            {LIBRARY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`lf-course-${f.id}`}>Who can open it</label>
          {courseSelect(`lf-course-${f.id}`, f.course_id)}
        </div>
        <div>
          <label className="label" htmlFor={`lf-vis-${f.id}`}>Shown to students</label>
          <select className="field" id={`lf-vis-${f.id}`} name="visible" defaultValue={f.is_visible ? "on" : "off"}>
            <option value="on">Yes, students can open it</option>
            <option value="off">No, only the academy&rsquo;s staff see it</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor={`lf-desc-${f.id}`}>Short description (optional)</label>
          <textarea className="field min-h-20" id={`lf-desc-${f.id}`} name="description" maxLength={500} defaultValue={f.description ?? ""} />
        </div>
      </div>
      <button className="btn btn-primary" type="submit">Save changes</button>
    </form>
  );

  return (
    <Page>
      <PageHead kicker="Library" title="Class library"
        intro="Upload books, notes and worksheets once. Your students open them from their own page, and only people in your academy can reach them." />
      <Flash error={error} notice={notice} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
        <div className="space-y-6 lg:order-2">
          {storage && (
            <Panel title="Your storage" hint="Library files and student recordings share one allowance.">
              <StorageMeter s={storage} />
            </Panel>
          )}
          <Panel title="Add a file">
            {storage && !storage.can_upload ? (
              <p className="text-sm text-ink-soft">
                Uploads are paused because your storage is full or your subscription has lapsed. Delete files you no longer need, renew on the Billing page, or ask us for a bigger plan.
              </p>
            ) : (
              <LibraryUploader academyId={academy.id} locale={locale} action={addLibraryFile} courses={courses.map((c) => ({ id: c.id, title: c.title }))} spaceLeft={spaceLeft} />
            )}
          </Panel>
          {/* can_link is only reported once migration 48 has been run; before that there is nothing to show. */}
          {storage && typeof storage.can_link === "boolean" && (
            <Panel title="Or add a link" hint="For a book or notes you keep on Google Drive or another site. It uses none of your storage.">
              {!storage.can_link ? (
                <p className="text-sm text-ink-soft">Adding links is paused because your plan has no class library or your subscription has lapsed. Renew on the Billing page, or ask us for help.</p>
              ) : (
                <form action={addLibraryLink} className="space-y-4">
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                  <div>
                    <label className="label" htmlFor="lnk-url">Link address</label>
                    <input className="field" id="lnk-url" name="url" type="url" inputMode="url" required maxLength={2000} autoComplete="off" placeholder="https://drive.google.com/file/d/..." />
                    <p className="mt-1 text-[0.85rem] text-ink-soft">
                      In Google Drive, set sharing to &ldquo;Anyone with the link&rdquo; and the role to Viewer, or your students will be asked for access.
                      Anyone who has the address can open the file, so share only what you are happy for them to pass on. Students open it on its own site, in a new tab.
                    </p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="label" htmlFor="lnk-title">Title</label>
                      <input className="field" id="lnk-title" name="title" required maxLength={120} autoComplete="off" />
                    </div>
                    <div>
                      <label className="label" htmlFor="lnk-kind">What is it</label>
                      <select className="field" id="lnk-kind" name="kind" defaultValue="notes">
                        {LIBRARY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor="lnk-course">Who can open it</label>
                      {courseSelect("lnk-course", null)}
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label" htmlFor="lnk-desc">Short description (optional)</label>
                      <textarea className="field min-h-20" id="lnk-desc" name="description" maxLength={500} />
                    </div>
                  </div>
                  <label className="flex items-start gap-3 rounded-xl border border-line bg-paper-2/60 p-3 text-sm">
                    <input type="checkbox" name="rights" className="mt-1 h-4 w-4 shrink-0" />
                    <span>I confirm that my academy wrote this file or has the right to share it with its students. I am not sharing someone else&rsquo;s book without permission.</span>
                  </label>
                  <button type="submit" className="btn btn-primary w-full sm:w-auto">Add link to library</button>
                </form>
              )}
            </Panel>
          )}
        </div>

        <Panel title={files.length ? `Files (${files.length})` : "Files"}
          hint={hidden ? `${hidden} ${hidden === 1 ? "file is" : "files are"} hidden from students.` : "Newest first."} flush className="lg:order-1">
          {files.length === 0 ? (
            <div className="px-5 pb-5">
              <Empty icon="book" title="No files yet">Add your first book or set of notes. Choose who may open it: everyone, or only the students of one course.</Empty>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {files.map((f) => {
                const isLink = !!f.external_url;
                const url = isLink ? f.external_url : f.file_path ? urls[f.file_path] : undefined;
                return (
                  <li key={f.id} className="space-y-3 px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold">{f.title}</p>
                        <p className="mt-0.5 text-sm text-ink-soft">
                          {isLink ? `Link on ${linkSite(f.external_url!)}` : `${typeWord(f.mime_type ?? "")} · ${fmtBytes(f.size_bytes)}`} &middot; {f.course_title ? `Students of ${f.course_title}` : "Every student"} &middot; added {fmtDay(f.created_at)} by {f.uploaded_by_name}
                        </p>
                      </div>
                      <span className="flex flex-wrap items-center gap-2">
                        <Pill tone="info">{KIND_LABEL[f.kind]}</Pill>
                        {!f.is_visible && <Pill tone="warn">Hidden</Pill>}
                      </span>
                    </div>
                    {f.description && <p className="whitespace-pre-line text-sm">{f.description}</p>}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                      {url
                        ? <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-2">{isLink ? "Open the link" : "Open the file"}</a>
                        : <span className="text-ink-soft">The file could not be loaded. Refresh the page to try again.</span>}
                      <form action={deleteLibraryFile}>
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="id" value={f.id} />
                        <ConfirmSubmit className="font-semibold text-danger underline underline-offset-2" message={isLink ? "Delete this link from the library? This cannot be undone." : "Delete this file from the library? This cannot be undone."}>{isLink ? "Delete this link" : "Delete this file"}</ConfirmSubmit>
                      </form>
                    </div>
                    <details className="rounded-xl border border-line p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-primary">Change details</summary>
                      <div className="mt-3">{editForm(f)}</div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </Page>
  );
}
