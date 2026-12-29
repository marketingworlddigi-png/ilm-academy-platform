"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { signOut } from "@/app/[locale]/actions";
import { areasFor, NO_ROLES, type Area } from "@/lib/auth/areas";
import { useRoles } from "./use-roles";

// The academy header's menus. Everything is one client component because the panels (courses, more, account, phone menu) share one
// rule: at most one is open, and a click outside, the Escape key or a click on any link inside closes it.

export type NavLink = { href: string; label: string };
export type NavGroup = { id: string; name: string; /** One line under the group name in the courses panel. */ blurb?: string; items: NavLink[] };
export type NavData = {
  courses: NavGroup[];
  audiences: NavLink[];
  places: NavLink[];
  main: NavLink[];
  more: NavLink[];
  trialHref: string;
  enrollHref: string;
  loginHref: string;
  /** The sign-in page for teachers: the same page, returning to My classes. */
  teacherLoginHref: string;
  profileHref: string;
  /** The language the sign-out form reports, so the server sends the student back to this site's home page. */
  locale: string;
};

type Open = null | "courses" | "more" | "account" | "menu";

/** What the avatar shows. Read from the session in the browser; nothing here is trusted by the server. */
type Who = { initial: string; name: string; email: string };

function whoFrom(user: { email?: string; user_metadata?: Record<string, unknown> } | null | undefined): Who {
  const meta = user?.user_metadata ?? {};
  const email = user?.email ?? "";
  const full = String(meta.full_name ?? meta.name ?? "").trim();
  const name = full || email.split("@")[0] || "Student";
  const initial = (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "S").toUpperCase();
  return { initial, name, email };
}

// The account menu: a card with who is signed in, then one icon row per place, then Sign out on its own.
const rowBase = "group/row flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-[0.95rem] font-medium text-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary";
const rowNeutral = `${rowBase} hover:bg-surface hover:text-primary`;
const rowDanger = `${rowBase} hover:bg-danger/10 hover:text-danger`;
const tile = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-primary transition-colors group-hover/row:border-transparent group-hover/row:bg-white";

function AccountIcon({ kind }: { kind: "learning" | "teaching" | "dashboard" | "account" | "signout" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[1.1rem] w-[1.1rem]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {kind === "learning" ? (
        <>
          <path d="M12 6.5C10.3 5 7.6 4.4 4 4.6V18c3.6-.2 6.3.4 8 1.9 1.7-1.5 4.4-2.1 8-1.9V4.6c-3.6-.2-6.3.4-8 1.9Z" />
          <path d="M12 6.5v13.4" />
        </>
      ) : kind === "teaching" ? (
        <>
          <rect x="3" y="4" width="18" height="12" rx="1.6" />
          <path d="M8 20h8M12 16v4" />
        </>
      ) : kind === "dashboard" ? (
        <>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.4" />
        </>
      ) : kind === "account" ? (
        <>
          <circle cx="12" cy="8.5" r="3.6" />
          <path d="M4.8 20c.6-3.6 3.5-5.6 7.2-5.6s6.6 2 7.2 5.6" />
        </>
      ) : (
        <>
          <path d="M9.5 4.5H6.8a1.8 1.8 0 0 0-1.8 1.8v11.4a1.8 1.8 0 0 0 1.8 1.8h2.7" />
          <path d="M14 8l4 4-4 4M18 12H9.5" />
        </>
      )}
    </svg>
  );
}

/** The picture beside a front door in the account menu. */
const menuIcon = (a: Area): "learning" | "teaching" | "dashboard" => (a.key === "teacher" ? "teaching" : a.key === "student" || a.key === "any" ? "learning" : "dashboard");

/** The signed-in card at the top of both menus: a round initial, the name and, when it adds something, the email. */
function WhoCard({ who, compact = false }: { who: Who; compact?: boolean }) {
  return (
    <div className={`flex items-center gap-3 bg-surface ${compact ? "rounded-xl px-4 py-3" : "px-4 py-3.5"}`}>
      <span aria-hidden="true" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-[1.05rem] font-bold text-white">{who.initial}</span>
      <div className="min-w-0">
        <p className="truncate text-[0.98rem] font-bold text-primary-dark">{who.name}</p>
        {who.email && who.email !== who.name && <p className="truncate text-sm text-muted">{who.email}</p>}
      </div>
    </div>
  );
}

const linkCls = "whitespace-nowrap rounded-md px-2.5 py-2 text-[0.95rem] font-semibold text-primary-dark transition-colors hover:bg-surface hover:text-primary";
const trigger = (on: boolean) => `${linkCls} inline-flex items-center gap-1.5 ${on ? "bg-surface text-primary" : ""}`;

function Chevron({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 8 5 5 5-5" />
    </svg>
  );
}

/** One line icon per course group, drawn on a 24px grid. A group added later falls back to the open book. */
function GroupIcon({ id }: { id: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[1.35rem] w-[1.35rem]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {id === "memorizing" ? (
        <>
          <path d="M7 3.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V4.5a1 1 0 0 1 1-1Z" />
          <path d="m9.2 9.6 2 2 3.6-3.8" />
        </>
      ) : id === "understanding" ? (
        <>
          <path d="M12 3a6 6 0 0 0-3.4 10.9c.6.5.9 1.1.9 1.8v.5h5v-.5c0-.7.3-1.3.9-1.8A6 6 0 0 0 12 3Z" />
          <path d="M9.6 18.4h4.8M10.6 20.8h2.8" />
        </>
      ) : id === "faith" ? (
        <>
          <path d="M3 18h18" />
          <path d="M6.5 18a5.5 5.5 0 0 1 11 0" />
          <path d="M12 10.8V8.8M6.9 12.9l-1.4-1.4M17.1 12.9l1.4-1.4" />
        </>
      ) : (
        <>
          <path d="M12 6.5C10.3 5 7.6 4.4 4 4.6V18c3.6-.2 6.3.4 8 1.9 1.7-1.5 4.4-2.1 8-1.9V4.6c-3.6-.2-6.3.4-8 1.9Z" />
          <path d="M12 6.5v13.4" />
        </>
      )}
    </svg>
  );
}

/** The small arrow at the end of a menu row. It is hidden until the row is hovered or focused, so a long list stays calm. */
function RowArrow({ always = false }: { always?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 transition duration-200 ${always ? "group-hover/link:translate-x-0.5" : "-translate-x-1.5 opacity-0 group-hover/link:translate-x-0 group-hover/link:opacity-100 group-focus-visible/link:translate-x-0 group-focus-visible/link:opacity-100"}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 10h11M11 5.5 15.5 10 11 14.5" />
    </svg>
  );
}

/** Each group has its own accent from the site palette. It colours the icon tile, the rule under the heading and the row hover. */
const GROUP_ACCENT: Record<string, string> = {
  reading: "var(--primary)",
  memorizing: "var(--gold-deep)",
  understanding: "var(--plum)",
  faith: "var(--vermilion)",
};
const accentStyle = (id: string, i = 0) => ({ "--acc": GROUP_ACCENT[id] ?? "var(--primary)", "--i": i }) as React.CSSProperties;

export function AcademyNav({ data }: { data: NavData }) {
  const [open, setOpen] = useState<Open>(null);
  // undefined: not checked yet (the server-rendered "Student login" stays), null: signed out, otherwise who is signed in.
  const [who, setWho] = useState<Who | null | undefined>(undefined);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const down = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, []);

  // The menu lists only the doors that are this person's own (a student, a teacher, the person who runs the academy, the owner).
  const { roles } = useRoles();
  const areas = areasFor(roles ?? NO_ROLES);

  // Only chooses between "Student login" and the avatar menu; every protected page still checks the session on the server.
  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    supabase.auth.getSession().then(({ data: s }) => { if (alive) setWho(s.session ? whoFrom(s.session.user) : null); }, () => { if (alive) setWho(null); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setWho(session ? whoFrom(session.user) : null));
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const toggle = (which: Exclude<Open, null>) => setOpen((o) => (o === which ? null : which));
  const closeOnLink = (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest("a")) setOpen(null); };
  const signOutForm = (cls: string, button: React.ReactNode) => (
    <form action={signOut} className={cls}>
      <input type="hidden" name="locale" value={data.locale} />
      {button}
    </form>
  );

  return (
    <div ref={root} className="contents">
      {/* Wide screens: the full menu */}
      <nav aria-label="Main" className="ms-4 hidden flex-1 items-center gap-0.5 xl:flex">
        <button type="button" className={trigger(open === "courses")} aria-expanded={open === "courses"} aria-controls="menu-courses" onClick={() => toggle("courses")}>
          Courses <Chevron open={open === "courses"} />
        </button>
        {data.main.map((l) => <Link key={l.href} href={l.href} className={linkCls} onClick={() => setOpen(null)}>{l.label}</Link>)}
        <div className="relative">
          <button type="button" className={trigger(open === "more")} aria-expanded={open === "more"} aria-controls="menu-more" onClick={() => toggle("more")}>
            More <Chevron open={open === "more"} />
          </button>
          {open === "more" && (
            <div id="menu-more" onClick={closeOnLink} className="absolute start-0 top-full z-50 mt-2 w-64 rounded-xl border border-line bg-sheet p-2 shadow-[0_18px_40px_-18px_rgba(8,50,63,0.45)]">
              {data.more.map((l) => <Link key={l.href} href={l.href} className="block rounded-md px-3 py-2 text-[0.95rem] text-ink transition-colors hover:bg-surface hover:text-primary">{l.label}</Link>)}
              <p className="mt-1 border-t border-line px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-[0.16em] text-gold-deep">Where we teach</p>
              {data.places.map((l) => <Link key={l.href} href={l.href} className="block rounded-md px-3 py-2 text-[0.95rem] text-ink transition-colors hover:bg-surface hover:text-primary">{l.label}</Link>)}
            </div>
          )}
        </div>
      </nav>

      <div className="ms-auto flex items-center gap-2 sm:gap-3">
        {!who && <Link href={data.loginHref} className="hidden whitespace-nowrap rounded-md px-2.5 py-2 text-[0.95rem] font-semibold text-primary-dark transition-colors hover:bg-surface hover:text-primary xl:inline-block">Student login</Link>}
        {/* Signed in on a phone: the avatar takes this spot (the trial button is still the last thing in the phone menu). */}
        <Link href={data.enrollHref} className="hidden items-center justify-center whitespace-nowrap rounded-[10px] border-2 border-primary-dark px-3.5 py-2 text-[0.9rem] font-bold text-primary-dark transition-colors hover:bg-primary-dark hover:text-white xl:inline-flex">Enroll now</Link>
        <Link href={data.trialHref} className={`btn-shine relative ${who ? "hidden sm:inline-flex" : "inline-flex"} items-center justify-center whitespace-nowrap rounded-[10px] bg-gold px-4 py-2.5 text-[0.9rem] font-bold text-ink transition-shadow hover:shadow-[0_0_0_4px_rgba(245,166,35,0.28)] sm:px-5 sm:text-[0.95rem] xl:px-4`}>
          <span className="sm:hidden">Free trial</span><span className="hidden sm:inline">Free trial class</span>
        </Link>
        {who && (
          <div className="relative">
            <button type="button" aria-label={`Account menu, signed in as ${who.name}`} aria-haspopup="true" aria-expanded={open === "account"} aria-controls="menu-account" onClick={() => toggle("account")}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-[1.05rem] font-bold text-white ring-2 transition-shadow hover:ring-gold ${open === "account" ? "ring-gold" : "ring-transparent"}`}>
              <span aria-hidden="true">{who.initial}</span>
            </button>
            {open === "account" && (
              <div id="menu-account" onClick={closeOnLink} className="menu-in absolute end-0 top-full z-50 mt-2 w-[min(18rem,calc(100vw-5rem))] overflow-hidden rounded-2xl border border-line bg-sheet shadow-[0_18px_40px_-18px_rgba(8,50,63,0.45)]">
                <WhoCard who={who} />
                <div className="p-1.5">
                  {areas.map((a) => (
                    <Link key={a.key} href={a.href} className={rowNeutral}><span className={tile}><AccountIcon kind={menuIcon(a)} /></span>{a.menu}</Link>
                  ))}
                  <Link href={data.profileHref} className={rowNeutral}><span className={tile}><AccountIcon kind="account" /></span>Account</Link>
                </div>
                {signOutForm("border-t border-line p-1.5", <button type="submit" className={rowDanger}><span className={tile}><AccountIcon kind="signout" /></span>Sign out</button>)}
              </div>
            )}
          </div>
        )}
        <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-line text-primary-dark xl:hidden" aria-label={open === "menu" ? "Close menu" : "Open menu"} aria-expanded={open === "menu"} aria-controls="menu-phone" onClick={() => toggle("menu")}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open === "menu" ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>

      {/* Courses: one wide panel. Four columns, one per thing a student wants to do, and a dark band below for the other ways in. */}
      {open === "courses" && (
        <div id="menu-courses" onClick={closeOnLink} className="menu-in absolute inset-x-0 top-full z-50 hidden border-b border-line bg-sheet shadow-[0_28px_48px_-26px_rgba(8,50,63,0.55)] xl:block">
          <div className="mx-auto grid max-w-6xl grid-cols-4 gap-x-3 px-5 pb-6 pt-6">
            {data.courses.map((g, i) => (
              <div key={g.id} role="group" aria-label={g.name} style={accentStyle(g.id, i)} className="menu-col group/col rounded-2xl p-3 transition-colors duration-200 hover:bg-surface">
                <div className="flex min-h-[5.1rem] items-start gap-3">
                  <span className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--acc)] text-white shadow-[0_6px_14px_-6px_var(--acc)] transition-transform duration-200 group-hover/col:scale-105">
                    <GroupIcon id={g.id} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[1.02rem] font-bold leading-snug text-primary-dark">{g.name}</p>
                    {g.blurb && <p className="mt-1 line-clamp-3 text-[0.82rem] leading-snug text-muted">{g.blurb}</p>}
                  </div>
                </div>
                <span aria-hidden="true" className="mb-2 mt-2 block h-0.5 w-full bg-gradient-to-r from-[var(--acc)] to-transparent opacity-50" />
                <ul>
                  {g.items.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="group/link flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[0.95rem] font-medium text-ink transition-colors hover:bg-white hover:text-[color:var(--acc)] hover:shadow-[0_1px_0_rgba(8,50,63,0.06)] focus-visible:bg-white focus-visible:text-[color:var(--acc)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--acc)]">
                        <span>{l.label}</span>
                        <RowArrow />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="bg-primary-dark text-white">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5 text-[0.95rem]">
              <Link href="/courses" className="group/link inline-flex items-center gap-2 font-bold text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
                All courses <RowArrow always />
              </Link>
              <span aria-hidden="true" className="h-5 w-px bg-white/25" />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-white/70">Classes for</span>
                {data.audiences.map((l) => (
                  <Link key={l.href} href={l.href} className="rounded-full border border-white/25 px-3.5 py-1 text-sm font-semibold text-white transition-colors hover:border-gold hover:bg-gold hover:text-ink focus-visible:border-gold focus-visible:bg-gold focus-visible:text-ink focus-visible:outline-none">{l.label}</Link>
                ))}
              </div>
              <Link href={data.trialHref} className="group/link ms-auto inline-flex items-center gap-2 text-white/80 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
                Not sure where to start? <span className="font-bold text-gold">Book a free trial class</span> <RowArrow always />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Phones and tablets: one scrolling list */}
      {open === "menu" && (
        <div id="menu-phone" onClick={closeOnLink} className="smart-scroll absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-7.5rem)] overflow-y-auto border-b border-line bg-sheet shadow-[0_24px_40px_-24px_rgba(8,50,63,0.5)] xl:hidden">
          <div className="mx-auto max-w-6xl px-5 py-4">
            <details className="group border-b border-line" open>
              <summary className="flex cursor-pointer list-none items-center justify-between py-3 text-lg font-semibold text-primary-dark [&::-webkit-details-marker]:hidden">
                Courses <span className="group-open:rotate-180"><Chevron open={false} /></span>
              </summary>
              <div className="pb-3">
                {data.courses.map((g) => (
                  <div key={g.id} style={accentStyle(g.id)} className="mb-4">
                    <p className="flex items-center gap-2.5 text-[0.98rem] font-bold text-primary-dark">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--acc)] text-white"><GroupIcon id={g.id} /></span>
                      {g.name}
                    </p>
                    <ul className="ms-4 mt-1 border-s-2 border-[color-mix(in_srgb,var(--acc)_35%,transparent)] ps-4">
                      {g.items.map((l) => <li key={l.href}><Link href={l.href} className="block py-2 text-[0.98rem] text-ink">{l.label}</Link></li>)}
                    </ul>
                  </div>
                ))}
                <Link href="/courses" className="block py-2 font-bold text-primary">All courses</Link>
              </div>
            </details>
            <ul className="divide-y divide-line">
              {data.main.map((l) => <li key={l.href}><Link href={l.href} className="block py-3 text-lg font-semibold text-primary-dark">{l.label}</Link></li>)}
              {data.audiences.map((l) => <li key={l.href}><Link href={l.href} className="block py-3 text-[1.02rem] text-ink">{l.label}</Link></li>)}
              {data.places.map((l) => <li key={l.href}><Link href={l.href} className="block py-3 text-[1.02rem] text-ink">{l.label}</Link></li>)}
              {data.more.map((l) => <li key={l.href}><Link href={l.href} className="block py-3 text-[1.02rem] text-ink">{l.label}</Link></li>)}
              {who ? (
                <>
                  <li className="py-3"><WhoCard who={who} compact /></li>
                  {areas.map((a) => (
                    <li key={a.key}><Link href={a.href} className="flex items-center gap-3 py-3 text-lg font-semibold text-primary-dark"><span className={tile}><AccountIcon kind={menuIcon(a)} /></span>{a.menu}</Link></li>
                  ))}
                  <li><Link href={data.profileHref} className="flex items-center gap-3 py-3 text-[1.02rem] text-ink"><span className={tile}><AccountIcon kind="account" /></span>Account</Link></li>
                  <li>{signOutForm("", <button type="submit" className="flex w-full items-center gap-3 py-3 text-start text-[1.02rem] text-danger"><span className={tile}><AccountIcon kind="signout" /></span>Sign out</button>)}</li>
                </>
              ) : (
                <>
                  <li><Link href={data.loginHref} className="block py-3 text-lg font-semibold text-primary-dark">Student login</Link></li>
                  <li><Link href={data.teacherLoginHref} className="block py-3 text-lg font-semibold text-primary-dark">Teacher login</Link></li>
                </>
              )}
            </ul>
            <div className="my-5 grid gap-3">
              <Link href={data.trialHref} className="flex items-center justify-center rounded-[10px] bg-gold px-5 py-3.5 text-base font-bold text-ink">Book a free trial class</Link>
              <Link href={data.enrollHref} className="flex items-center justify-center rounded-[10px] border-2 border-primary-dark px-5 py-3 text-base font-bold text-primary-dark">Enroll now</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
