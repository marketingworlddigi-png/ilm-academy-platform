import Link from "next/link";
import type { Tr } from "@/lib/i18n/t";
import { Icon } from "@/components/dash/icons";

/**
 * The two large choices at the top of the sign-up and sign-in forms: student or academy. Links rather than a script, so it works
 * without JavaScript and each mode has its own address.
 */
export function AuthModeSwitch({ label, mode, studentHref, academyHref, t }: {
  label: string; mode: "student" | "academy"; studentHref: string; academyHref: string; t: Tr;
}) {
  const tabs = [
    { id: "student" as const, icon: "book" as const, title: t("Student"), caption: t("For learning"), to: studentHref },
    { id: "academy" as const, icon: "building" as const, title: t("Academy"), caption: t("For running an academy"), to: academyHref },
  ];
  return (
    <nav aria-label={label} className="mb-9 grid grid-cols-2 gap-1.5 rounded-2xl bg-paper-2 p-1.5">
      {tabs.map((tab) => {
        const on = tab.id === mode;
        return (
          <Link key={tab.id} href={tab.to} replace aria-current={on ? "page" : undefined}
            className={`flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2.5 transition-colors sm:gap-3 sm:px-3.5 sm:py-3 ${on ? "bg-sheet text-primary-dark shadow-[0_1px_2px_rgba(8,50,63,.12),0_8px_18px_-10px_rgba(8,50,63,.35)]" : "text-ink-soft hover:bg-sheet/60 hover:text-ink"}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg sm:h-9 sm:w-9 ${on ? "bg-primary text-white" : "bg-sheet text-primary"}`}>
              <Icon name={tab.icon} className="h-[1.05rem] w-[1.05rem]" />
            </span>
            <span className="min-w-0">
              <span className="block text-[0.95rem] font-semibold leading-tight">{tab.title}</span>
              <span className="mt-0.5 block text-[0.72rem] leading-snug opacity-80 sm:text-[0.76rem]">{tab.caption}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
