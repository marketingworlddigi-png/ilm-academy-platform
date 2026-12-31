"use client";

import { useSyncExternalStore } from "react";
import { ACADEMY_ZONE, dayLabelIn, timeIn, usableZone, zoneLabel } from "@/lib/class-times";

const subscribe = () => () => {};
const deviceZone = (): string | null => usableZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
const beforeHydration = (): string | null => null;

/**
 * One class time, in the clock of the device it is read on, with the zone named. The server draws it in Pakistan time (and says so);
 * as soon as the browser reports its zone it is drawn again in that zone. Same rule as the full timetable, so the two never disagree.
 */
export function NextClassTime({ iso, tag, pakistan }: { iso: string; tag: string; pakistan: string }) {
  const device = useSyncExternalStore(subscribe, deviceZone, beforeHydration);
  const zone = device ?? ACADEMY_ZONE;
  return (
    <>
      <bdi>{dayLabelIn(tag, zone, iso)}</bdi>, <bdi dir="ltr">{timeIn(tag, zone, iso)}</bdi>
      {" "}<span className="text-ink-soft">(<bdi dir="ltr">{device ? zoneLabel(device) : pakistan}</bdi>)</span>
    </>
  );
}
