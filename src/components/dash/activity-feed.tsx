import { Icon, type IconName } from "./icons";
import { ago } from "@/modules/academy-platform/format";
import type { ActivityRow } from "@/modules/academy-platform/types";

const KIND: Record<string, { icon: IconName; label: string }> = {
  enrolled: { icon: "book", label: "Enrolment" },
  joined: { icon: "users", label: "New student" },
  admission: { icon: "inbox", label: "Application" },
  course: { icon: "layers", label: "Course" },
  certificate: { icon: "award", label: "Certificate" },
  invoice: { icon: "wallet", label: "Payment" },
  academy: { icon: "building", label: "Academy" },
};

/** A timeline of what happened lately. `showAcademy` names the academy on each line (platform view). */
export function ActivityFeed({ rows, showAcademy = false, now }: { rows: ActivityRow[]; showAcademy?: boolean; now?: number }) {
  return (
    <ol className="divide-y divide-line">
      {rows.map((r, i) => {
        const k = KIND[r.kind] ?? { icon: "activity" as IconName, label: "Update" };
        return (
          <li key={`${r.happened_at}-${i}`} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#dff0f3] text-primary"><Icon name={k.icon} className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.92rem] leading-snug">{r.summary}</span>
              <span className="mt-0.5 block text-[0.84rem] text-ink-soft">
                {showAcademy && <>{r.academy_name} · </>}{k.label} · {ago(r.happened_at, now)}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
