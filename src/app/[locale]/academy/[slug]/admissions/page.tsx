import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Facts, Page, PageHead, Panel, Pill, type Tone } from "@/components/dash/ui";
import { getAdmissions, isHouseAcademy, requireScope } from "@/modules/academy-platform/data";
import { houseSharePaths } from "@/modules/academy-platform/site-courses";
import { admissionFacts } from "@/modules/academy-platform/admission-view";
import { ADMISSION_LABEL, ago, fmtDay, initials, whatsappLink } from "@/modules/academy-platform/format";
import { decideAdmission } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admissions", robots: { index: false, follow: false } };

const TONE: Record<string, Tone> = { new: "gold", contacted: "info", approved: "ok", rejected: "bad", withdrawn: "neutral" };
const FILTERS = [["open", "Waiting"], ["approved", "Approved"], ["rejected", "Declined"], ["all", "All"]] as const;

export default async function AdmissionsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/admissions">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "admissions");
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const filter = FILTERS.some(([k]) => k === sp.show) ? String(sp.show) : "open";
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const all = migrated ? await getAdmissions(academy.id) : null;
  if (!all) {
    return (
      <Page>
        <PageHead kicker="Admissions" title="Applications" />
        <Empty icon="alert" title="Admissions need the latest database update">Once the update is applied, applications from your students will appear here.</Empty>
      </Page>
    );
  }

  const count = (f: string) => all.filter((a) => (f === "open" ? a.status === "new" || a.status === "contacted" : f === "all" ? true : a.status === f)).length;
  const rows = all.filter((a) => (filter === "open" ? a.status === "new" || a.status === "contacted" : filter === "all" ? true : a.status === filter));
  // On the academy website the owner's own academy takes students through the public enroll form; /apply/{slug} is switched off there.
  const own = houseSharePaths(locale, isHouseAcademy(academy.slug));
  const applyPath = own ? own.apply : href(locale, `/apply/${academy.slug}`);
  const link = absoluteUrl(applyPath);

  return (
    <Page>
      <PageHead kicker="Admissions" title="Applications"
        intro="Students who ask to join a course by admission. Reply on WhatsApp, then approve to give them access, or decline."
        actions={<Link className="btn btn-ghost" href={applyPath}><Icon name="external" className="h-4 w-4" /> {own ? "Open the enroll form" : "Open the application form"}</Link>} />
      <Flash error={error} notice={notice} />

      <nav aria-label="Filter applications" className="mt-5 flex flex-wrap gap-2">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={p(`/admissions${k === "open" ? "" : `?show=${k}`}`)} aria-current={filter === k ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-[0.88rem] font-semibold transition-colors ${filter === k ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50"}`}>
            {label} <span className={filter === k ? "text-white/75" : "text-muted"}>{count(k)}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-5 space-y-3">
        {rows.length === 0 ? (
          <Empty icon="inbox" title={filter === "open" ? "No applications waiting" : "Nothing here yet"}>
            {filter === "open" ? "When a student applies through your page, it appears here and in your overview." : "Applications you have handled are listed here."}
          </Empty>
        ) : rows.map((a) => {
          const facts = admissionFacts(a.details);
          const wa = whatsappLink(a.phone, `Assalamu alaikum ${a.full_name}, this is ${academy.name}. Thank you for applying${a.courses ? ` for ${a.courses.title}` : ""}.`);
          const decided = a.status === "approved" || a.status === "rejected" || a.status === "withdrawn";
          return (
            <details key={a.id} open={rows.length <= 2 && !decided} className="group rounded-2xl border border-line bg-sheet shadow-[0_1px_0_rgba(8,50,63,0.04)]">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 [&::-webkit-details-marker]:hidden sm:px-5">
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#dff0f3] font-display text-[1.05rem] text-primary-dark">{initials(a.full_name)}</span>
                <span className="min-w-0 flex-1 basis-48">
                  <span className="block truncate font-semibold">{a.full_name}</span>
                  <span className="block truncate text-[0.82rem] text-ink-soft">{a.courses?.title ?? "General enquiry"} · {ago(a.created_at)}</span>
                </span>
                {a.whatsapp_verified && <Pill tone="ok">WhatsApp verified</Pill>}
                <Pill tone={TONE[a.status] ?? "neutral"}>{ADMISSION_LABEL[a.status] ?? a.status}</Pill>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
              </summary>

              <div className="grid gap-6 border-t border-line px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="space-y-4">
                  <Facts rows={[
                    ["Phone", <bdi key="p" dir="ltr">{a.phone}</bdi>],
                    ["Applied", fmtDay(a.created_at)],
                    ...facts,
                    ...(a.decided_at ? [["Decided", fmtDay(a.decided_at)] as [string, string]] : []),
                  ]} />
                  {a.message && (
                    <div>
                      <p className="text-[0.84rem] font-bold uppercase tracking-[0.12em] text-ink-soft">Their message</p>
                      <p className="mt-1 whitespace-pre-wrap rounded-lg bg-paper-2 p-3 text-[0.92rem]">{a.message}</p>
                    </div>
                  )}
                  {a.staff_note && (
                    <div>
                      <p className="text-[0.84rem] font-bold uppercase tracking-[0.12em] text-ink-soft">Your note</p>
                      <p className="mt-1 whitespace-pre-wrap text-[0.92rem]">{a.staff_note}</p>
                    </div>
                  )}
                  {!a.whatsapp_verified && <p className="text-[0.82rem] text-ink-soft">This number was not checked by a WhatsApp code. Confirm it when you message them.</p>}
                </div>

                <div>
                  {wa && <a className="btn btn-ghost mb-4 inline-flex items-center gap-2" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" className="h-4 w-4" /> Message on WhatsApp</a>}
                  {decided ? (
                    <p className="text-[0.9rem] text-ink-soft">
                      {a.status === "approved" ? "Approved. The student has access to the course." : a.status === "rejected" ? "This application was declined." : "The student withdrew this application."}
                    </p>
                  ) : (
                    <form action={decideAdmission} className="space-y-3">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="academy_id" value={academy.id} />
                      <input type="hidden" name="admission_id" value={a.id} />
                      <div>
                        <label className="label" htmlFor={`note-${a.id}`}>Note for your records (optional)</label>
                        <textarea className="field" id={`note-${a.id}`} name="note" rows={2} maxLength={500} defaultValue={a.staff_note ?? ""} />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button className="btn btn-primary" type="submit" name="decision" value="approved">Approve</button>
                        {a.status === "new" && <button className="btn btn-ghost" type="submit" name="decision" value="contacted">Mark as contacted</button>}
                        <button className="btn btn-ghost text-danger" type="submit" name="decision" value="rejected">Decline</button>
                      </div>
                      <p className="text-[0.84rem] text-ink-soft">Approving enrols them in the course at once. Their fee is between you and them.</p>
                    </form>
                  )}
                </div>
              </div>
            </details>
          );
        })}
      </div>

      <Panel className="mt-8" title={own ? "Your enroll link" : "Your application link"} hint={own ? "Anyone can open it, no sign-in needed. They send the enroll form and it arrives under Requests, where you reply and add them as a student." : "Anyone can open it. They sign in, answer a few questions and you receive the application here."}>
        <p className="break-all rounded-lg bg-paper-2 px-3 py-2 text-[0.85rem] font-medium" dir="ltr">{link}</p>
      </Panel>
    </Page>
  );
}
