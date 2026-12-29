"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { readReferralProgram, referralIsOn } from "@/modules/academy-platform/site-referral";

// The "Refer a family" link in the footer. The footer is on every page, including pages that are built once and kept, so it cannot ask the
// database on the server without making all of them wait for it. Instead the browser asks once per visit (the answer is on or off, nothing
// else) and the link appears only when the owner's program is on. Until it knows, and on any error, there is no link: the list simply has
// one item fewer, so nothing moves.

let asked: Promise<boolean> | null = null;

function programIsOn(): Promise<boolean> {
  asked ??= (async () => {
    try {
      const { data, error } = await createClient().rpc("site_referral_program");
      return !error && referralIsOn(readReferralProgram(data));
    } catch {
      return false;
    }
  })();
  return asked;
}

export function ReferralFooterLink({ href, className }: { href: string; className: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    programIsOn().then((yes) => { if (alive) setOn(yes); });
    return () => { alive = false; };
  }, []);
  if (!on) return null;
  return <li><Link href={href} className={className}>Refer a family</Link></li>;
}
