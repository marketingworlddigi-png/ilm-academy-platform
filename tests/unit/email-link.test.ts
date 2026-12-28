import { describe, expect, it } from "vitest";
import { readEmailLink } from "@/lib/auth/email-link";

const q = (s: string) => new URLSearchParams(s);

describe("readEmailLink", () => {
  it("reads the one-time code form", () => {
    expect(readEmailLink(q("code=abc123&next=%2Fen-pk%2Faccount"))).toEqual({ kind: "code", code: "abc123" });
  });

  it("reads the token form for every kind of email Supabase sends", () => {
    for (const type of ["signup", "recovery", "magiclink", "invite", "email", "email_change"]) {
      expect(readEmailLink(q(`token_hash=h4sh&type=${type}`))).toEqual({ kind: "token", tokenHash: "h4sh", type });
    }
  });

  it("prefers the token form, which needs no cookie, when both are present", () => {
    expect(readEmailLink(q("code=abc&token_hash=h4sh&type=recovery"))).toEqual({ kind: "token", tokenHash: "h4sh", type: "recovery" });
  });

  it("ignores a token with an unknown or missing type and falls back to the code", () => {
    expect(readEmailLink(q("token_hash=h4sh&type=admin&code=abc"))).toEqual({ kind: "code", code: "abc" });
    expect(readEmailLink(q("token_hash=h4sh"))).toEqual({ kind: "none" });
  });

  it("returns none when there is nothing to use", () => {
    expect(readEmailLink(q(""))).toEqual({ kind: "none" });
    expect(readEmailLink(q("next=%2Fen-pk%2Faccount"))).toEqual({ kind: "none" });
    expect(readEmailLink(q("code="))).toEqual({ kind: "none" });
  });
});
