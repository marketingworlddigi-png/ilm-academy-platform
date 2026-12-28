"use client";
import { useState } from "react";

export type QuickCourseOption = { id: string; label: string; mode: "open" | "admission" };
export type QuickCourseGroup = { academy: string; courses: QuickCourseOption[] };

/**
 * The course chooser at the top of the quick admission form, grouped by academy. Under it a line says what will happen for the course
 * that is chosen: an open course enrols at once, a course the academy admits by hand sends it an application. Words come in already
 * translated from the server page. A plain select, so it works without JavaScript too (only the line under it is added by script).
 */
export function QuickCourseField({ groups, defaultId, label, placeholder, neutralHint, openHint, applyHint }: {
  groups: QuickCourseGroup[]; defaultId: string | null; label: string; placeholder: string; neutralHint: string; openHint: string; applyHint: string;
}) {
  const modeOf = (id: string) => groups.flatMap((g) => g.courses).find((c) => c.id === id)?.mode ?? null;
  const [mode, setMode] = useState<"open" | "admission" | null>(defaultId ? modeOf(defaultId) : null);
  return (
    <div>
      <label className="label" htmlFor="course_id">{label}</label>
      <select className="field" id="course_id" name="course_id" required defaultValue={defaultId ?? ""} onChange={(e) => setMode(modeOf(e.target.value))}>
        <option value="" disabled>{placeholder}</option>
        {groups.map((g) => (
          <optgroup key={g.academy} label={g.academy}>
            {g.courses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </optgroup>
        ))}
      </select>
      <p aria-live="polite" className="mt-2 min-h-[2.6rem] rounded-lg bg-paper-2/70 px-3 py-2 text-[0.82rem] leading-snug text-ink-soft">
        {mode === "open" ? openHint : mode === "admission" ? applyHint : neutralHint}
      </p>
    </div>
  );
}
