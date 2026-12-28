import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill, Stat, TD, TH } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getHifzOverview } from "@/modules/academy-platform/hifz";
import { shiftDay } from "@/modules/academy-platform/hifz-labels";
import { currentTime, dayKey, fmtDay } from "@/modules/academy-platform/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hifz diary", robots: { index: false, follow: false } };

/** A student with no entry for this many days is flagged, so nobody is quietly missed. */
const QUIET_DAYS = 7;

export default async function HifzOverviewPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/hifz">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  const { error, notice } = flashFrom(await searchParams);

  const rows = migrated ? await getHifzOverview(academy.id) : null;
  if (!rows) {
    return (
      <Page>
        <PageHead kicker="Hifz diary" title="Daily Hifz diary" />
        <Empty icon="alert" title="The Hifz diary needs the latest database update">Once it is applied, you can record sabaq, sabqi and manzil for each student, and students and parents can read it.</Empty>
      </Page>
    );
  }

  const today = dayKey(new Date(currentTime()).toISOString());
  const quietSince = shiftDay(today, -QUIET_DAYS);
  const quiet = (r: (typeof rows)[number]) => r.last_entry_on === null || r.last_entry_on <= quietSince;
  const missed = rows.filter(quiet);
  const recorded = rows.filter((r) => r.days_30 > 0).length;
  const totalLines = rows.reduce((s, r) => s + r.sabaq_lines_30, 0);
  // Those who need a look first: quiet ones, then the ones with the most weak entries.
  const ordered = [...rows].sort((a, b) => Number(quiet(b)) - Number(quiet(a)) || b.weak_30 - a.weak_30 || a.full_name.localeCompare(b.full_name));

  return (
    <Page>
      <PageHead kicker="Hifz diary" title="Daily Hifz diary"
        intro="Record what each student recited today: the new lesson (sabaq), recent revision (sabqi) and older revision (manzil). Students and linked parents can read it." />
      <Flash error={error} notice={notice} />

      {rows.length === 0 ? (
        <Empty icon="users" title="No active students yet">Students appear here once they have joined your academy.</Empty>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Students with a diary entry" value={recorded} hint={`of ${rows.length} active, in the last 30 days`} icon="book" />
            <Stat label="New lines learnt" value={totalLines.toLocaleString("en-PK")} hint="sabaq, all students, last 30 days" icon="activity" />
            <Stat label={`Nothing recorded for ${QUIET_DAYS}+ days`} value={missed.length} hint={missed.length ? "listed first below" : "everyone is up to date"} icon="clock" tone={missed.length ? "warn" : "neutral"} />
          </div>

          <div className="mt-6">
            <Panel title="Students" hint="Open a student to write today's diary or read the history." flush>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={TH}>Student</th><th className={TH}>Last entry</th><th className={TH}>Last sabaq</th>
                      <th className={`${TH} text-end`}>Days (30)</th><th className={`${TH} text-end`}>New lines (30)</th><th className={`${TH} text-end`}>Weak (30)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {ordered.map((r) => (
                      <tr key={r.student_id}>
                        <td className={TD}>
                          <Link className="font-semibold text-primary underline-offset-2 hover:underline" href={href(locale, `/academy/${academy.slug}/hifz/${r.student_id}`)}>{r.full_name}</Link>
                        </td>
                        <td className={TD}>
                          {r.last_entry_on ? fmtDay(r.last_entry_on) : <span className="text-ink-soft">Never</span>}
                          {quiet(r) && <span className="ms-2 align-middle"><Pill tone="warn">Quiet</Pill></span>}
                        </td>
                        <td className={TD}>{r.last_sabaq_on ? fmtDay(r.last_sabaq_on) : <span className="text-ink-soft">-</span>}</td>
                        <td className={`${TD} text-end tabular-nums`}>{r.days_30}</td>
                        <td className={`${TD} text-end tabular-nums`}>{r.sabaq_lines_30}</td>
                        <td className={`${TD} text-end tabular-nums`}>{r.weak_30 > 0 ? <Pill tone="bad">{r.weak_30}</Pill> : <span className="text-ink-soft">0</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </>
      )}
    </Page>
  );
}
