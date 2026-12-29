"use client";

import { useSyncExternalStore } from "react";
import { ACADEMY_ZONE, dayLabelIn, timeIn, usableZone, zoneLabel } from "@/lib/class-times";

const subscribe = () => () => {};
const deviceZone = (): string | null => usableZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
const beforeHydration = (): string | null => null;

/**
 * A class's day and start time in the clock of the device it is read on. The server draws it in Pakistan time (and says so); as soon as
 * the browser reports its zone the same text is drawn again in that zone. Same approach as the student timetable.
 */
export function LocalWhen({ iso, tag }: { iso: string; tag: string }) {
  const device = useSyncExternalStore(subscribe, deviceZone, beforeHydration);
  const zone = device ?? ACADEMY_ZONE;
  return (
    <span dir="ltr">
      {dayLabelIn(tag, zone, iso)}, {timeIn(tag, zone, iso)}
      <span className="text-ink-soft"> ({device ? zoneLabel(device) : "Pakistan time"})</span>
    </span>
  );
}
