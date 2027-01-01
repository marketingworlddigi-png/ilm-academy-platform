"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";
import { useSidebar } from "./sidebar-state";

/** `group` names a section: its caption shows above the first item of each run, on large screens only. */
export type NavItem = { href: string; label: string; icon: IconName; badge?: number; exact?: boolean; group?: string };

/**
 * The dashboard menu. A vertical list beside the page on large screens; on phones the same links become a row that scrolls
 * sideways under the header, so nothing is hidden behind a menu button. The link for the page you are on is marked.
 */
export function DashNav({ items, label }: { items: NavItem[]; label: string }) {
  const path = usePathname() ?? "";
  const { collapsed } = useSidebar();
  const active = (i: NavItem) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));
  return (
    <nav aria-label={label} className="dash-nav smart-scroll smart-scroll-fade lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
      <ul className="smart-scroll-x flex gap-1 overflow-x-auto px-3 pb-2 lg:flex-col lg:overflow-visible lg:px-3 lg:pb-0">
        {items.map((i, idx) => {
          const on = active(i);
          const caption = i.group && i.group !== items[idx - 1]?.group ? i.group : null;
          return (
            <li key={i.href} className="shrink-0">
              {caption && !collapsed && <p className={`hidden px-3 pb-1 text-[0.66rem] font-bold uppercase tracking-[0.14em] text-white/45 lg:block ${idx ? "pt-4" : "pt-1"}`}>{caption}</p>}
              {caption && collapsed && idx > 0 && <div aria-hidden="true" className="mx-3 mb-2 mt-3 hidden h-px bg-white/15 lg:block" />}
              <Link href={i.href} aria-current={on ? "page" : undefined} title={collapsed ? i.label : undefined}
                className={`group relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[0.84rem] lg:py-2 ${collapsed ? "lg:justify-center lg:px-0" : ""} font-medium transition-colors ${on ? "bg-white/[0.14] text-white" : "text-white/70 hover:bg-white/[0.07] hover:text-white"}`}>
                {on && <span aria-hidden="true" className="absolute inset-y-2 start-0 hidden w-[3px] rounded-full bg-gold lg:block" />}
                <Icon name={i.icon} className={`h-[1.05rem] w-[1.05rem] ${on ? "text-gold" : "text-white/55 group-hover:text-white/80"}`} />
                <span className={`whitespace-nowrap ${collapsed ? "lg:sr-only" : ""}`}>{i.label}</span>
                {!!i.badge && i.badge > 0 && (
                  <span className={`ms-auto rounded-full bg-gold px-1.5 py-px text-[0.66rem] font-bold leading-[1.35] text-ink ${collapsed ? "lg:absolute lg:end-1 lg:top-0 lg:ms-0 lg:px-1 lg:text-[0.6rem]" : ""}`} aria-label={`${i.badge} waiting`}>{i.badge > 99 ? "99+" : i.badge}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
