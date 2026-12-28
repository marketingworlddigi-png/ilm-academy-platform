"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { signOut } from "@/app/[locale]/actions";

/** A mortarboard: solid board, open cap and tassel line. Drawn in currentColor so the login pill can colour it gold. */
function CapIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4 2.5 9 12 14l9.5-5L12 4Z" fill="currentColor" />
      <path d="M6.5 11.6V16c0 1.2 2.4 2.8 5.5 2.8s5.5-1.6 5.5-2.8v-4.4" />
      <path d="M21.5 9v6" />
    </svg>
  );
}

export type AuthLabels = { myLearning: string; signOut: string; signIn: string; start: string };

// The header lives in the layout and stays static so public pages remain cacheable. Whether someone is signed in is read in
// the browser from the session cookie. This only chooses which links to show; every protected page and action still checks the
// session on the server.
//
// tone="bar" is the compact version for the dark bar that stays on screen after the main header has scrolled away: smaller pills,
// the login drawn as a gold outline, and on phones only the login (the sign-up and sign-out are in the menu).
export function HeaderAuth({ locale, labels, accountHref, loginHref, signupHref, tone = "light" }: { locale: string; labels: AuthLabels; accountHref: string; loginHref: string; signupHref: string; tone?: "light" | "bar" }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const bar = tone === "bar";

  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    supabase.auth.getSession().then(({ data }) => { if (alive) setSignedIn(!!data.session); });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(!!session));
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  // Until the browser has checked, show nothing rather than the wrong buttons.
  if (signedIn === null) return <span aria-hidden="true" className={bar ? "inline-block h-8 w-32 sm:w-64" : "inline-block h-10 w-72"} />;

  if (signedIn) {
    return (
      <>
        <Link href={accountHref} className={bar ? "btn btn-pill btn-bar btn-login-bar" : "btn btn-pill btn-login"}>{labels.myLearning}<CapIcon /></Link>
        <form action={signOut} className={bar ? "btn-bar-more" : undefined}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className={bar ? "btn btn-pill btn-bar btn-out-bar" : "btn btn-pill btn-ghost"}>{labels.signOut}</button>
        </form>
      </>
    );
  }
  return (
    <>
      <Link href={loginHref} className={bar ? "btn btn-pill btn-bar btn-login-bar" : "btn btn-pill btn-login"}>{labels.signIn}<CapIcon /></Link>
      <Link href={signupHref} className={bar ? "btn btn-pill btn-signup btn-bar btn-bar-more" : "btn btn-pill btn-signup"}>{labels.start}</Link>
    </>
  );
}
