"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Badge, Card } from "@/components/ui/primitives";
import { ACADEMY_ZONE, dayLabelIn, groupByDay, timeIn, usableZone, zoneLabel } from "@/lib/class-times";
import { overlappingIds } from "@/lib/class-overlap";
import { classIsOver, joinHref, joinPhase, opensAt } from "@/lib/class-window";

/** The meeting link itself is never sent to the browser: `has_link` says whether the join page will have somewhere to send people. */
export type TimetableRow = {
  id: string; title: string; batch_name: string; academy_name: string; note: string | null; has_link: boolean; starts_at: string; ends_at: string;
  /** Teachers only: where "Take attendance" goes once the class is over. */
  attend_href?: string;
};

export type TimetableLabels = {
  today: string; tomorrow: string; live: string; join: string; noLink: string;
  /** Shown before the browser has reported its zone, and for anyone with scripts off: the times are then in Pakistan time. */
  pakistan: string;
  /** Contains {zone}, which is replaced by the device's zone name. */
  yourZone: string;
  /** Contains {time}: the button before the class opens ("Opens at 4:50 pm"). */
  opensAt: string;
  /** Shown instead of the button once the class is over (students). */
  ended: string;
  /** Teachers: the button before and during the class, and the one after it. */
  start?: string;
  attendance?: string;
  /** The tag on the first class still to come ("Next class"). Only drawn when given. */
  next?: string;
  /** The button that unfolds the days beyond `initialDays`; contains {n}, the number of classes folded away ("Show later classes ({n})"). */
  showLater?: string;
  showFewer?: string;
  /** Teachers: the tag on a class that overlaps another of their classes ("Overlaps another class"). Only drawn when given. */
  overlaps?: string;
};

const subscribe = () => () => {};
const deviceZone = (): string | null => usableZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
const beforeHydration = (): string | null => null;

/**
 * The page's clock. It starts at the time the server drew the page (so the first and second drawing agree) and moves on every 30 seconds,
 * so a button opens, and "Start class" turns into "Take attendance", without anyone reloading.
 */
function useClock(serverNow: number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/**
 * The timetable, in the clock of the device it is read on. The server draws it in Pakistan time (and says so); as soon as the browser
 * reports its zone the same list is drawn again in that zone, with the zone named above it.
 *
 * Every join button goes through the join page (`joinBase` is `href(locale, "/join")`), which checks the person and reads the current
 * link. The button of a class works from 10 minutes before the start, for students and teachers alike; before that it is greyed out and
 * says when it opens. A student's button stops when the class ends; a teacher's Start turns into Take attendance once the class is over.
 */
export function ClassTimetable({ rows, tag, several, now: serverNow, labels, role = "student", joinBase, initialDays, flat = false }: {
  rows: TimetableRow[]; tag: string; several: boolean; now: number; labels: TimetableLabels; role?: "student" | "teacher"; joinBase: string;
  /** Show only this many days at first, with a button for the rest. Everything shows when left out. */
  initialDays?: number;
  /** Draw the days inside a panel that already has its own frame: no second box, just a hairline list. */
  flat?: boolean;
}) {
  const device = useSyncExternalStore(subscribe, deviceZone, beforeHydration);
  const now = useClock(serverNow);
  const zone = device ?? ACADEMY_ZONE;
  const [expanded, setExpanded] = useState(false);
  const groups = groupByDay(rows, zone, now);
  const [before, after] = labels.yourZone.split("{zone}");
  const fold = initialDays !== undefined && !expanded && groups.length > initialDays;
  const shown = fold ? groups.slice(0, initialDays) : groups;
  const folded = fold ? groups.slice(initialDays).reduce((n, g) => n + g.items.length, 0) : 0;
  // The first class that has not finished is the one to get ready for.
  const nextId = labels.next ? rows.find((r) => now < new Date(r.ends_at).getTime())?.id : undefined;
  const Frame = flat ? "div" : Card;
  const clashing = labels.overlaps && role === "teacher" ? overlappingIds(rows) : null;

  return (
    <>
      <p className="mt-1 text-sm text-ink-soft">
        {device ? <>{before}<bdi dir="ltr">{zoneLabel(device)}</bdi>{after ?? ""}</> : labels.pakistan}
      </p>
      <div className="mt-4 space-y-6">
        {shown.map((g) => (
          <div key={g.key}>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft">
              {g.when === "today" ? labels.today : g.when === "tomorrow" ? labels.tomorrow : dayLabelIn(tag, zone, g.items[0].starts_at)}
            </h3>
            <Frame className={flat ? "overflow-hidden rounded-xl border border-line" : "overflow-hidden"}>
              <ul className="divide-y divide-line">
                {g.items.map((c) => {
                  const live = new Date(c.starts_at).getTime() <= now && now < new Date(c.ends_at).getTime();
                  const phase = joinPhase(now, c.starts_at, c.ends_at);
                  const href = joinHref(joinBase, c.id);
                  let action;
                  if (role === "teacher") {
                    if (classIsOver(now, c.ends_at) && c.attend_href) action = <a className="btn btn-primary" href={c.attend_href}>{labels.attendance ?? "Take attendance"}</a>;
                    else if (!c.has_link) action = <span className="text-sm text-ink-soft">{labels.noLink}</span>;
                    else if (phase === "early") {
                      const at = timeIn(tag, zone, new Date(opensAt(c.starts_at)).toISOString());
                      action = <button type="button" className="btn btn-ghost" disabled><bdi dir="ltr">{labels.opensAt.replace("{time}", at)}</bdi></button>;
                    } else {
                      action = <a className="btn btn-primary" href={href} target="_blank" rel="noopener noreferrer">{labels.start ?? "Start class"}</a>;
                    }
                  } else if (phase === "ended") {
                    action = <span className="text-sm text-ink-soft">{labels.ended}</span>;
                  } else if (!c.has_link) {
                    action = <span className="text-sm text-ink-soft">{labels.noLink}</span>;
                  } else if (phase === "early") {
                    const at = timeIn(tag, zone, new Date(opensAt(c.starts_at)).toISOString());
                    action = <button type="button" className="btn btn-ghost" disabled><bdi dir="ltr">{labels.opensAt.replace("{time}", at)}</bdi></button>;
                  } else {
                    action = <a className="btn btn-primary" href={href} target="_blank" rel="noopener noreferrer">{labels.join}</a>;
                  }
                  return (
                    <li key={c.id} className={`flex flex-wrap items-center justify-between gap-x-5 gap-y-3 p-4 sm:p-5 ${c.id === nextId ? "bg-[#f1f7f3]" : ""}`}>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9rem] font-semibold text-primary" dir="ltr">
                          <span>{timeIn(tag, zone, c.starts_at)} &ndash; {timeIn(tag, zone, c.ends_at)}</span>
                          {c.id === nextId && <Badge tone="gold">{labels.next}</Badge>}
                          {clashing?.has(c.id) && <Badge tone="danger">{labels.overlaps}</Badge>}
                        </p>
                        <p className="mt-0.5 text-[0.97rem] font-semibold"><bdi>{c.title}</bdi></p>
                        <p className="text-[0.88rem] text-ink-soft"><bdi>{c.batch_name}</bdi>{several ? <> &middot; <bdi>{c.academy_name}</bdi></> : null}</p>
                        {c.note && <p className="mt-1 text-[0.88rem] text-ink-soft"><bdi>{c.note}</bdi></p>}
                      </div>
                      <div className="flex items-center gap-3">
                        {live && <Badge tone="green">{labels.live}</Badge>}
                        {action}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Frame>
          </div>
        ))}
        {(fold || (expanded && initialDays !== undefined && groups.length > initialDays)) && labels.showLater && (
          <button type="button" className="btn btn-ghost w-full" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
            {expanded ? (labels.showFewer ?? "Show fewer") : labels.showLater.replace("{n}", String(folded))}
          </button>
        )}
      </div>
    </>
  );
}
