"use client";
import Link from "next/link";
import { barAreasFor, NO_ROLES, type Area } from "@/lib/auth/areas";
import { LoginIcon } from "./login-icon";
import { useRoles } from "./use-roles";

// The thin bar above the header with the two front doors: one for students and parents, one for teachers.
// It sits before the sticky header, so it is the first thing on every page and scrolls away as the page does.
// Signed out (or not checked yet) it says "login". Signed in it shows only the doors that are that person's own: a student sees the
// Student area, a teacher the Teacher area, someone who runs the academy its dashboard (and the owner the admin console), and a person
// who is several of these sees each. The owner and the people who run an academy are the exception: their bar shows only the staff
// doors, and "My learning" stays in the account menu for the day they study too. The bar keeps one row, so it never changes height.
// Every page behind these links still checks the session on the server.

export type LoginStripProps = {
  studentHref: string;
  teacherHref: string;
  /** The academy's contact email, when one is set. Left out of the bar when it is not. */
  email?: string | null;
};

const pill =
  "inline-flex min-h-8 flex-1 items-center sm:flex-none justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/35 px-3 py-0.5 text-[0.8rem] font-semibold text-white transition-colors " +
  "hover:border-gold hover:bg-gold hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

const iconFor = (a: Area) => (a.key === "teacher" ? "teacher" : a.key === "student" || a.key === "any" ? "student" : "staff");

export function LoginStrip({ studentHref, teacherHref, email }: LoginStripProps) {
  // signedIn undefined: not checked yet, so the server-rendered "login" words stay. roles null: signed in, still being read.
  const { signedIn, roles } = useRoles();
  const areas = signedIn === true ? barAreasFor(roles ?? NO_ROLES) : null;
  return (
    <nav aria-label="Sign in" className="bg-primary-dark text-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-5 py-1 sm:flex-row sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-4 text-[0.8rem] text-white/80">
          {email && (
            <a
              href={`mailto:${email}`}
              className="inline-flex min-h-7 items-center gap-1.5 font-semibold text-white transition-colors hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:min-h-8"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m4 7.5 8 6 8-6" />
              </svg>
              {email}
            </a>
          )}
          <p className="hidden lg:block">Already learning or teaching with us? Go straight to your classes.</p>
        </div>
        <div className="flex w-full flex-wrap items-center justify-center gap-2 sm:w-auto sm:justify-end">
          {areas ? (
            areas.map((a) => (
              <Link key={a.key} href={a.href} className={pill}>
                <LoginIcon kind={iconFor(a)} size={15} />
                {a.label}
              </Link>
            ))
          ) : (
            <>
              <Link href={studentHref} className={pill}>
                <LoginIcon kind="student" size={15} />
                Student login
              </Link>
              <Link href={teacherHref} className={pill}>
                <LoginIcon kind="teacher" size={15} />
                Teacher login
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
