"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Resume = { title: string; academy: string; href: string; percent: number; done: number; total: number };

// The homepage is cached and shared, so this card is filled in the browser from the learner's own progress rows
// (row-level security returns only their own). Visitors who are not signed in see the sign-up prompt instead.
export type ContinueLabels = {
  freeWithAccount: string; startFirst: string; perks: [string, string, string]; createFree: string; browse: string;
  continueLearning: string; courseProgress: string; progressLine: string; resume: string;
};

// progressLine is a template with {done}, {total} and {percent}.
export function ContinueCard({ locale, signupHref, libraryHref, labels, layout = "card" }: { locale: string; signupHref: string; libraryHref: string; labels: ContinueLabels; layout?: "card" | "bar" }) {
  const [state, setState] = useState<"loading" | "guest" | "empty" | Resume>("loading");

  useEffect(() => {
    let alive = true;
    (async () => {
      const db = createClient();
      const { data: s } = await db.auth.getSession();
      if (!s.session) return alive && setState("guest");
      const { data: last } = await db.from("lesson_progress").select("course_id, lesson_id").order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (!last) return alive && setState("empty");
      const [{ data: c }, { data: p }] = await Promise.all([
        db.from("courses").select("slug, title, academies!inner(slug, name)").eq("id", last.course_id).maybeSingle(),
        db.rpc("course_progress", { p_course: last.course_id }),
      ]);
      const a = c && [c.academies].flat()[0];
      if (!c || !a) return alive && setState("empty");
      const row = (p as { total_lessons: number; completed_lessons: number; percent: number }[] | null)?.[0];
      const prefix = locale === "en-pk" ? "/en-pk" : `/${locale}`;
      if (alive) setState({ title: c.title, academy: a.name, href: `${prefix}/courses/${a.slug}/${c.slug}/lessons/${last.lesson_id}`, percent: row?.percent ?? 0, done: row?.completed_lessons ?? 0, total: row?.total_lessons ?? 0 });
    })().catch(() => alive && setState("empty"));
    return () => { alive = false; };
  }, [locale]);

  // "card" is a compact panel for a column; "bar" is one wide row (label, detail, button) for the foot of the home hero.
  const bar = layout === "bar";
  const shell = bar
    ? "rounded-[14px] border border-gold/50 bg-sheet px-5 py-4 text-ink shadow-[0_30px_60px_-30px_rgba(0,0,0,0.55)] md:flex md:items-center md:gap-x-8 md:px-7"
    : "rounded-[14px] bg-sheet p-5 text-ink shadow-sm";
  const label = "text-xs font-bold uppercase tracking-widest text-primary";
  if (state === "loading") return <div aria-hidden="true" className={bar ? "min-h-[10.5rem] rounded-[14px] border border-white/10 bg-white/5 md:min-h-[5.25rem]" : `${shell} h-44`} />;
  if (state === "guest" || state === "empty") {
    const perks = labels.perks.map((p) => (bar
      ? <li key={p} className="flex items-center gap-2"><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rotate-45 bg-gold" />{p}</li>
      : <li key={p}>{p}</li>));
    return (
      <div className={shell}>
        <p className={`${label} ${bar ? "md:w-40 md:shrink-0" : ""}`}>{state === "guest" ? labels.freeWithAccount : labels.startFirst}</p>
        <ul className={bar ? "mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted md:mt-0 md:flex-1" : "mt-3 space-y-1.5 text-sm text-muted"}>{perks}</ul>
        <Link href={state === "guest" ? signupHref : libraryHref} className={`btn btn-primary mt-4 w-full ${bar ? "md:mt-0 md:w-auto md:shrink-0" : ""}`}>{state === "guest" ? labels.createFree : labels.browse}</Link>
      </div>
    );
  }
  const progress = (
    <>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent} aria-label={labels.courseProgress} className={`${bar ? "" : "mt-4 "}h-2 overflow-hidden rounded-full bg-line`}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${state.percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">{labels.progressLine.replace("{done}", String(state.done)).replace("{total}", String(state.total)).replace("{percent}", String(state.percent))}</p>
    </>
  );
  return (
    <div className={shell}>
      <div className={bar ? "md:w-72 md:shrink-0" : ""}>
        <p className={label}>{labels.continueLearning}</p>
        <p className={`${bar ? "mt-1" : "mt-2"} font-semibold leading-snug`}>{state.title}</p>
        <p className="text-sm text-muted">{state.academy}</p>
      </div>
      {bar ? <div className="mt-3 md:mt-0 md:flex-1">{progress}</div> : progress}
      <Link href={state.href} className={`btn btn-primary mt-4 w-full ${bar ? "md:mt-0 md:w-auto md:shrink-0" : ""}`}>{labels.resume}</Link>
    </div>
  );
}
