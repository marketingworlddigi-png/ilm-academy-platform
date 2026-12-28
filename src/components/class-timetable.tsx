"use client";

import { useSyncExternalStore } from "react";
import { Badge, Card } from "@/components/ui/primitives";
import { ACADEMY_ZONE, dayLabelIn, groupByDay, timeIn, usableZone, zoneLabel } from "@/lib/class-times";

export type TimetableRow = {
  id: string; title: string; batch_name: string; academy_name: string; note: string | null; join_url: string | null; starts_at: string; ends_at: string;
};

export type TimetableLabels = {
  today: string; tomorrow: string; live: string; join: string; noLink: string;
  /** Shown before the browser has reported its zone, and for anyone with scripts off: the times are then in Pakistan time. */
  pakistan: string;
  /** Contains {zone}, which is replaced by the device's zone name. */
  yourZone: string;
};

const subscribe = () => () => {};
const deviceZone = (): string | null => usableZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
const beforeHydration = (): string | null => null;

/**
 * The student's timetable, in the clock of the device it is read on. The server draws it in Pakistan time (and says so); as soon as
 * the browser reports its zone the same list is drawn again in that zone, with the zone named above it. The server's `now` is used
 * for "live now" so the first and second drawing agree.
 */
export function ClassTimetable({ rows, tag, several, now, labels }: { rows: TimetableRow[]; tag: string; several: boolean; now: number; labels: TimetableLabels }) {
  const device = useSyncExternalStore(subscribe, deviceZone, beforeHydration);
  const zone = device ?? ACADEMY_ZONE;
  const groups = groupByDay(rows, zone, now);
  const [before, after] = labels.yourZone.split("{zone}");

  return (
    <>
      <p className="mt-1 text-sm text-ink-soft">
        {device ? <>{before}<bdi dir="ltr">{zoneLabel(device)}</bdi>{after ?? ""}</> : labels.pakistan}
      </p>
      <div className="mt-4 space-y-6">
        {groups.map((g) => (
          <div key={g.key}>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft">
              {g.when === "today" ? labels.today : g.when === "tomorrow" ? labels.tomorrow : dayLabelIn(tag, zone, g.items[0].starts_at)}
            </h3>
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {g.items.map((c) => {
                  const live = new Date(c.starts_at).getTime() <= now && now < new Date(c.ends_at).getTime();
                  return (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 p-4 sm:p-5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-primary" dir="ltr">{timeIn(tag, zone, c.starts_at)} &ndash; {timeIn(tag, zone, c.ends_at)}</p>
                        <p className="mt-0.5 font-semibold"><bdi>{c.title}</bdi></p>
                        <p className="text-sm text-ink-soft"><bdi>{c.batch_name}</bdi>{several ? <> &middot; <bdi>{c.academy_name}</bdi></> : null}</p>
                        {c.note && <p className="mt-1 text-sm text-ink-soft"><bdi>{c.note}</bdi></p>}
                      </div>
                      <div className="flex items-center gap-3">
                        {live && <Badge tone="green">{labels.live}</Badge>}
                        {c.join_url
                          ? <a className="btn btn-primary" href={c.join_url} target="_blank" rel="noopener noreferrer">{labels.join}</a>
                          : <span className="text-sm text-ink-soft">{labels.noLink}</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        ))}
      </div>
    </>
  );
}
