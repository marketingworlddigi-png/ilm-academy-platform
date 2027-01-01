import Link from "next/link";
import { href, type Locale } from "@/lib/i18n/config";
import type { getT } from "@/lib/i18n/t";
import { Arrow } from "@/lib/i18n/rich";
import { NextClassTime } from "@/components/next-class-time";
import type { MyBatchRow } from "@/modules/academy-platform/classroom";

/**
 * What a student sees under a course they are enrolled in: the batch they are in for it, the teacher, and the next class, with a way
 * to the full timetable. `rows` is null when the database cannot say yet, which draws nothing; an empty list means enrolled but not in
 * a batch, which is only worth saying (`tell`) on the academy's own site, where every course is taught live.
 */
export function CourseClasses({ rows, tell, locale, tag, t }: { rows: MyBatchRow[] | null; tell: boolean; locale: Locale; tag: string; t: ReturnType<typeof getT> }) {
  if (rows === null) return null;
  if (rows.length === 0) {
    if (!tell) return null;
    return (
      <p className="mt-4 border-t border-line pt-3 text-sm text-ink-soft">
        {t("You are enrolled, but you are not in a batch yet. When your academy adds you to one, your teacher and class times show here.")}
      </p>
    );
  }
  return (
    <div className="mt-4 border-t border-line pt-3 text-sm">
      <ul className="space-y-3">
        {rows.map((b) => (
          <li key={b.batch_id}>
            <p className="font-semibold"><bdi>{b.batch_name}</bdi>{b.batch_kind === "one_to_one" && <span className="ms-2 rounded-full bg-[#dff0f3] px-2 py-0.5 text-[0.78rem] font-semibold text-primary-dark">{t("One-to-one")}</span>}</p>
            <p className="text-ink-soft">{b.teacher_name ? t("Teacher: {name}", { name: b.teacher_name }) : t("Teacher to be confirmed")}</p>
            <p>
              {b.next_class
                ? <>{t("Next class:")} <NextClassTime iso={b.next_class} tag={tag} pakistan={t("Pakistan time")} /></>
                : <span className="text-ink-soft">{t("No class scheduled yet")}</span>}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3"><Link href={href(locale, "/learn/classes")} className="font-semibold text-primary hover:underline">{t("My classes")} <Arrow /></Link></p>
    </div>
  );
}
