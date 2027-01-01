import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { COURSE_STATUS_LABEL, REVIEW_LABEL } from "@/modules/courses/schemas";
import { Flash, flashFrom } from "@/components/admin/ui";
import { CopyButton } from "@/components/dash/copy-button";
import { Icon } from "@/components/dash/icons";
import { Page, PageHead, Panel, Pill, Stat, type Tone } from "@/components/dash/ui";
import { getCourseStats, isHouseAcademy, requireAcademy } from "@/modules/academy-platform/data";
import { isAcademyMode } from "@/lib/site-mode";
import { courseViewHref, houseSharePaths, isSiteCourse, showsOnWebsite } from "@/modules/academy-platform/site-courses";
import { faqToText, parseSitePage, SITE_PHOTO_KEYS } from "@/modules/academy-platform/site-page";
import { AUDIENCE_LABEL, AUDIENCE_ORDER, GROUPS, GROUP_ORDER } from "@/content/academy/courses";
import { LESSON_MINUTES } from "@/content/academy/fees";
import { PHOTOS } from "@/content/banners";
import { feeText } from "@/modules/academy-platform/format";
import { addLesson, addModule, deleteLesson, deleteModule, setCourseStatus, submitCourseForReview, updateCourse, updateLesson, withdrawCourseSubmission, saveSitePage } from "../../../../course-actions";
import { saveCourseTerms } from "../../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Manage course", robots: { index: false, follow: false } };

const TONE: Record<string, Tone> = { published: "ok", draft: "gold", archived: "neutral" };
const REVIEW_TONE: Record<string, Tone> = { submitted: "info", changes_requested: "warn", approved: "ok" };
const SMALL_BTN = "!px-3 !py-1.5 text-[0.85rem]";

type Terms = { enrollment_mode: "open" | "admission"; fee_paisa: number; fee_period: "one_time" | "monthly"; seats: number | null; starts_on: string | null };

export default async function ManageCourse({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/courses/[course]">) {
  const { locale, slug, course } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, supabase, migrated } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const { data: c } = await supabase.from("courses").select("id, slug, title, summary, description, status, review_status, review_note").eq("academy_id", academy.id).eq("slug", course).is("deleted_at", null).maybeSingle();
  if (!c) notFound();
  // A course the website does not already describe can have its own page there, set up below. Written pages always keep their own words.
  const wantsPage = isHouseAcademy(academy.slug) && isAcademyMode() && !isSiteCourse(c.slug);

  const [{ data: modules }, { data: lessons }, { data: books }, termsRes, stats, siteRes] = await Promise.all([
    supabase.from("course_modules").select("id, title, position").eq("course_id", c.id).order("position"),
    supabase.from("lessons").select("id, module_id, title, body, is_preview, resource_id, video_url, position").eq("course_id", c.id).order("position"),
    supabase.from("resources").select("id, title").or(`academy_id.is.null,academy_id.eq.${academy.id}`).eq("status", "published").is("deleted_at", null).order("title").limit(200),
    // Fee and joining terms exist from migration 25. Before it the form is replaced by a note.
    supabase.from("courses").select("enrollment_mode, fee_paisa, fee_period, seats, starts_on").eq("id", c.id).maybeSingle(),
    migrated ? getCourseStats(academy.id) : Promise.resolve(null),
    // The website page settings exist from migration 52. Before it the form is replaced by a note.
    wantsPage ? supabase.from("courses").select("site_page").eq("id", c.id).maybeSingle() : Promise.resolve(null),
  ]);
  const terms = termsRes.error ? null : (termsRes.data as Terms | null);
  const stat = stats?.find((s) => s.course_id === c.id);
  const allLessons = lessons ?? [];
  const allModules = modules ?? [];
  const siteReady = !!siteRes && !siteRes.error;
  const sitePage = parseSitePage(siteRes?.data?.site_page);

  const hidden = (name = "course_id", value = c.id) => (<><input type="hidden" name="locale" value={locale} /><input type="hidden" name={name} value={value} /></>);
  const bookSelect = (current: string | null) => (
    <select className="field" name="resource_id" defaultValue={current ?? ""}>
      <option value="">No linked book</option>
      {(books ?? []).map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
    </select>
  );

  const publicUrl = absoluteUrl(href(locale, `/courses/${academy.slug}/${c.slug}`));
  // On the academy website the owner's own academy takes students through the public enroll form (/apply/{slug} is switched off there).
  const houseApply = houseSharePaths(locale, isHouseAcademy(academy.slug));
  const applyUrl = absoluteUrl(houseApply ? `${houseApply.apply}?course=${c.slug}` : href(locale, `/apply/${academy.slug}?course=${c.slug}`));
  // The owner's own academy: a course the website describes is linked to its page on the website, published or not.
  const siteView = courseViewHref(locale, academy.slug, c.slug, { house: isHouseAcademy(academy.slug), published: c.status === "published" });
  const onWebsite = !!siteView && isHouseAcademy(academy.slug) && isAcademyMode() && showsOnWebsite(c.slug, c.status === "published");
  const shareUrl = onWebsite ? absoluteUrl(siteView!) : terms?.enrollment_mode === "admission" ? applyUrl : publicUrl;

  const checklist: [string, boolean][] = [
    ["A short summary", !!c.summary?.trim()],
    ["A description", !!c.description?.trim()],
    ["At least one module", allModules.length > 0],
    ["At least one lesson", allLessons.length > 0],
  ];
  const ready = checklist.every(([, ok]) => ok);

  return (
    <Page>
      <p className="mb-3 text-[0.88rem]">
        <Link href={p("/courses")} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"><Icon name="arrow" className="h-4 w-4 rotate-180 rtl:rotate-0" /> All courses</Link>
      </p>
      <PageHead kicker="Course" title={c.title}
        intro={(
          <span className="flex flex-wrap items-center gap-2">
            <Pill tone={TONE[c.status] ?? "neutral"}>{COURSE_STATUS_LABEL[c.status]?.split(" (")[0] ?? c.status}</Pill>
            {c.status !== "published" && <Pill tone={REVIEW_TONE[c.review_status] ?? "neutral"}>{REVIEW_LABEL[c.review_status] ?? c.review_status}</Pill>}
            {terms && <span className="text-[0.88rem]">{terms.enrollment_mode === "admission" ? "By admission" : "Open to join"} · {feeText(terms.fee_paisa, terms.fee_period)}</span>}
          </span>
        )}
        actions={(
          <>
            {siteView && <Link className={`btn btn-ghost ${SMALL_BTN}`} href={siteView}>{onWebsite ? "View on website" : "View public page"}</Link>}
            {c.status === "draft" && c.review_status !== "submitted" && <form action={submitCourseForReview}>{hidden("id")}<button className="btn btn-primary" type="submit">Submit for review</button></form>}
            {c.status === "draft" && c.review_status === "submitted" && <form action={withdrawCourseSubmission}>{hidden("id")}<button className="btn btn-ghost" type="submit">Withdraw submission</button></form>}
            {c.status === "published" && <form action={setCourseStatus}>{hidden("id")}<input type="hidden" name="status" value="draft" /><button className="btn btn-ghost" type="submit">Unpublish</button></form>}
            {c.status === "archived" && <form action={setCourseStatus}>{hidden("id")}<input type="hidden" name="status" value="draft" /><button className="btn btn-primary" type="submit">Restore as draft</button></form>}
            {c.status !== "archived" && <form action={setCourseStatus}>{hidden("id")}<input type="hidden" name="status" value="archived" /><button className="btn btn-ghost" type="submit">Archive</button></form>}
          </>
        )} />
      <Flash error={error} notice={notice} />

      {c.review_status === "changes_requested" && c.review_note && (
        <p role="status" className="mb-5 rounded-xl border border-line bg-[#fdefd0] p-4 text-[0.92rem]"><strong>The reviewer asked for changes:</strong> {c.review_note}</p>
      )}

      {stat && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Enrolled" value={stat.enrolled} icon="users" hint={stat.seats ? `${Math.max(0, stat.seats - stat.enrolled)} of ${stat.seats} seats left` : "No seat limit"} />
          <Stat label="Lessons" value={stat.lesson_count} icon="book" hint={`${allModules.length} ${allModules.length === 1 ? "module" : "modules"}`} />
          <Stat label="Certificates" value={stat.certificate_count} icon="award" hint="Issued to finishers" />
          <Stat label="Applications" value={stat.pending_admissions} icon="inbox" href={p("/admissions")} tone={stat.pending_admissions ? "warn" : "neutral"} hint={stat.pending_admissions ? "Waiting for your answer" : "None waiting"} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-6">
          <Panel title="Details" hint="What students read on the course page.">
            <form action={updateCourse} className="space-y-4">
              {hidden("id")}
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="title">Title</label><input className="field" id="title" name="title" defaultValue={c.title} required minLength={3} maxLength={160} /></div>
                <div>
                  <label className="label" htmlFor="slug">Web address</label>
                  <input className="field" id="slug" name="slug" defaultValue={c.slug} required dir="ltr" />
                  {c.status === "published" && <p className="mt-1 text-[0.84rem] text-ink-soft">Unpublish before changing the web address.</p>}
                </div>
              </div>
              <div><label className="label" htmlFor="summary">Summary</label><input className="field" id="summary" name="summary" defaultValue={c.summary ?? ""} maxLength={300} /></div>
              <div><label className="label" htmlFor="description">Description</label><textarea className="field min-h-28" id="description" name="description" defaultValue={c.description ?? ""} maxLength={5000} /></div>
              <button className="btn btn-primary" type="submit">Save details</button>
            </form>
          </Panel>

          {wantsPage && (
            <Panel title="Website page" hint="How this course looks on your public website. A box you leave empty is left off the page; nothing is filled in for you.">
              {!siteReady ? (
                <p className="text-[0.92rem] text-ink-soft">The website page settings need the latest database update (migration 52). Once it is applied, you set them here.</p>
              ) : (
                <form action={saveSitePage} className="space-y-4">
                  {hidden("id")}
                  <p className="text-[0.9rem] text-ink-soft">
                    {c.status === "published"
                      ? <>This course is live on your website at <Link className="font-semibold text-primary hover:underline" href={href(locale, `/courses/${c.slug}`)}>{`/courses/${c.slug}`}</Link>. Changes show within a minute.</>
                      : "This page appears on your website as soon as the course is published. Until then it is only here in the dashboard."}
                    {" "}The title, summary and description come from Details above. The lessons you add become what students work on, unless you write that list here.
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="sp-group">Course group</label>
                      <select className="field" id="sp-group" name="group" defaultValue={sitePage.group ?? "reading"}>
                        {GROUP_ORDER.map((g) => <option key={g} value={g}>{GROUPS[g].name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor="sp-photo">Photograph</label>
                      <select className="field" id="sp-photo" name="photo" defaultValue={sitePage.photo ?? ""}>
                        <option value="">Match the group</option>
                        {SITE_PHOTO_KEYS.map((k) => <option key={k} value={k}>{PHOTOS[k].caption}</option>)}
                      </select>
                    </div>
                    <div><label className="label" htmlFor="sp-ar">Arabic word on the card (optional)</label><input className="field" id="sp-ar" name="ar" dir="rtl" maxLength={30} defaultValue={sitePage.ar ?? ""} /></div>
                    <div><label className="label" htmlFor="sp-line">Line on the course card (optional)</label><input className="field" id="sp-line" name="line" maxLength={160} defaultValue={sitePage.line ?? ""} /></div>
                    <fieldset className="sm:col-span-2">
                      <legend className="label">Who it is for</legend>
                      <div className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
                        {AUDIENCE_ORDER.map((a) => (
                          <label key={a} className="inline-flex items-center gap-2 text-sm text-ink">
                            <input type="checkbox" name="who" value={a} defaultChecked={sitePage.who?.includes(a) ?? false} className="h-4 w-4" />
                            {AUDIENCE_LABEL[a]}
                          </label>
                        ))}
                      </div>
                      <p className="mt-1 text-[0.84rem] text-ink-soft">Tick every group the course is for. They show as tags on the course card. Every lesson is {LESSON_MINUTES} minutes.</p>
                    </fieldset>
                    <div><label className="label" htmlFor="sp-level">Level</label><input className="field" id="sp-level" name="level" maxLength={60} defaultValue={sitePage.level ?? ""} placeholder="For example: Beginner to intermediate" /></div>
                  </div>
                  <div><label className="label" htmlFor="sp-suits">Who it suits (one line each, up to 8)</label><textarea className="field min-h-24" id="sp-suits" name="suits" defaultValue={(sitePage.suits ?? []).join("\n")} /></div>
                  <div><label className="label" htmlFor="sp-work">What students work on (one line each, up to 12)</label><textarea className="field min-h-24" id="sp-work" name="work" defaultValue={(sitePage.work ?? []).join("\n")} /><p className="mt-1 text-[0.84rem] text-ink-soft">Leave empty to use your lesson titles.</p></div>
                  <div><label className="label" htmlFor="sp-lesson">What a lesson looks like</label><textarea className="field min-h-24" id="sp-lesson" name="lesson" maxLength={600} defaultValue={sitePage.lesson ?? ""} /></div>
                  <div><label className="label" htmlFor="sp-time">How long it takes</label><textarea className="field min-h-20" id="sp-time" name="time" maxLength={400} defaultValue={sitePage.time ?? ""} /></div>
                  <div><label className="label" htmlFor="sp-faq">Questions and answers (one per line, up to 8)</label><textarea className="field min-h-28" id="sp-faq" name="faq" defaultValue={faqToText(sitePage.faq)} placeholder="Is it suitable for beginners? | Yes. We start from the first letter." /><p className="mt-1 text-[0.84rem] text-ink-soft">Write the question, a bar, then the answer.</p></div>
                  <button className="btn btn-primary" type="submit">Save website page</button>
                </form>
              )}
            </Panel>
          )}

          <Panel title="How students join" hint="Open courses start the moment a student joins. A course with a fee is joined by admission: the student applies and you accept them.">
            {terms ? (
              <form action={saveCourseTerms} className="grid gap-4 sm:grid-cols-2">
                {hidden()}
                <div>
                  <label className="label" htmlFor="enrollment_mode">Joining</label>
                  <select className="field" id="enrollment_mode" name="enrollment_mode" defaultValue={terms.enrollment_mode}>
                    <option value="open">Open: students join straight away</option>
                    <option value="admission">By admission: students apply first</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="starts_on">Start date (optional)</label>
                  <input className="field" id="starts_on" name="starts_on" type="date" defaultValue={terms.starts_on?.slice(0, 10) ?? ""} />
                </div>
                <div>
                  <label className="label" htmlFor="fee_rupees">Fee in rupees</label>
                  <input className="field" id="fee_rupees" name="fee_rupees" type="number" inputMode="numeric" min={0} max={10000000} step={1} defaultValue={Math.round(terms.fee_paisa / 100)} />
                  <p className="mt-1 text-[0.84rem] text-ink-soft">Enter 0 for a free course. You collect fees from students yourself.</p>
                </div>
                <div>
                  <label className="label" htmlFor="fee_period">Charged</label>
                  <select className="field" id="fee_period" name="fee_period" defaultValue={terms.fee_period}>
                    <option value="one_time">One time</option>
                    <option value="monthly">Every month</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="seats">Seats (optional)</label>
                  <input className="field" id="seats" name="seats" type="number" inputMode="numeric" min={1} max={100000} defaultValue={terms.seats ?? ""} placeholder="No limit" />
                </div>
                <div className="flex items-end"><button className="btn btn-primary" type="submit">Save joining terms</button></div>
              </form>
            ) : (
              <p className="text-[0.92rem] text-ink-soft">Fees, seats and admission need the latest database update. Once it is applied, you set them here.</p>
            )}
          </Panel>

          <div>
            <h2 className="mb-3 font-display text-[1.5rem] text-primary-dark">Modules and lessons</h2>
            {allModules.length === 0 && <p className="mb-3 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-[0.92rem] text-ink-soft">No modules yet. A module groups lessons, for example one unit or one month. Add the first one below.</p>}
            <div className="space-y-4">
              {allModules.map((m, mi) => {
                const own = allLessons.filter((l) => l.module_id === m.id);
                return (
                  <Panel key={m.id} title={`${mi + 1}. ${m.title}`} hint={`${own.length} ${own.length === 1 ? "lesson" : "lessons"}`}
                    action={<form action={deleteModule}>{hidden("id", m.id)}<ConfirmSubmit className={`btn btn-ghost !text-danger ${SMALL_BTN}`} message="Remove this module and every lesson inside it? This cannot be undone.">Remove module</ConfirmSubmit></form>}>
                    <div className="space-y-2">
                      {own.map((l) => (
                        <details key={l.id} className="group rounded-xl border border-line bg-paper-2/40 open:bg-sheet">
                          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[0.92rem] font-semibold">
                            <Icon name={l.video_url ? "play" : "book"} className="h-4 w-4 shrink-0 text-primary" />
                            <span className="min-w-0 flex-1">{l.title}</span>
                            {l.is_preview && <Pill tone="info">Free preview</Pill>}
                            <span aria-hidden="true" className="text-[0.84rem] font-medium text-ink-soft group-open:hidden">Edit</span>
                          </summary>
                          <div className="border-t border-line px-4 pb-4 pt-3">
                            <form action={updateLesson} className="space-y-3">
                              {hidden("id", l.id)}
                              <div><label className="label" htmlFor={`t-${l.id}`}>Title</label><input className="field" id={`t-${l.id}`} name="title" defaultValue={l.title} required minLength={2} maxLength={160} /></div>
                              <div><label className="label" htmlFor={`b-${l.id}`}>Lesson text (plain text)</label><textarea className="field min-h-40" id={`b-${l.id}`} name="body" defaultValue={l.body ?? ""} maxLength={20000} /></div>
                              <div><label className="label" htmlFor={`v-${l.id}`}>Video link (optional)</label><input className="field" id={`v-${l.id}`} name="video_url" type="url" inputMode="url" maxLength={500} placeholder="https://www.youtube.com/watch?v=..." defaultValue={l.video_url ?? ""} /><p className="mt-1 text-[0.84rem] text-ink-soft">YouTube, Vimeo or Bunny Stream, https only.</p></div>
                              <div><label className="label">Linked book</label>{bookSelect(l.resource_id)}</div>
                              <div className="flex flex-wrap items-center gap-4">
                                <label className="flex items-center gap-2 text-[0.9rem]"><input type="checkbox" name="is_preview" defaultChecked={l.is_preview} /> Free preview</label>
                                <label className="flex items-center gap-2 text-[0.9rem]">Order <input className="field !w-20" type="number" name="position" min={0} max={9999} defaultValue={l.position} /></label>
                              </div>
                              <button className="btn btn-primary" type="submit">Save lesson</button>
                            </form>
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                              <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.88rem]">
                                <Link className="font-semibold text-primary hover:underline" href={p(`/courses/${c.slug}/lessons/${l.id}/quiz`)}>Quiz for this lesson</Link>
                                <Link className="font-semibold text-primary hover:underline" href={p(`/courses/${c.slug}/lessons/${l.id}/assignment`)}>Assignment and marking</Link>
                              </p>
                              <form action={deleteLesson}>{hidden("id", l.id)}<ConfirmSubmit className={`btn btn-ghost !text-danger ${SMALL_BTN}`} message="Delete this lesson? This cannot be undone.">Delete lesson</ConfirmSubmit></form>
                            </div>
                          </div>
                        </details>
                      ))}
                    </div>
                    <details className="mt-3 rounded-xl border border-dashed border-line">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[0.92rem] font-semibold text-primary"><Icon name="plus" className="h-4 w-4" /> Add a lesson</summary>
                      <form action={addLesson} className="space-y-3 border-t border-line px-4 pb-4 pt-3">
                        {hidden()}<input type="hidden" name="module_id" value={m.id} />
                        <div><label className="label" htmlFor={`nt-${m.id}`}>Title</label><input className="field" id={`nt-${m.id}`} name="title" required minLength={2} maxLength={160} /></div>
                        <div><label className="label" htmlFor={`nb-${m.id}`}>Lesson text (plain text)</label><textarea className="field min-h-32" id={`nb-${m.id}`} name="body" maxLength={20000} /></div>
                        <div><label className="label" htmlFor={`nv-${m.id}`}>Video link (optional)</label><input className="field" id={`nv-${m.id}`} name="video_url" type="url" inputMode="url" maxLength={500} placeholder="https://www.youtube.com/watch?v=..." /><p className="mt-1 text-[0.84rem] text-ink-soft">YouTube, Vimeo or Bunny Stream, https only.</p></div>
                        <div><label className="label">Linked book</label>{bookSelect(null)}</div>
                        <label className="flex items-center gap-2 text-[0.9rem]"><input type="checkbox" name="is_preview" /> Free preview</label>
                        <button className="btn btn-primary" type="submit">Add lesson</button>
                      </form>
                    </details>
                  </Panel>
                );
              })}
            </div>

            <Panel title="Add a module" className="mt-4">
              <form action={addModule} className="flex flex-wrap items-end gap-3">
                {hidden()}
                <div className="min-w-60 flex-1"><label className="label" htmlFor="module-title">Module title</label><input className="field" id="module-title" name="title" required minLength={2} maxLength={160} /></div>
                <button className="btn btn-primary" type="submit">Add module</button>
              </form>
            </Panel>
          </div>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24">
          <Panel title="Before you publish" hint={ready ? "Everything is in place." : "A complete course is easier to approve."}>
            <ul className="space-y-2 text-[0.92rem]">
              {checklist.map(([label, ok]) => (
                <li key={label} className="flex items-center gap-2.5">
                  <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${ok ? "bg-[#e1f2e8] text-[#14623a]" : "border border-line text-transparent"}`}><Icon name="check" className="h-3 w-3" /></span>
                  <span className={ok ? "" : "text-ink-soft"}>{label}<span className="sr-only">{ok ? ": done" : ": not done yet"}</span></span>
                </li>
              ))}
            </ul>
            {c.status === "draft" && c.review_status !== "submitted" && (
              <p className="mt-4 text-[0.85rem] text-ink-soft">When you submit, the platform team reviews the course and publishes it on your page.</p>
            )}
          </Panel>

          <Panel title="Share this course" hint={onWebsite ? "This is the course's page on your website." : terms?.enrollment_mode === "admission" ? "Students who open this link go straight to the application." : "Students who open this link see the course page."}>
            {c.status === "published" || onWebsite ? (
              <div className="space-y-3">
                <input readOnly value={shareUrl} dir="ltr" aria-label="Course link" className="field !text-[0.85rem]" />
                <CopyButton text={shareUrl} label="Copy course link" />
              </div>
            ) : (
              <p className="text-[0.9rem] text-ink-soft">The link works once the course is published.</p>
            )}
          </Panel>
        </aside>
      </div>
    </Page>
  );
}
