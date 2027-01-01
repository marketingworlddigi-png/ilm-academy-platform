"use client";
import { useMemo, useState } from "react";

/**
 * A searchable list of checkboxes for choosing several students at once. Posts every ticked student as a repeated `name` field.
 * Works as a plain form without scripting too: the list is real checkboxes and the filter only hides rows.
 */
export function StudentPicker({ students, name = "students", empty = "No students to choose from." }: {
  students: { id: string; name: string; note?: string }[]; name?: string; empty?: string;
}) {
  const [q, setQ] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? students.filter((s) => s.name.toLowerCase().includes(needle)) : students;
  }, [q, students]);
  if (students.length === 0) return <p className="text-[0.9rem] text-ink-soft">{empty}</p>;
  const toggle = (id: string, on: boolean) => setTicked((prev) => { const n = new Set(prev); if (on) n.add(id); else n.delete(id); return n; });
  const allShown = shown.length > 0 && shown.every((s) => ticked.has(s.id));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="field min-w-0 flex-1" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search students" />
        <button type="button" className="btn btn-ghost !px-3 !py-2 text-[0.85rem]"
          onClick={() => setTicked((prev) => { const n = new Set(prev); shown.forEach((s) => (allShown ? n.delete(s.id) : n.add(s.id))); return n; })}>
          {allShown ? "Clear shown" : "Select shown"}
        </button>
      </div>
      <ul className="smart-scroll smart-scroll-fade mt-2 max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {students.map((s) => {
          const hide = !shown.includes(s);
          return (
            <li key={s.id} hidden={hide}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[0.92rem] hover:bg-paper-2">
                <input type="checkbox" name={name} value={s.id} checked={ticked.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                {s.note && <span className="text-[0.84rem] text-ink-soft">{s.note}</span>}
              </label>
            </li>
          );
        })}
        {shown.length === 0 && <li className="px-3 py-3 text-[0.9rem] text-ink-soft">Nobody matches that search.</li>}
      </ul>
      <p className="mt-1.5 text-[0.84rem] text-ink-soft" aria-live="polite">{ticked.size} selected</p>
    </div>
  );
}
