import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { idSchema } from "@/modules/catalog/schemas";
import { requireScope } from "@/modules/academy-platform/data";
import { getHifzDiary, getHifzOverview } from "@/modules/academy-platform/hifz";
import { HIFZ_KINDS, HIFZ_QUALITIES, KIND_LABEL, QUALITY_LABEL, groupByDay, shiftDay, summarize, type HifzEntry, type HifzKind, type HifzQuality } from "@/modules/academy-platform/hifz-labels";
import { currentTime, dayKey, fmtDay } from "@/modules/academy-platform/format";
import { saveHifzDay } from "../../../../academy-hifz-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hifz diary", robots: { index: false, follow: false } };

const QUALITY_TONE: Record<HifzQuality, "ok" | "info" | "warn" | "bad"> = { excellent: "ok", good: "info", fair: "warn", weak: "bad" };
const PLACEHOLDER: Record<HifzKind, string> = {
  sabaq: "For example: Surah Al-Baqarah, ayah 1 to 20",
  sabqi: "For example: Surah Al-Baqarah, ayah 1 to 60",
  manzil: "For example: Para 29",
};

export default async function HifzStudentPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/hifz/[student]">) {
  const { locale, slug, student } = await params;
  if (!isLocale(locale)) notFound();
  const id = idSchema.safeParse(student);
  if (!id.success) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const base = href(locale, `/academy/${academy.slug}/hifz`);
  if (!migrated) notFound();

  const [overview, diary] = await Promise.all([getHifzOverview(academy.id), getHifzDiary(academy.id, id.data)]);
  const person = overview?.find((r) => r.student_id === id.data);
  if (!overview || !diary || !person) notFound();

  // The day being written: today unless ?date= names a day inside the window the database accepts.
  const today = dayKey(new Date(currentTime()).toISOString());
  const earliest = shiftDay(today, -365);
  const asked = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const date = asked > today ? today : asked < earliest ? earliest : asked;
  const forDay = new Map<HifzKind, HifzEntry>(diary.filter((e) => e.entry_date === date).map((e) => [e.kind, e]));
  const days = groupByDay(diary);
  const sum = summarize(diary, today);
  const previous = date > earliest ? shiftDay(date, -1) : null;
  const next = date < today ? shiftDay(date, 1) : null;

  return (
    <Page>
      <p className="mb-3 text-sm"><Link className="text-ink-soft underline" href={base}>All students</Link></p>
      <PageHead kicker="Hifz diary" title={person.full_name} intro="Write what was recited. Leave a row empty if that part was not done. Saving again for the same day replaces what was there." />
      <Flash error={error} notice={notice} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Days recorded" value={sum.days} hint="in the last 30 days" icon="book" />
        <Stat label="New lines learnt" value={sum.sabaqLines} hint="sabaq, last 30 days" icon="activity" />
        <Stat label="Last sabaq" value={sum.lastSabaq ? fmtDay(sum.lastSabaq) : "None yet"} icon="clock" tone={sum.weak > 0 ? "warn" : "neutral"} hint={sum.weak > 0 ? `${sum.weak} weak in the last 30 days` : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel title={`Diary for ${fmtDay(date)}`} hint={date === today ? "Today" : undefined}>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <form method="get" className="flex flex-wrap items-end gap-2">
              <div>
                <label className="label" htmlFor="hz-date">Day</label>
                <input className="field" id="hz-date" type="date" name="date" defaultValue={date} min={earliest} max={today} required />
              </div>
              <button className="btn btn-ghost" type="submit">Open day</button>
            </form>
            <span className="flex gap-2 pb-1 text-sm">
              {previous && <Link className="text-primary underline" href={`${base}/${id.data}?date=${previous}`}>Day before</Link>}
              {next && <Link className="text-primary underline" href={`${base}/${id.data}?date=${next}`}>Next day</Link>}
            </span>
          </div>

          <form action={saveHifzDay} className="space-y-5">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
            <input type="hidden" name="student_id" value={id.data} /><input type="hidden" name="entry_date" value={date} />
            {HIFZ_KINDS.map((kind) => {
              const e = forDay.get(kind);
              return (
                <fieldset key={kind} className="rounded-xl border border-line p-4">
                  <legend className="px-1 text-sm font-bold text-primary-dark">{KIND_LABEL[kind]}</legend>
                  {e && <input type="hidden" name={`${kind}_id`} value={e.id} />}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="label" htmlFor={`hz-${kind}-portion`}>What was recited</label>
                      <input className="field" id={`hz-${kind}-portion`} name={`${kind}_portion`} maxLength={120} defaultValue={e?.portion ?? ""} placeholder={PLACEHOLDER[kind]} autoComplete="off" />
                    </div>
                    <div>
                      <label className="label" htmlFor={`hz-${kind}-quality`}>How it went</label>
                      <select className="field" id={`hz-${kind}-quality`} name={`${kind}_quality`} defaultValue={e?.quality ?? "good"}>
                        {HIFZ_QUALITIES.map((q) => <option key={q} value={q}>{QUALITY_LABEL[q]}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label" htmlFor={`hz-${kind}-lines`}>Lines</label>
                        <input className="field" id={`hz-${kind}-lines`} name={`${kind}_lines`} type="number" inputMode="numeric" min={0} max={999} defaultValue={e?.lines ?? ""} />
                      </div>
                      <div>
                        <label className="label" htmlFor={`hz-${kind}-mistakes`}>Mistakes</label>
                        <input className="field" id={`hz-${kind}-mistakes`} name={`${kind}_mistakes`} type="number" inputMode="numeric" min={0} max={99} defaultValue={e?.mistakes ?? ""} />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label" htmlFor={`hz-${kind}-note`}>Note (optional)</label>
                      <input className="field" id={`hz-${kind}-note`} name={`${kind}_note`} maxLength={300} defaultValue={e?.note ?? ""} autoComplete="off" />
                    </div>
                  </div>
                  {e && <p className="mt-2 text-[0.84rem] text-ink-soft">Already recorded for this day. Empty the &ldquo;What was recited&rdquo; box to remove it.</p>}
                </fieldset>
              );
            })}
            <button className="btn btn-primary" type="submit">Save this day</button>
          </form>
        </Panel>

        <Panel title="History" hint="Newest first. Choose a day to change it." flush>
          {days.length === 0 ? (
            <div className="px-5 pb-5"><Empty icon="book" title="Nothing recorded yet">Write the first day on the left.</Empty></div>
          ) : (
            <ul className="max-h-[44rem] divide-y divide-line overflow-y-auto">
              {days.map((d) => (
                <li key={d.date} className={`px-5 py-3.5 ${d.date === date ? "bg-paper-2" : ""}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold">{fmtDay(d.date)}</p>
                    <Link className="text-sm text-primary underline" href={`${base}/${id.data}?date=${d.date}`}>Change</Link>
                  </div>
                  <ul className="mt-1.5 space-y-1.5">
                    {d.entries.map((e) => (
                      <li key={e.id} className="text-[0.9rem]">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium">{KIND_LABEL[e.kind].split(" (")[0]}</span>
                          <Pill tone={QUALITY_TONE[e.quality]}>{QUALITY_LABEL[e.quality]}</Pill>
                        </span>
                        <span className="block text-ink-soft">
                          {e.portion}
                          {e.lines !== null ? ` · ${e.lines} ${e.lines === 1 ? "line" : "lines"}` : ""}
                          {e.mistakes !== null ? ` · ${e.mistakes} ${e.mistakes === 1 ? "mistake" : "mistakes"}` : ""}
                        </span>
                        {e.note && <span className="block text-[0.85rem] italic text-ink-soft">{e.note}</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Page>
  );
}
