import { describe, expect, it } from "vitest";
import { addPartnerAcademySchema } from "@/modules/academy-platform/schemas";

// The "Add academy" form on the platform admin. The database function (migration 49) checks everything again; these keep bad input
// from ever reaching it and keep the messages in plain words.

describe("addPartnerAcademySchema", () => {
  it("trims the name and lowercases the web address and email", () => {
    const r = addPartnerAcademySchema.parse({ name: "  Noor Academy ", slug: " Noor-Academy ", owner_email: "  Owner@Example.COM " });
    expect(r).toEqual({ name: "Noor Academy", slug: "noor-academy", owner_email: "owner@example.com" });
  });

  it("rejects bad web addresses", () => {
    for (const slug of ["ab", "-abc", "abc-", "a b c", "abc_def", "x".repeat(41), "نور"]) {
      expect(addPartnerAcademySchema.safeParse({ name: "Good", slug, owner_email: "a@b.co" }).success, slug).toBe(false);
    }
  });

  it("rejects reserved web addresses with a plain message", () => {
    const r = addPartnerAcademySchema.safeParse({ name: "Good", slug: "admin", owner_email: "a@b.co" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe("That web address is reserved");
  });

  it("needs a name of at least two characters", () => {
    expect(addPartnerAcademySchema.safeParse({ name: "A", slug: "good-one", owner_email: "a@b.co" }).success).toBe(false);
    expect(addPartnerAcademySchema.safeParse({ name: "", slug: "good-one", owner_email: "a@b.co" }).success).toBe(false);
  });

  it("needs a real-looking owner email", () => {
    for (const owner_email of ["", "owner", "owner@", "@example.com", "two words@example.com"]) {
      const r = addPartnerAcademySchema.safeParse({ name: "Good", slug: "good-one", owner_email });
      expect(r.success, owner_email).toBe(false);
    }
  });
});
