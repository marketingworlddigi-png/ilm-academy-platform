import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { Icon } from "@/components/dash/icons";
import { can, getStudents, isHouseAcademy, requireScope } from "@/modules/academy-platform/data";
import { getEnquiryInbox } from "@/modules/academy-platform/engagement";
import { ENQUIRY_KINDS, ENQUIRY_KIND_LABEL, enquiryBody, enquiryKind, parseRequest, type EnquiryKind, type EnquiryRow } from "@/modules/academy-platform/engagement-labels";
import { ONE_TO_ONE_LABEL } from "@/modules/academy-platform/one-to-one";
import { ago, currentTime, fmtDay, whatsappLink } from "@/modules/academy-platform/format";
import { sameName } from "@/modules/academy-platform/student-add";
import { deleteEnquiryStaff, handleEnquiry } from "../../../academy-engagement-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Requests and questions", robots: { index: false, follow: false } };

const KIND_TONE: Record<EnquiryKind, "gold" | "ok" | "neutral"> = { trial: "gold", enroll: "ok", question: "neutral" };
const KIND_FILTER_LABEL: Record<EnquiryKind, string> = { trial: "Free trial", enroll: "Enrollment", question: "Questions" };

export default async function EnquiriesPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/enquiries">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, access, migrated } = await requireScope(locale, slug, "admissions");
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  // On the academy's own website a free-trial form, an enrollment form and a contact form all land here, so the owner can tell them apart.
  const house = isHouseAcademy(academy.slug);
  // Turning a request into a student needs the students permission as well as the admissions one this page asks for.
  const canAdd = can(access, "students");
  const filter: EnquiryKind | "all" = house && ENQUIRY_KINDS.some((k) => k === sp.type) ? (sp.type as EnquiryKind) : "all";
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const rows = migrated ? await getEnquiryInbox(academy.id) : null;
  if (!rows) {
    return (
      <Page>
        <PageHead kicker={house ? "Requests" : "Questions"} title={house ? "Trial and enrollment requests" : "Questions from visitors"} />
        <Empty icon="alert" title="Questions need the latest database update">Once it is applied, visitors can send questions from your public page and they appear here.</Empty>
      </Page>
    );
  }

  const now = currentTime();
  // A request that already became a student says so, instead of offering the button again. It is matched on the email address AND the
  // name, because one email can now carry several people (a family): only the person with this request's name is "this request".
  const students = canAdd ? await getStudents(academy.id) : null;
  const isStudent = (r: EnquiryRow) => {
    const email = r.email?.trim().toLowerCase();
    return !!email && (students ?? []).some((s) => s.status !== "removed" && (s.email ?? "").toLowerCase() === email && sameName(s.full_name, r.full_name));
  };
  const allWaiting = rows.filter((r) => r.status === "new");
  const allDone = rows.filter((r) => r.status === "handled");
  const oldest = allWaiting.length ? allWaiting[0].created_at : null;
  const shown = filter === "all" ? rows : rows.filter((r) => enquiryKind(r.message) === filter);
  const waiting = shown.filter((r) => r.status === "new");
  const done = shown.filter((r) => r.status === "handled");
  const kindCount = (k: EnquiryKind) => rows.filter((r) => enquiryKind(r.message) === k).length;
  const hidden = { locale, academy_id: academy.id };

  const hiddenFields = (id: string) => (
    <>
      <input type="hidden" name="locale" value={hidden.locale} /><input type="hidden" name="academy_id" value={hidden.academy_id} /><input type="hidden" name="id" value={id} />
    </>
  );

  /** The kind of class the visitor asked for, so a one-to-one request is seen at a glance (it needs no batch, only a teacher and a time). */
  const formatPill = (r: EnquiryRow) => {
    const format = parseRequest(r.message)?.format;
    if (!format || format.toLowerCase().startsWith("not sure")) return null;
    return <Pill tone={format === ONE_TO_ONE_LABEL ? "info" : "neutral"}>{format}</Pill>;
  };

  /** How to reach the visitor: one button for each way they gave. */
  const reach = (r: EnquiryRow) => {
    const about = { trial: "your free trial request", enroll: "your enrollment request", question: "your question" }[enquiryKind(r.message)];
    const wa = whatsappLink(r.phone, `Hello ${r.full_name}, this is ${academy.name}. About ${about}: `);
    const phone = r.phone?.replace(/[^+\d]/g, "") ?? "";
    const link = "inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:bg-paper-2";
    return (
      <div className="flex flex-wrap items-center gap-2">
        {wa && <a className={link} href={wa} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" className="size-4" />WhatsApp</a>}
        {r.phone && <a className={link} href={`tel:${phone}`}><span dir="ltr" className="tabular-nums">{r.phone}</span></a>}
        {r.email && <a className={link} href={`mailto:${r.email}`}><Icon name="mail" className="size-4" /><span dir="ltr">{r.email}</span></a>}
        {canAdd && (isStudent(r)
          ? <Pill tone="ok">Already a student</Pill>
          : <Link className={link} href={p(`/students/new?request=${r.id}`)}><Icon name="plus" className="size-4" />Add as student</Link>)}
      </div>
    );
  };

  // Deleting is permanent and nothing keeps a copy, so it is kept out of sight: it only appears after opening More,
  // and even then it sits behind a warning and a red button that says what it does.
  const remove = (r: EnquiryRow) => (
    <details className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-lg px-1 py-1 text-sm font-semibold text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">
        More
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <form action={deleteEnquiryStaff} className="mt-2 flex flex-col gap-3 rounded-xl border border-danger/30 bg-danger/5 p-3 sm:flex-row sm:items-center">
        {hiddenFields(r.id)}
        <p className="min-w-0 flex-1 text-[0.9rem] text-ink-soft">
          Delete this {house ? "request" : "question"}? It is removed for good and cannot be brought back. To only clear it from the waiting list, use Mark as answered instead.
        </p>
        <button type="submit" className="btn btn-ghost shrink-0 !px-3 !py-1.5 text-[0.85rem] font-semibold text-danger">Delete for good</button>
      </form>
    </details>
  );

  return (
    <Page>
      {house ? (
        <PageHead kicker="Requests" title="Trial and enrollment requests"
          intro="Everyone who asks for a free trial class, asks to enroll, or sends a question from your website lands here, with the ones waiting longest at the top. Reply on WhatsApp, by phone or by email, then mark it as answered. You get a notice when a new one arrives." />
      ) : (
        <PageHead kicker="Questions" title="Questions from visitors"
          intro="People who are not students yet can ask a question from your public page. Reply on WhatsApp, by phone or by email, then mark it as answered. You get a notice when a new question arrives." />
      )}
      <Flash error={error} notice={notice} />

      {rows.length === 0 ? (
        <Empty icon="mail" title={house ? "No requests yet" : "No questions yet"}>{house ? "When someone asks for a free trial class, enrolls or sends a question on your website, it appears here with their phone number or email." : "When a visitor asks a question on your public page, it appears here with their phone number or email."}</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Waiting for a reply" value={allWaiting.length} hint={oldest ? `oldest asked ${ago(oldest, now)}` : "nothing is waiting"} icon="inbox" tone={allWaiting.length ? "warn" : "neutral"} />
            <Stat label="Answered" value={allDone.length} hint={house ? "requests you have marked as answered" : "questions you have marked as answered"} icon="check" />
            <Stat label="Total kept" value={rows.length} hint="delete old ones when you no longer need them" icon="mail" />
          </div>

          {house && (
            <nav aria-label="Filter by kind of request" className="mt-5 flex flex-wrap gap-2">
              {([["all", "All", rows.length], ...ENQUIRY_KINDS.map((k) => [k, KIND_FILTER_LABEL[k], kindCount(k)] as const)] as const).map(([k, label, n]) => (
                <Link key={k} href={p(`/enquiries${k === "all" ? "" : `?type=${k}`}`)} aria-current={filter === k ? "page" : undefined}
                  className={`rounded-full border px-4 py-1.5 text-[0.88rem] font-semibold transition-colors ${filter === k ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50"}`}>
                  {label} <span className={filter === k ? "text-white/75" : "text-muted"}>{n}</span>
                </Link>
              ))}
            </nav>
          )}

          <div className="mt-6 space-y-6">
            <Panel title="Waiting for a reply" hint={waiting.length ? "Oldest first, so nobody is left waiting." : undefined}>
              {waiting.length === 0 ? (
                <p className="text-sm text-ink-soft">{filter === "all" ? (house ? "Every request has been answered." : "Every question has been answered.") : "Nothing is waiting in this group."}</p>
              ) : (
                <ul className="space-y-5 divide-y divide-line">
                  {waiting.map((r) => (
                    <li key={r.id} className="space-y-3 pt-5 first:pt-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">{r.full_name}{house && <Pill tone={KIND_TONE[enquiryKind(r.message)]}>{ENQUIRY_KIND_LABEL[enquiryKind(r.message)]}</Pill>}{house && formatPill(r)}</p>
                        <p className="text-sm text-ink-soft">Asked {ago(r.created_at, now)}</p>
                      </div>
                      {r.course_title && <p><Pill tone="info">About: {r.course_title}</Pill></p>}
                      <p className="whitespace-pre-line rounded-xl bg-paper-2 p-3 text-[0.95rem] leading-relaxed">{enquiryBody(r.message)}</p>
                      {reach(r)}
                      <form action={handleEnquiry} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                        {hiddenFields(r.id)}<input type="hidden" name="handled" value="1" />
                        <div className="min-w-0 flex-1">
                          <label className="label" htmlFor={`en-note-${r.id}`}>Note for your team (optional)</label>
                          <input className="field" id={`en-note-${r.id}`} name="note" maxLength={500} placeholder="For example: Called on Monday, will join the evening batch" />
                        </div>
                        <button className="btn btn-primary" type="submit">Mark as answered</button>
                      </form>
                      {remove(r)}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            {done.length > 0 && (
              <Panel title="Answered" hint="Newest first." flush>
                <ul className="divide-y divide-line">
                  {done.map((r) => (
                    <li key={r.id} className="space-y-3 px-5 py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <p className="flex flex-wrap items-center gap-2 font-semibold">{r.full_name}{house && <Pill tone={KIND_TONE[enquiryKind(r.message)]}>{ENQUIRY_KIND_LABEL[enquiryKind(r.message)]}</Pill>}{house && formatPill(r)}{r.course_title && <span className="font-normal text-ink-soft">&middot; {r.course_title}</span>}</p>
                        <p className="text-sm text-ink-soft">Asked {fmtDay(r.created_at)} &middot; answered {fmtDay(r.handled_at)}</p>
                      </div>
                      <p className="whitespace-pre-line text-[0.95rem] text-ink-soft">{enquiryBody(r.message)}</p>
                      {r.note && <p className="rounded-xl bg-paper-2 p-3 text-sm"><span className="font-semibold">Note:</span> {r.note}</p>}
                      {reach(r)}
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <form action={handleEnquiry}>
                          {hiddenFields(r.id)}<input type="hidden" name="handled" value="0" />
                          <button type="submit" className="text-sm font-semibold text-primary underline underline-offset-2">Move back to waiting</button>
                        </form>
                        {remove(r)}
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        </>
      )}
    </Page>
  );
}
