/* eslint-disable @next/next/no-img-element -- pictures the academy uploaded, shown as they are */
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/[locale]/actions";
import { defaultLocale, href, isLocale } from "@/lib/i18n/config";
import { DashNav, type NavItem } from "./dash-nav";
import { Icon, type IconName } from "./icons";

/**
 * The frame shared by the academy dashboard and the platform admin: a dark teal side menu on large screens, a brand row with a
 * sideways-scrolling menu on phones, and the page on the cream surface. It carries its own sign-out, so the public header is hidden here.
 * Pages render their own <main>, so this wraps them in a plain element.
 */
export function DashShell({ locale, title, kicker, logoUrl, mark, markNode, nav, navLabel, viewHref, viewLabel, switchHref, switchLabel, footerLinks, signOutLabel = "Sign out", who, children }: {
  locale: string; title: string; kicker: string; logoUrl?: string | null; mark: string;
  /** A ready-made emblem shown in place of the logo picture and the initials (the students' area uses the academy's own mark). */
  markNode?: ReactNode; nav: NavItem[]; navLabel: string;
  viewHref?: string; viewLabel?: string; switchHref?: string; switchLabel?: string;
  /** Links at the foot of the side menu, above Sign out. Left out, the menu shows "Sign-in security" for the staff dashboards. */
  footerLinks?: { href: string; label: string; icon: IconName }[];
  /** The Sign out wording, so a translated page does not show it in English. */
  signOutLabel?: string; who?: string | null; children: ReactNode;
}) {
  const signOutForm = (
    <form action={signOut}>
      <input type="hidden" name="locale" value={locale} />
      <button type="submit" className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[0.98rem] font-medium text-white/70 transition-colors hover:bg-white/[0.07] hover:text-white">
        <Icon name="logout" className="h-[1.15rem] w-[1.15rem] text-white/55" /> {signOutLabel}
      </button>
    </form>
  );
  return (
    <div className="dash-root min-h-screen bg-surface text-ink lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="sb-dark flex flex-col bg-primary-dark text-white lg:sticky lg:top-0 lg:h-screen lg:overflow-hidden">
        <div className="flex items-center gap-3 px-4 pb-3 pt-4 lg:px-5 lg:pb-5 lg:pt-6">
          {markNode ? <span className="shrink-0">{markNode}</span> : (
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-gold font-display text-lg text-ink ring-1 ring-white/20">
              {logoUrl ? <img src={logoUrl} alt="" className="h-full w-full object-cover" /> : mark}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-words font-display text-[1.15rem] leading-tight">{title}</span>
            <span className="block truncate text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-gold">{kicker}</span>
          </span>
          <span className="flex items-center gap-1 lg:hidden">
            {switchHref && <Link href={switchHref} aria-label={switchLabel ?? "Switch dashboard"} className="grid h-9 w-9 place-items-center rounded-lg text-gold hover:bg-white/10"><Icon name="layers" className="h-[1.1rem] w-[1.1rem]" /></Link>}
            {viewHref &&<Link href={viewHref} aria-label={viewLabel ?? "View public page"} className="grid h-9 w-9 place-items-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white"><Icon name="external" className="h-[1.1rem] w-[1.1rem]" /></Link>}
            <form action={signOut}><input type="hidden" name="locale" value={locale} /><button type="submit" aria-label={signOutLabel} className="grid h-9 w-9 place-items-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white"><Icon name="logout" className="h-[1.1rem] w-[1.1rem]" /></button></form>
          </span>
        </div>
        <DashNav items={nav} label={navLabel} />
        <div className="hidden shrink-0 border-t border-white/10 p-3 lg:block">
          {switchHref && (
            <Link href={switchHref} className="mb-2 flex items-center gap-3 rounded-xl border border-gold/40 px-3 py-2.5 text-[0.98rem] font-semibold text-gold transition-colors hover:bg-white/[0.07]">
              <Icon name="layers" className="h-[1.15rem] w-[1.15rem]" /> {switchLabel ?? "Switch dashboard"}
            </Link>
          )}
          {viewHref && (
            <Link href={viewHref} className="mb-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.98rem] font-medium text-gold transition-colors hover:bg-white/[0.07]">
              <Icon name="external" className="h-[1.15rem] w-[1.15rem]" /> {viewLabel ?? "View public page"}
            </Link>
          )}
          {footerLinks ? footerLinks.map((l) => (
            <Link key={l.href} href={l.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.98rem] font-medium text-white/70 transition-colors hover:bg-white/[0.07] hover:text-white">
              <Icon name={l.icon} className="h-[1.15rem] w-[1.15rem] text-white/55" /> {l.label}
            </Link>
          )) : (
            <Link href={href(isLocale(locale) ? locale : defaultLocale, "/admin/security")} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.98rem] font-medium text-white/70 transition-colors hover:bg-white/[0.07] hover:text-white">
              <Icon name="lock" className="h-[1.15rem] w-[1.15rem] text-white/55" /> Sign-in security
            </Link>
          )}
          {signOutForm}
          {who && <p className="mt-2 truncate px-3 pb-1 text-[0.85rem] text-white/55">{who}</p>}
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
