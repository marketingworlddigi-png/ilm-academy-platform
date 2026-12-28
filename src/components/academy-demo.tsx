import type { CSSProperties, ReactNode } from "react";

/**
 * The drawn academy dashboard on the home page ("For madaris and academies"). Same idea as the lesson window (lesson-demo.tsx):
 * a loop of about twelve seconds in which a cursor moves along the four tabs and clicks Teachers, Students, Payments and then
 * Courses again, and the table under the tabs changes to match. It is a picture of the dashboard, not the dashboard, so everything
 * is aria-hidden, the teachers, students and amounts are made-up sample rows (see SAMPLE below), and all motion is CSS: it ships no script and rests
 * on the Courses tab when the visitor prefers reduced motion.
 *
 * It borrows the .lesson-* classes (tab highlight, pane fade, cursor, click ripple) from globals.css; only the cursor's path along a
 * row of tabs, rather than down a column, is its own (.academy-demo, academy-move). --c is the moment, as a fraction of the loop, at
 * which the cursor clicks that tab. The same numbers are written into the keyframes, so change them together.
 */
export type AcademyDemoLabels = {
  courses: string; teachers: string; students: string; payments: string;
  searchCourses: string; search: string; newCourse: string; inviteTeacher: string; addStudent: string;
  course: string; teacher: string; student: string; enrolled: string; progress: string; amount: string; status: string;
  published: string; draft: string; active: string; pending: string; paid: string;
  visibleOnlyToYou: string;
};
/** One row of the Courses table. The title comes from the real subject guides; the counts are placeholders, as before. */
export type AcademyDemoCourse = { key: string; tile: string; name: string; subject: string; meta: string; enrolled: number; live: boolean };

const at = (c: number) => ({ "--c": c }) as CSSProperties;

const CLICK = { courses: 0.88, teachers: 0.13, students: 0.38, payments: 0.63 } as const;
/** The table appears just after the click, not on it. */
const PANE_LAG = 0.015;

const GRID = "grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_4.5rem_5.5rem]";
/** The Payments table gives the amount a wider column, and on a phone (no middle column) shows it in the detail line instead. */
const GRID_PAY = "grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_6.5rem_5.5rem]";

function Pill({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 justify-self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${on ? "bg-primary/10 text-primary" : "bg-ink/[0.06] text-muted"}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function Toolbar({ search, action }: { search: string; action?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-white/70 px-3 py-1.5 text-xs text-muted">
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4 4" /></svg>
        <span className="truncate">{search}</span>
      </span>
      {action && <span className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white">{action}</span>}
    </div>
  );
}

function Header({ name, mid, status, grid = GRID }: { name: string; mid: string; status: string; grid?: string }) {
  return (
    <div className={`${grid} mt-4 border-b border-line pb-2 text-xs font-semibold text-muted`}>
      <span />
      <span>{name}</span>
      <span className="hidden text-center sm:block">{mid}</span>
      <span>{status}</span>
    </div>
  );
}

const PERSON = (
  <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/20">
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="9" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></svg>
  </span>
);
const RECEIPT = (
  <span className="grid h-10 place-items-center rounded-[6px] bg-gold/25 text-primary-dark ring-1 ring-gold/40">
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h10v18l-2.5-1.6L12 21l-2.5-1.6L7 21z" /><path d="M10 8h4M10 12h4" /></svg>
  </span>
);

/** One table row: a tile, a name with a line of detail under it, an optional middle cell (hidden on a phone) and a status pill. */
function Row({ tile, name, sub, mid, status, on, grid = GRID }: { tile: ReactNode; name: string; sub: ReactNode; mid: ReactNode; status: string; on: boolean; grid?: string }) {
  return (
    <li className={`${grid} py-2.5`}>
      {tile}
      <span className="min-w-0">
        <span dir="auto" className="block truncate text-sm font-semibold leading-snug text-ink">{name}</span>
        <span className="block truncate text-xs leading-snug text-muted">{sub}</span>
      </span>
      <span className="hidden justify-self-center text-sm tabular-nums text-ink/80 sm:block">{mid}</span>
      <Pill on={on}>{status}</Pill>
    </li>
  );
}

const progressBar = (pct: number) => (
  <span className="block w-16 text-center">
    <span className="block text-xs leading-none">{pct}%</span>
    <span className="mt-1.5 block h-1.5 overflow-clip rounded-full bg-ink/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></span>
  </span>
);

/**
 * SAMPLE: invented people and amounts, for the picture only. Names are in [English, Urdu, Arabic] order like the dictionaries.
 * `course` is an index into the Courses rows, so a teacher's subject and a student's course are real ones from the subject guides.
 */
type Tri = readonly [string, string, string];
const TEACHERS: readonly { name: Tri; course: number; taught: number; active: boolean }[] = [
  { name: ["Ustadh Bilal Ahmad", "استاذ بلال احمد", "الأستاذ بلال أحمد"], course: 0, taught: 3, active: true },
  { name: ["Maulana Idrees Qureshi", "مولانا ادریس قریشی", "الشيخ إدريس القرشي"], course: 1, taught: 2, active: true },
  { name: ["Mufti Salman Farooq", "مفتی سلمان فاروق", "المفتي سلمان فاروق"], course: 2, taught: 4, active: true },
  { name: ["Ustadha Maryam Siddiqui", "استانی مریم صدیقی", "الأستاذة مريم الصديقي"], course: 3, taught: 1, active: false },
  { name: ["Maulana Zubair Hashmi", "مولانا زبیر ہاشمی", "الشيخ زبير الهاشمي"], course: 4, taught: 2, active: true },
];
const STUDENT_NAMES: readonly Tri[] = [
  ["Hamza Khan", "حمزہ خان", "حمزة خان"],
  ["Fatima Noor", "فاطمہ نور", "فاطمة نور"],
  ["Usman Ali", "عثمان علی", "عثمان علي"],
  ["Zainab Raza", "زینب رضا", "زينب رضا"],
  ["Ibrahim Malik", "ابراہیم ملک", "إبراهيم مالك"],
];
const STUDENTS: readonly { who: number; course: number; progress: number; active: boolean }[] = [
  { who: 0, course: 0, progress: 80, active: true },
  { who: 1, course: 1, progress: 55, active: true },
  { who: 2, course: 0, progress: 30, active: true },
  { who: 3, course: 2, progress: 90, active: true },
  { who: 4, course: 4, progress: 10, active: false },
];
const PAYMENTS: readonly { who: number; course: number; rupees: number; paid: boolean }[] = [
  { who: 1, course: 1, rupees: 3000, paid: true },
  { who: 0, course: 0, rupees: 4500, paid: true },
  { who: 3, course: 2, rupees: 2500, paid: false },
  { who: 2, course: 0, rupees: 6000, paid: true },
  { who: 4, course: 4, rupees: 3500, paid: true },
];

/**
 * A small "payment received" note that sits over the corner of the dashboard card. Drawn, like the card: it repeats the second row of
 * the Payments table (the same sample student and amount), and it is still, so it never competes with the cursor.
 */
export function AcademyNote({ label, locale, money }: { label: string; locale: string; money: (rupees: number) => string }) {
  const lang = locale === "ur-pk" ? 1 : locale === "ar" ? 2 : 0;
  const p = PAYMENTS[1];
  return (
    <div aria-hidden="true" className="flex items-center gap-3 rounded-full bg-sheet py-2 pe-5 ps-2 text-ink shadow-[0_18px_40px_-12px_rgba(0,0,0,0.65)] ring-1 ring-gold/50">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-white">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg>
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-sm font-semibold">{label}</span>
        <span dir="auto" className="block truncate text-xs text-muted">{money(p.rupees)} · {STUDENT_NAMES[p.who][lang]}</span>
      </span>
    </div>
  );
}

/**
 * The second note, over the opposite corner: the first row of the Courses table (a real subject-guide title) with its "Published" status.
 * Drawn and still, like AcademyNote.
 */
export function AcademyCourseNote({ label, name }: { label: string; name: string }) {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 rounded-full bg-sheet py-2 pe-5 ps-2 text-ink shadow-[0_18px_40px_-12px_rgba(0,0,0,0.65)] ring-1 ring-gold/50">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold text-primary-dark">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 4h4v16H3z" /><path d="M9 4h4v16H9z" /><path d="M15.3 5.6l3.8-1 2.9 14.8-3.8 1z" /></svg>
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block text-sm font-semibold">{label}</span>
        <span dir="auto" className="block max-w-[11rem] truncate text-xs text-muted">{name}</span>
      </span>
    </div>
  );
}

export function AcademyDemo({ labels, courses, locale, money }: { labels: AcademyDemoLabels; courses: readonly AcademyDemoCourse[]; locale: string; money: (rupees: number) => string }) {
  const lang = locale === "ur-pk" ? 1 : locale === "ar" ? 2 : 0;
  const tabs = [
    { key: "courses", label: labels.courses },
    { key: "teachers", label: labels.teachers },
    { key: "students", label: labels.students },
    { key: "payments", label: labels.payments },
  ] as const;

  return (
    <div aria-hidden="true" className="academy-demo rounded-[10px] bg-sheet p-5 text-ink shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)] ring-1 ring-gold/40">
      <div className="border-b border-line pb-3">
        {/* Four equal columns, so the cursor finds each tab by percentage and needs no measuring. */}
        <div className="academy-tabs relative grid grid-cols-4 gap-1 text-xs font-semibold">
          {tabs.map((tab) => (
            <span key={tab.key} className="lesson-tab relative isolate rounded-full px-1 py-1 text-center sm:px-3" data-first={tab.key === "courses" ? "" : undefined} style={at(CLICK[tab.key])}>
              <span className="lesson-ink">{tab.label}</span>
            </span>
          ))}
          <div className="lesson-zone">
            <span className="lesson-cursor">
              <span className="lesson-ripple" />
              <svg viewBox="0 0 16 22" width="16" height="22" className="lesson-arrow"><path d="M1 1v16l4.2-3.8 3.2 7.2 2.6-1.1-3.1-7.1h5.7z" fill="#fff" stroke="#14192b" strokeWidth="1.3" strokeLinejoin="round" /></svg>
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 grid min-w-0">
        {/* Courses: shown first, and again when the loop returns to it. */}
        <div className="lesson-pane" data-first="" style={at(CLICK.courses + PANE_LAG)}>
          <Toolbar search={labels.searchCourses} action={labels.newCourse} />
          <Header name={labels.course} mid={labels.enrolled} status={labels.status} />
          <ul className="divide-y divide-line">
            {courses.map((c) => (
              <li key={c.key} className={`${GRID} py-2.5`}>
                <span lang="ar" dir="rtl" className="arabic-title grid h-10 place-items-center rounded-[6px] bg-gold/25 text-[17px] leading-none text-primary-dark ring-1 ring-gold/40">{c.tile}</span>
                <span className="min-w-0">
                  <span dir="auto" className="block truncate text-sm font-semibold leading-snug text-ink">{c.name}</span>
                  <span className="block truncate text-xs leading-snug text-muted">{c.meta}</span>
                </span>
                <span className="hidden text-center text-sm tabular-nums text-ink/80 sm:block">{c.enrolled || "–"}</span>
                <Pill on={c.live}>{c.live ? labels.published : labels.draft}</Pill>
              </li>
            ))}
          </ul>
        </div>

        {/* Teachers */}
        <div className="lesson-pane" style={at(CLICK.teachers + PANE_LAG)}>
          <Toolbar search={labels.search} action={labels.inviteTeacher} />
          <Header name={labels.teacher} mid={labels.courses} status={labels.status} />
          <ul className="divide-y divide-line">
            {TEACHERS.map((r) => <Row key={r.name[0]} tile={PERSON} name={r.name[lang]} sub={courses[r.course].subject} mid={r.taught} status={r.active ? labels.active : labels.pending} on={r.active} />)}
          </ul>
        </div>

        {/* Students */}
        <div className="lesson-pane" style={at(CLICK.students + PANE_LAG)}>
          <Toolbar search={labels.search} action={labels.addStudent} />
          <Header name={labels.student} mid={labels.progress} status={labels.status} />
          <ul className="divide-y divide-line">
            {STUDENTS.map((r) => <Row key={r.who} tile={PERSON} name={STUDENT_NAMES[r.who][lang]} sub={courses[r.course].name} mid={progressBar(r.progress)} status={r.active ? labels.active : labels.pending} on={r.active} />)}
          </ul>
        </div>

        {/* Payments */}
        <div className="lesson-pane" style={at(CLICK.payments + PANE_LAG)}>
          <Toolbar search={labels.search} />
          <Header name={labels.student} mid={labels.amount} status={labels.status} grid={GRID_PAY} />
          <ul className="divide-y divide-line">
            {PAYMENTS.map((r) => (
              <Row key={r.who} grid={GRID_PAY} tile={RECEIPT} name={STUDENT_NAMES[r.who][lang]}
                sub={<><span className="sm:hidden">{money(r.rupees)} · </span>{courses[r.course].name}</>}
                mid={money(r.rupees)} status={r.paid ? labels.paid : labels.pending} on={r.paid} />
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-4 text-xs text-muted">{labels.visibleOnlyToYou}</p>
    </div>
  );
}
