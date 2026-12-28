import type { CSSProperties } from "react";

/**
 * The drawn lesson window on the home page. A loop of about twelve seconds in which a cursor moves down the tab list and clicks
 * Notes, Quizzes, Assignments and then Reader again, and the pane beside it changes to match. It is a picture, not a working
 * lesson, so everything is aria-hidden; all motion is CSS (see the .lesson-* block in globals.css), so it ships no script and
 * stops, on the Reader tab, when the visitor prefers reduced motion.
 *
 * Timing: --c is the moment, as a fraction of the loop, at which the cursor clicks that tab. The same numbers are written into
 * the lesson-move / lesson-press / lesson-ripple keyframes in globals.css, so change them together.
 */
export type LessonDemoLabels = { reader: string; notes: string; quizzes: string; assignments: string; submit: string };

const at = (c: number) => ({ "--c": c }) as CSSProperties;

const CLICK = { reader: 0.88, notes: 0.13, quizzes: 0.38, assignments: 0.63 } as const;
/** The pane appears just after the click, not on it. */
const PANE_LAG = 0.015;

export function LessonDemo({ labels }: { labels: LessonDemoLabels }) {
  const tabs = [
    { key: "reader", label: labels.reader },
    { key: "notes", label: labels.notes },
    { key: "quizzes", label: labels.quizzes },
    { key: "assignments", label: labels.assignments },
  ] as const;

  return (
    <div aria-hidden="true" className="lesson-demo relative rounded-[14px] bg-sheet p-4 shadow-[0_50px_90px_-40px_rgba(8,47,59,0.75)] ring-1 ring-gold-deep/30">
      <div className="flex gap-1.5 border-b border-line pb-3">
        <span className="h-2.5 w-2.5 rounded-full bg-vermilion/70" /><span className="h-2.5 w-2.5 rounded-full bg-gold" /><span className="h-2.5 w-2.5 rounded-full bg-primary/70" />
        <span className="ms-3 h-2.5 w-40 rounded-full bg-ink/10" />
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1.35fr_1fr]">
        <div className="lesson-panes grid min-w-0 rounded-[10px] border border-line bg-paper-2/60 p-5">
          {/* Reader: the lesson text, as before. Shown first and again when the loop returns to it. */}
          <div className="lesson-pane" data-first="" style={at(CLICK.reader + PANE_LAG)}>
            <p lang="ar" dir="rtl" className="arabic-title text-center text-3xl text-primary-dark">بسم الله الرحمن الرحيم</p>
            <div className="ornament mx-auto my-3 max-w-[10rem]"><span /></div>
            <div className="space-y-2.5">
              {["w-full", "w-11/12", "w-full", "w-4/5", "w-full", "w-2/3"].map((w, i) => <span key={i} className={`block h-2 rounded-full bg-ink/12 ${w}`} style={{ marginInlineStart: i % 3 === 0 ? 0 : "auto" }} />)}
            </div>
          </div>

          {/* Notes: a passage is highlighted, then the learner's own note writes itself in. */}
          <div className="lesson-pane" style={at(CLICK.notes + PANE_LAG)}>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary-dark"><span className="h-2 w-2 rotate-45 bg-gold" />{labels.notes}</p>
            <div className="mt-4 space-y-2.5">
              <span className="relative block h-2 rounded-full bg-ink/12"><span className="lesson-g1 absolute -inset-y-[3px] start-0 w-3/5 rounded-[3px] bg-gold/50" /></span>
              <span className="block h-2 w-5/6 rounded-full bg-ink/12" />
              <span className="block h-2 w-full rounded-full bg-ink/12" />
            </div>
            <div className="mt-5 rounded-[8px] border-s-4 border-gold bg-gold/15 p-3">
              <span className="lesson-g1 block h-2 w-full rounded-full bg-ink/30" />
              <span className="lesson-g2 mt-2 block h-2 w-5/6 rounded-full bg-ink/30" />
              <span className="lesson-g3 mt-2 block h-2 w-1/2 rounded-full bg-ink/30" />
            </div>
          </div>

          {/* Quizzes: a question, three answers, and the right one picked out. */}
          <div className="lesson-pane" style={at(CLICK.quizzes + PANE_LAG)}>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary-dark"><span className="h-2 w-2 rotate-45 bg-gold" />{labels.quizzes}</p>
            <div className="mt-4 space-y-2">
              <span className="block h-2 w-full rounded-full bg-ink/25" />
              <span className="block h-2 w-2/3 rounded-full bg-ink/25" />
            </div>
            <div className="mt-4 space-y-2">
              {["w-3/5", "w-4/5", "w-1/2"].map((w, i) => (
                <div key={i} className="relative flex items-center gap-2.5 rounded-[8px] border border-line bg-sheet px-3 py-2">
                  <span className="relative h-3.5 w-3.5 shrink-0 rounded-full border border-ink/30">
                    {i === 1 && <span className="lesson-pop absolute inset-[2px] rounded-full bg-primary" />}
                  </span>
                  <span className={`h-2 rounded-full bg-ink/12 ${w}`} />
                  {i === 1 && (
                    <>
                      <span className="lesson-pick absolute -inset-px rounded-[8px] border border-primary bg-primary/10" />
                      <svg viewBox="0 0 16 16" className="lesson-pop relative ms-auto h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Assignments: a file goes up and the work is handed in. */}
          <div className="lesson-pane" style={at(CLICK.assignments + PANE_LAG)}>
            <p className="flex items-center gap-2 text-sm font-semibold text-primary-dark"><span className="h-2 w-2 rotate-45 bg-gold" />{labels.assignments}</p>
            <div className="mt-4 space-y-2">
              <span className="block h-2 w-full rounded-full bg-ink/25" />
              <span className="block h-2 w-3/4 rounded-full bg-ink/25" />
            </div>
            <div className="mt-5 flex items-center gap-3 rounded-[8px] border border-dashed border-primary/50 bg-sheet p-3">
              <svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></svg>
              <div className="min-w-0 flex-1">
                <span className="block h-2 w-24 max-w-full rounded-full bg-ink/25" />
                <span className="mt-2 block h-1.5 overflow-clip rounded-full bg-ink/10"><span className="lesson-fill block h-full w-full rounded-full bg-primary" /></span>
              </div>
            </div>
            <div className="relative mt-4 ms-auto w-fit rounded-[8px] border border-primary px-4 py-2 text-xs font-semibold text-primary">
              {labels.submit}
              <span className="lesson-late absolute -inset-px flex items-center justify-center rounded-[8px] bg-primary text-white">{labels.submit}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 text-xs font-semibold">
          <div className="lesson-tabs relative grid auto-rows-fr gap-2">
            {tabs.map((tab) => (
              <span key={tab.key} className="lesson-tab relative isolate flex items-center rounded-[8px] border border-line bg-sheet px-3 py-2.5" data-first={tab.key === "reader" ? "" : undefined} style={at(CLICK[tab.key])}>
                <span className="lesson-ink">{tab.label}</span>
              </span>
            ))}
            {/* The cursor lives in a box the size of the tab list, so it finds each row by percentage and needs no measuring. */}
            <div className="lesson-zone">
              <span className="lesson-cursor">
                <span className="lesson-ripple" />
                <svg viewBox="0 0 16 22" width="16" height="22" className="lesson-arrow"><path d="M1 1v16l4.2-3.8 3.2 7.2 2.6-1.1-3.1-7.1h5.7z" fill="#fff" stroke="#14192b" strokeWidth="1.3" strokeLinejoin="round" /></svg>
              </span>
            </div>
          </div>
          <div className="mt-auto rounded-[8px] bg-gold/30 p-3">
            <span className="block h-2 w-3/4 rounded-full bg-ink/25" />
            <span className="mt-2 block h-1.5 overflow-clip rounded-full bg-ink/10"><span className="m-bar block h-full w-3/5 rounded-full bg-primary" /></span>
          </div>
        </div>
      </div>
    </div>
  );
}
