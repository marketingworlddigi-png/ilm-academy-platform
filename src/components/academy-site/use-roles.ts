"use client";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { loadRoles, type Roles } from "@/lib/auth/areas";

// Who is signed in and what they are (student, teacher, runs an academy, owner), for the top bar and the account menu.
// Both ask at the same moment, so one lookup is shared. The last answer is kept for the tab (keyed by the person), so the next page
// shows the right buttons at once and the fresh answer replaces it a moment later. It only chooses which links to show;
// every page behind them still checks the session and the database on the server.

export type RolesState = {
  /** undefined: not checked yet. false: signed out. true: signed in. */
  signedIn: boolean | undefined;
  uid: string | null;
  /** The person's roles once known; null while they are being read. */
  roles: Roles | null;
};

const KEY = "areas.v1";
const FRESH_MS = 60_000;
const inflight = new Map<string, Promise<Roles>>();
let last: { uid: string; at: number } | null = null;

function readCache(uid: string): Roles | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { uid?: string; roles?: Roles };
    return v.uid === uid && v.roles?.known ? v.roles : null;
  } catch { return null; }
}
function writeCache(uid: string, roles: Roles) {
  try { if (roles.known) sessionStorage.setItem(KEY, JSON.stringify({ uid, roles })); } catch { /* storage can be off: the bar still works */ }
}
function clearCache() {
  last = null;
  try { sessionStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}

function rolesFor(uid: string): Promise<Roles> {
  let p = inflight.get(uid);
  if (!p) {
    p = loadRoles(createClient(), uid).then((r) => { last = { uid, at: Date.now() }; writeCache(uid, r); return r; });
    inflight.set(uid, p);
    void p.finally(() => inflight.delete(uid));
  }
  return p;
}

export function useRoles(): RolesState {
  const [state, setState] = useState<RolesState>({ signedIn: undefined, uid: null, roles: null });

  useEffect(() => {
    const supabase = createClient();
    let alive = true;

    const apply = (session: Session | null) => {
      if (!session) {
        clearCache();
        if (alive) setState({ signedIn: false, uid: null, roles: null });
        return;
      }
      const uid = session.user.id;
      // Keep what is already shown for the same person; show the saved answer for a new one.
      if (alive) setState((s) => ({ signedIn: true, uid, roles: s.uid === uid && s.roles ? s.roles : readCache(uid) }));
      // A sign-in event can repeat when the tab regains focus: do not ask again within a minute.
      if (last && last.uid === uid && Date.now() - last.at < FRESH_MS && readCache(uid)) return;
      void rolesFor(uid).then((roles) => { if (alive) setState({ signedIn: true, uid, roles }); });
    };

    supabase.auth.getSession().then(({ data }) => apply(data.session), () => { if (alive) setState({ signedIn: false, uid: null, roles: null }); });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // The first answer comes from getSession, and a refreshed token changes nothing about who this is.
      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
      // Never call the database from inside this callback: the client holds its lock while it runs.
      setTimeout(() => apply(session), 0);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  return state;
}
