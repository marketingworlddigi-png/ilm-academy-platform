import Link from "next/link";
import { Icon } from "@/components/dash/icons";
import { ColumnChart, RateBar, SplitBar, TableView } from "@/components/dash/charts";
import { Facts, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { changeText, hoursText, percent, plural, sumOf, windowRate, type Insights } from "@/modules/academy-platform/insights-labels";
import { formatMoney } from "@/modules/academy-platform/currency";
import { fmtDayShort } from "@/modules/academy-platform/format";

/** Fee figures on this page are US cents: the database turns every fee into dollars at the rate it was charged at. */
const money = (cents: number) => formatMoney(cents, "USD");

export function InsightsHead() {
  return <PageHead kicker="Academy" title="Insights" intro="How your academy is doing, week by week: who is joining, how classes are attended, how quickly you answer, and how fees are going. Weeks start on Monday." />;
}

/** The whole page from the database's answer. Kept apart from the page so it can be shown with sample figures. */
export function InsightsView({ ins, p }: { ins: Insights; p: (path: string) => string }) {
  const w = ins.weeks;
  const n = w.length;
  const recent = windowRate(w, n - 4, n);
  const before = windowRate(w, n - 8, n - 4);
  const joined4 = sumOf(w, "students", n - 4);
  const week = (iso: string) => fmtDayShort(iso);
  const f = ins.fees;
  const a = ins.applications;

  const attention = [
    ins.waiting.applications > 0 && { to: p("/admissions"), text: `${plural(ins.waiting.applications, "application has", "applications have")} waited more than 3 days for a reply` },
    ins.waiting.questions > 0 && { to: p("/enquiries"), text: `${plural(ins.waiting.questions, "question has", "questions have")} waited more than 3 days for an answer` },
    ins.check_in.length > 0 && { to: "#check-in", text: `${plural(ins.check_in.length, "student has", "students have")} missed most of their recent classes` },
    f.overdue_students > 0 && { to: p("/fees"), text: `${plural(f.overdue_students, "student has", "students have")} overdue fees, ${money(f.overdue_paisa)} in all` },
  ].filter((x): x is { to: string; text: string } => !!x);

  const attendance = w.map((x) => ({ label: week(x.week), value: percent(x.present, x.marked), tip: x.marked ? `Week of ${week(x.week)}: ${percent(x.present, x.marked)}% attended (${x.present} of ${x.marked} marks)` : `Week of ${week(x.week)}: no classes marked` }));
  const enrolments = w.map((x) => ({ label: week(x.week), value: x.enrolments, tip: `Week of ${week(x.week)}: ${plural(x.enrolments, "enrolment", "enrolments")}` }));
  const applications = w.map((x) => ({ label: week(x.week), value: x.applications, tip: `Week of ${week(x.week)}: ${plural(x.applications, "application", "applications")}` }));

  return (
    <Page>
      <InsightsHead />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Students" value={ins.students_now.toLocaleString("en-PK")} icon="users" href={p("/students")} hint={`${joined4.toLocaleString("en-PK")} joined in the last 4 weeks`} />
        <Stat label="Class attendance, last 4 weeks" value={recent.rate === null ? "-" : `${recent.rate}%`} icon="check"
          hint={recent.rate === null ? "No classes marked yet" : before.rate === null ? `${recent.marked.toLocaleString("en-PK")} marks counted` : `${before.rate}% in the 4 weeks before`}
          tone={recent.rate !== null && recent.rate < 60 ? "warn" : "neutral"} />
        <Stat label="Fees collected, 30 days" value={money(f.collected_30d)} icon="wallet" href={p("/fees/reports")} hint={changeText(f.collected_30d, f.collected_prev_30d, money)} />
        <Stat label="Overdue fees" value={money(f.overdue_paisa)} icon="alert" href={p("/fees")}
          hint={f.overdue_students ? plural(f.overdue_students, "student", "students") : "Nothing is overdue"} tone={f.overdue_paisa > 0 ? "warn" : "ok"} />
      </div>

      <div className="mt-6 space-y-6">
        <Panel title="Needs your attention" hint="Things that have been left waiting, or students who may be slipping away.">
          {attention.length === 0 ? (
            <p className="flex items-center gap-2 text-[0.95rem]"><Pill tone="ok">All clear</Pill> No application or question has waited more than 3 days, and no student is missing most of their classes.</p>
          ) : (
            <ul className="divide-y divide-line">
              {attention.map((x) => (
                <li key={x.text}>
                  <Link href={x.to} className="group flex items-center justify-between gap-4 py-3 text-[0.95rem] first:pt-0 last:pb-0">
                    <span>{x.text}</span>
                    <Icon name="arrow" className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="New enrolments" hint="Students who joined a course, each week for the last 12 weeks.">
          <ColumnChart points={enrolments} partialLast ariaLabel={`New enrolments each week: ${sumOf(w, "enrolments")} in 12 weeks`} empty="Nobody has enrolled in the last 12 weeks." />
          <TableView caption="New enrolments each week" head={["Week starting", "Enrolments"]} rows={w.map((x) => [week(x.week), x.enrolments])} />
        </Panel>

        <Panel title="Class attendance" hint="The share of marked classes where the student was present or late. Excused absences are left out.">
          <ColumnChart points={attendance} max={100} format={(v) => `${v}%`} partialLast ariaLabel="Class attendance each week, as a percentage" empty="No attendance has been marked in the last 12 weeks. Mark it from Classes." />
          <TableView caption="Class attendance each week" head={["Week starting", "Present or late", "Marked", "Rate"]}
            rows={w.map((x) => [week(x.week), x.present, x.marked, x.marked ? `${percent(x.present, x.marked)}%` : "-"])} />

          <h3 className="mt-7 font-display text-[1.1rem] text-primary-dark">Batch by batch</h3>
          <p className="text-[0.85rem] text-ink-soft">The last 8 weeks, lowest attendance first.</p>
          {ins.batches.length === 0 ? (
            <p className="mt-3 text-[0.92rem] text-ink-soft">No batch has had attendance marked in the last 8 weeks.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {ins.batches.map((b) => (
                <li key={b.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <p className="min-w-0 font-semibold">{b.name}{b.course ? <span className="font-normal text-ink-soft"> &middot; {b.course}</span> : null}</p>
                    <p className="text-[0.85rem] text-ink-soft"><span className="text-[1rem] font-semibold text-ink">{b.rate}%</span> attended</p>
                  </div>
                  <div className="mt-1.5"><RateBar rate={b.rate} label={`${b.name} attendance`} /></div>
                  <p className="mt-1 text-[0.84rem] text-ink-soft">{plural(b.classes, "class", "classes")} &middot; {plural(b.students, "student", "students")} now &middot; {b.present} of {b.marked} marks present or late</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="check-in" title="Students to check on" hint="Absent from at least 3 of their last 5 marked classes in a batch. A call or message from the teacher often brings a student back.">
          {ins.check_in.length === 0 ? (
            <p className="text-[0.95rem] text-ink-soft">No student is missing most of their classes. Students with fewer than 3 marked classes are not counted yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {ins.check_in.map((s) => (
                <li key={`${s.student_id}-${s.batch}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
                  <p className="min-w-0"><span className="font-semibold">{s.name}</span> <span className="text-ink-soft">&middot; {s.batch}</span></p>
                  <p className="flex flex-wrap items-center gap-2 text-[0.88rem]">
                    <span>Absent {s.absent} of the last {s.of}</span>
                    {s.overdue_paisa > 0 && <Pill tone="warn">{money(s.overdue_paisa)} overdue</Pill>}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Applications and questions" hint="Applications that arrived in the last 90 days, and where they stand now.">
          <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div>
              <p className="mb-1 text-[0.85rem] font-semibold text-ink-soft">Applications each week</p>
              <ColumnChart points={applications} partialLast ariaLabel={`Applications each week: ${sumOf(w, "applications")} in 12 weeks`} empty="No applications in the last 12 weeks." />
              <TableView caption="Applications and questions each week" head={["Week starting", "Applications", "Questions"]} rows={w.map((x) => [week(x.week), x.applications, x.questions])} />
            </div>
            <div>
              <p className="mb-3 text-[0.85rem] font-semibold text-ink-soft">{a.received ? `${plural(a.received, "application", "applications")} in 90 days` : "Applications in 90 days"}</p>
              {a.received === 0 ? <p className="text-[0.92rem] text-ink-soft">None yet. Open admissions in Settings and share your page.</p> : (
                <SplitBar ariaLabel="Where the applications stand" parts={[
                  { label: "Waiting for a reply", value: a.waiting, color: "bg-gold-deep" },
                  { label: "Being followed up", value: a.contacted, color: "bg-gold" },
                  { label: "Approved", value: a.approved, color: "bg-primary" },
                  { label: "Not approved", value: a.rejected, color: "bg-ink-soft" },
                  { label: "Withdrawn by the student", value: a.withdrawn, color: "bg-line" },
                ]} />
              )}
              <div className="mt-5">
                <Facts rows={[
                  ["Typical time to a decision", hoursText(a.median_hours)],
                  ["Questions in 12 weeks", sumOf(w, "questions").toLocaleString("en-PK")],
                ]} />
              </div>
            </div>
          </div>
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Fees">
            <Facts rows={[
              ["Collected, last 30 days", money(f.collected_30d)],
              ["Collected, the 30 days before", money(f.collected_prev_30d)],
              ["Overdue now", f.overdue_fees ? `${money(f.overdue_paisa)} on ${plural(f.overdue_fees, "fee", "fees")}` : "Nothing"],
              ["Students with overdue fees", f.overdue_students.toLocaleString("en-PK")],
            ]} />
            <p className="mt-4 text-[0.88rem]"><Link href={p("/fees/reports")} className="font-semibold text-primary underline underline-offset-2">Month-by-month fee reports</Link></p>
          </Panel>
          <Panel title="Student reviews">
            {ins.reviews.count === 0 ? (
              <p className="text-[0.95rem] text-ink-soft">No reviews yet. Students can review the academy after their first week.</p>
            ) : (
              <Facts rows={[
                ["Average", `${ins.reviews.average} out of 5`],
                ["Reviews shown", ins.reviews.count.toLocaleString("en-PK")],
              ]} />
            )}
            <p className="mt-4 text-[0.88rem]"><Link href={p("/reviews")} className="font-semibold text-primary underline underline-offset-2">Read and answer reviews</Link></p>
          </Panel>
        </div>

        <p className="text-[0.85rem] leading-relaxed text-ink-soft">
          What this page cannot tell you: the platform does not record who visits your public page, so there are no visitor or sign-up rate figures. Everything above comes from the classes, applications, fees and reviews you already keep.
        </p>
      </div>
    </Page>
  );
}
