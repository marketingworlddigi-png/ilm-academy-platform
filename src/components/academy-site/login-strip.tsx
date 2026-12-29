"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LoginIcon } from "./login-icon";

// The thin bar above the header with the two front doors: one for students and parents, one for teachers.
// It sits before the sticky header, so it is the first thing on every page and scrolls away as the page does.
// Signed out (or not checked yet) it says "login"; signed in it says "area" and points at the same two places.
// Only the words change, so the bar never changes height. Every page behind these links still checks the session on the server.

export type LoginStripProps = {
  studentHref: string;
  teacherHref: string;
  studentAreaHref: string;
  teacherAreaHref: string;
};

const pill =
  "inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/35 px-3 py-0.5 text-[0.8rem] font-semibold text-white transition-colors " +
  "hover:border-gold hover:bg-gold hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function LoginStrip({ studentHref, teacherHref, studentAreaHref, teacherAreaHref }: LoginStripProps) {
  // undefined: not checked yet, so the server-rendered "login" words stay. null: signed out. true: signed in.
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) setSignedIn(Boolean(data.session)); }, () => { if (alive) setSignedIn(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(Boolean(session)));
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const on = signedIn === true;
  return (
    <nav aria-label="Sign in" className="bg-primary-dark text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-1">
        <p className="hidden text-[0.8rem] text-white/80 sm:block">Already learning or teaching with us? Go straight to your classes.</p>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-2">
          <Link href={on ? studentAreaHref : studentHref} className={pill}>
            <LoginIcon kind="student" size={15} />
            {on ? "Student area" : "Student login"}
          </Link>
          <Link href={on ? teacherAreaHref : teacherHref} className={pill}>
            <LoginIcon kind="teacher" size={15} />
            {on ? "Teacher area" : "Teacher login"}
          </Link>
        </div>
      </div>
    </nav>
  );
}
