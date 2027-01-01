import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { Flash, flashFrom } from "@/components/admin/ui";
import { CopyButton } from "@/components/dash/copy-button";
import { Empty, Page, PageHead, Panel, Pill, TD, TH } from "@/components/dash/ui";
import { getBilling, requireScope } from "@/modules/academy-platform/data";
import { getStudentDirectory } from "@/modules/academy-platform/classroom";
import { getParentLinks } from "@/modules/academy-platform/parents";
import { RELATIONS, RELATION_LABEL, showCode } from "@/modules/academy-platform/parent-labels";
import { fmtDay } from "@/modules/academy-platform/format";
import { createParentCode, endParentLink } from "../../../academy-parents-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Parents", robots: { index: false, follow: false } };

export default async function ParentsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/parents">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, supabase, migrated } = await requireScope(locale, slug, "students");
  const { error, notice } = flashFrom(await searchParams);

  const links = migrated ? await getParentLinks(academy.id) : null;
  if (!links) {
    return (
      <Page>
        <PageHead kicker="Parents" title="Parents following their child" />
        <Empty icon="alert" title="The parent view needs the latest database update">Once it is applied, you can give a parent a code so they can follow their child&rsquo;s attendance, fees and report cards.</Empty>
      </Page>
    );
  }

  // The plan decides whether parents may be linked. Read apart so an older database simply shows the page as available.
  const billing = await getBilling(academy.id);
  let allowed = true;
  if (billing) {
    const { data: plan, error: planError } = await supabase.from("academy_plans").select("parent_view").eq("id", billing.plan.id).maybeSingle();
    if (!planError) allowed = !!plan?.parent_view;
  }

  const directory = (await getStudentDirectory(academy.id)) ?? [];
  const students = directory.filter((s) => s.status === "active").sort((a, b) => a.full_name.localeCompare(b.full_name));
  const waiting = links.filter((l) => l.status === "pending");
  const lapsed = links.filter((l) => l.status === "expired");
  const active = links.filter((l) => l.status === "active");
  const entry = absoluteUrl(href(locale, "/parent"));
  const words = (name: string, code: string) =>
    `Assalamu alaikum. You can now follow ${name} at ${academy.name}: attendance, fees and report cards.\n\n1. Open ${entry}\n2. Sign in, or create a free account\n3. Enter this code: ${showCode(code)}\n\nThe code works once and lapses in 14 days.`;

  return (
    <Page>
      <PageHead kicker="Parents" title="Parents following their child"
        intro="Give a parent a one-time code. They sign in, enter it, and can then see their child's attendance, fees and report cards. They cannot change anything." />
      <Flash error={error} notice={notice} />

      {!allowed && (
        <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">
          Your plan does not include the parent view. <Link className="font-semibold text-primary underline" href={href(locale, `/academy/${academy.slug}/billing`)}>See plans</Link> to add it. Parents who were linked earlier cannot see anything until then.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Linked parents" flush>
            {active.length === 0 ? (
              <div className="px-5 pb-5"><Empty icon="users" title="No parent is linked yet">Make a code on the right and send it to a parent.</Empty></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm">
                  <thead><tr className="border-b border-line"><th className={TH}>Parent</th><th className={TH}>Student</th><th className={TH}>Since</th><th className={TH}><span className="sr-only">Action</span></th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {active.map((l) => (
                      <tr key={l.link_id}>
                        <td className={TD}><span className="block font-semibold">{l.parent_name || "Parent"}</span><span className="text-[0.82rem] text-ink-soft">{RELATION_LABEL[l.relation]}</span></td>
                        <td className={TD}>{l.student_name}</td>
                        <td className={TD}>{fmtDay(l.claimed_at)}</td>
                        <td className={`${TD} text-end`}>
                          <form action={endParentLink}>
                            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="link_id" value={l.link_id} />
                            <button className="btn btn-ghost" type="submit">Remove access</button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Codes waiting to be used" hint="Each code works once. Send it to the parent by WhatsApp or text message." flush>
            {waiting.length === 0 && lapsed.length === 0 ? (
              <div className="px-5 pb-5"><Empty icon="inbox" title="No codes waiting">Codes you make appear here until the parent uses them.</Empty></div>
            ) : (
              <ul className="divide-y divide-line">
                {waiting.map((l) => (
                  <li key={l.link_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block font-mono text-lg font-bold tracking-[0.14em]">{l.code ? showCode(l.code) : ""}</span>
                      <span className="block truncate text-[0.82rem] text-ink-soft">{RELATION_LABEL[l.relation]} of {l.student_name} · valid until {fmtDay(l.expires_at)}</span>
                    </span>
                    {l.code && <CopyButton text={words(l.student_name, l.code)} label="Copy message" />}
                    <form action={endParentLink}>
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="link_id" value={l.link_id} />
                      <button className="btn btn-ghost" type="submit">Cancel code</button>
                    </form>
                  </li>
                ))}
                {lapsed.map((l) => (
                  <li key={l.link_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-ink-soft">
                    <span className="min-w-0 flex-1 basis-48 truncate">{RELATION_LABEL[l.relation]} of {l.student_name}</span>
                    <Pill tone="neutral">Lapsed {fmtDay(l.expires_at)}</Pill>
                    <form action={endParentLink}>
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="link_id" value={l.link_id} />
                      <button className="btn btn-ghost" type="submit">Clear</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="Make a code" hint="Up to four parents can follow one student.">
          {students.length === 0 ? (
            <Empty icon="users" title="No active students yet">A code can be made once a student has joined.</Empty>
          ) : (
            <form action={createParentCode} className="space-y-3">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
              <div>
                <label className="label" htmlFor="pc-student">Student</label>
                <select className="field" id="pc-student" name="student_id" required defaultValue="">
                  <option value="" disabled>Choose a student</option>
                  {students.map((s) => <option key={s.user_id} value={s.user_id}>{s.full_name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="pc-rel">This person is the student&rsquo;s</label>
                <select className="field" id="pc-rel" name="relation" defaultValue="guardian">
                  {RELATIONS.map((r) => <option key={r} value={r}>{RELATION_LABEL[r]}</option>)}
                </select>
              </div>
              <button className="btn btn-primary" type="submit" disabled={!allowed}>Make a code</button>
              {!allowed && <p className="text-[0.84rem] text-ink-soft">Not available on your current plan.</p>}
            </form>
          )}
        </Panel>
      </div>
    </Page>
  );
}
