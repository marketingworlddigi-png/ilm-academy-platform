import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inviteTokenIn, loginUrl, postLoginPath, signupUrl } from "@/lib/auth/return-path";
import { inviteSignupSchema } from "@/lib/auth/schemas";
import { getInvitePreview, inviteKind, inviteProblem, inviteRoleWords, type InviteState } from "@/modules/academy-platform/invite-preview";

const TOKEN = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";

describe("inviteTokenIn", () => {
  it("finds the token in an invitation path, with or without a language prefix", () => {
    expect(inviteTokenIn(`/invite/${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenIn(`/en-pk/invite/${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenIn(`/en/invite/${TOKEN}/`)).toBe(TOKEN);
    expect(inviteTokenIn(`/invite/${TOKEN}?x=1`)).toBe(TOKEN);
    expect(inviteTokenIn(`/invite/${TOKEN}#top`)).toBe(TOKEN);
  });

  it("finds nothing in any other path", () => {
    for (const v of [null, undefined, "", "/", "/account", "/my-classes", "/login", `/invite/${TOKEN.slice(1)}`, `/invite/${TOKEN}0`,
      `/invite/${TOKEN.toUpperCase()}`, `/invite/${"g".repeat(64)}`, `/other/invite/${TOKEN}`, `/invite/${TOKEN}/extra`, `//evil.example/invite/${TOKEN}`]) {
      expect(inviteTokenIn(v)).toBeNull();
    }
  });

  it("works on the address the sign-in and registration links carry", () => {
    const here = `/invite/${TOKEN}`;
    const next = decodeURIComponent(loginUrl("en-pk", here).split("next=")[1]);
    expect(inviteTokenIn(next)).toBe(TOKEN);
    expect(inviteTokenIn(decodeURIComponent(signupUrl("en-pk", here).split("next=")[1]))).toBe(TOKEN);
    expect(inviteTokenIn(postLoginPath("en-pk", here))).toBe(TOKEN);
  });
});

describe("inviteSignupSchema", () => {
  const good = { fullName: "Aisha Rahman", email: "aisha@example.com", password: "correct-horse-1", confirm: "correct-horse-1" };

  it("needs only a name, an email and a matching password", () => {
    expect(inviteSignupSchema.safeParse(good).success).toBe(true);
  });

  it("refuses the usual mistakes", () => {
    expect(inviteSignupSchema.safeParse({ ...good, fullName: "A" }).success).toBe(false);
    expect(inviteSignupSchema.safeParse({ ...good, email: "not-an-email" }).success).toBe(false);
    expect(inviteSignupSchema.safeParse({ ...good, password: "short", confirm: "short" }).success).toBe(false);
    expect(inviteSignupSchema.safeParse({ ...good, password: "x".repeat(73), confirm: "x".repeat(73) }).success).toBe(false);
    const mismatch = inviteSignupSchema.safeParse({ ...good, confirm: "correct-horse-2" });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) expect(mismatch.error.issues[0].path).toEqual(["confirm"]);
  });

  it("does not ask for the student questions", () => {
    const parsed = inviteSignupSchema.safeParse({ ...good, gender: "female", phone: "1" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(Object.keys(parsed.data).sort()).toEqual(["confirm", "email", "fullName", "password"]);
  });
});

describe("what an invitation is for", () => {
  it("tells teachers, helpers and administrators apart", () => {
    expect(inviteKind("instructor", false)).toBe("teacher");
    expect(inviteKind("instructor", true)).toBe("teacher");
    expect(inviteKind("academy_admin", false)).toBe("administrator");
    expect(inviteKind("academy_admin", true)).toBe("helper");
  });

  it("says it in words", () => {
    expect(inviteRoleWords("teacher")).toBe("a teacher");
    expect(inviteRoleWords("administrator")).toBe("an administrator");
    expect(inviteRoleWords("helper")).toBe("a helper");
    expect(inviteRoleWords("helper", "Accountant")).toBe("a helper (Accountant)");
    expect(inviteRoleWords("teacher", "Accountant")).toBe("a teacher");
    expect(inviteRoleWords(null)).toBe("a member of the team");
  });

  it("explains every link that cannot be used, in plain sentences", () => {
    const states: InviteState[] = ["used", "revoked", "expired", "closed", "unknown"];
    const seen = new Set<string>();
    for (const s of states) {
      const text = inviteProblem(s);
      seen.add(text);
      expect(text.length).toBeGreaterThan(40);
      expect(text).not.toMatch(/[!\u2013\u2014]/);
      expect(text).not.toMatch(/\b(embark|unlock|seamless|journey|empower|elevate)\b/i);
      expect(text.trim().endsWith(".")).toBe(true);
    }
    expect(seen.size).toBe(states.length);
    expect(inviteProblem("ok")).toBe(inviteProblem("unknown"));
  });
});

function client(result: { data?: unknown; error?: unknown } | "throw") {
  const calls: Array<[string, unknown]> = [];
  const c = {
    rpc: async (name: string, args: unknown) => {
      calls.push([name, args]);
      if (result === "throw") throw new Error("network");
      return { data: result.data ?? null, error: result.error ?? null };
    },
  } as unknown as SupabaseClient;
  return { c, calls };
}

describe("getInvitePreview", () => {
  it("asks the database about the link and reads the answer", async () => {
    const { c, calls } = client({ data: { state: "ok", academy: "Nur Academy", role: "instructor", scoped: false, title: null } });
    const p = await getInvitePreview(c, TOKEN);
    expect(calls).toEqual([["invite_preview", { p_token: TOKEN }]]);
    expect(p).toEqual({ state: "ok", academy: "Nur Academy", kind: "teacher", title: null });
  });

  it("reads a limited helper with a title", async () => {
    const { c } = client({ data: { state: "ok", academy: "Nur Academy", role: "academy_admin", scoped: true, title: "Accountant" } });
    expect(await getInvitePreview(c, TOKEN)).toEqual({ state: "ok", academy: "Nur Academy", kind: "helper", title: "Accountant" });
  });

  it("reads the states of a link that cannot be used", async () => {
    for (const state of ["used", "revoked", "expired", "closed", "unknown"] as const) {
      const { c } = client({ data: { state } });
      expect(await getInvitePreview(c, TOKEN)).toEqual({ state, academy: null, kind: null, title: null });
    }
  });

  it("treats a state it does not know as unknown", async () => {
    const { c } = client({ data: { state: "something-new" } });
    expect((await getInvitePreview(c, TOKEN))?.state).toBe("unknown");
  });

  it("gives null, so the pages use general wording, when it cannot be read", async () => {
    expect(await getInvitePreview(client({ error: { message: "function does not exist" } }).c, TOKEN)).toBeNull();
    expect(await getInvitePreview(client({ data: null }).c, TOKEN)).toBeNull();
    expect(await getInvitePreview(client({ data: "text" }).c, TOKEN)).toBeNull();
    expect(await getInvitePreview(client("throw").c, TOKEN)).toBeNull();
  });

  it("does not call the database without a token", async () => {
    const { c, calls } = client({ data: { state: "ok" } });
    expect(await getInvitePreview(c, null)).toBeNull();
    expect(calls).toEqual([]);
  });
});
