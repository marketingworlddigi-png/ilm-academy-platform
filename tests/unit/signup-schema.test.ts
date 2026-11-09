import { describe, expect, it } from "vitest";
import { signupSchema } from "@/lib/auth/schemas";

const ok = { fullName: "Ahmad Raza", email: "ahmad@example.com", phone: "+92 300 1234567", country: "PK", level: "new", password: "correct-horse-1", confirm: "correct-horse-1" };

describe("signupSchema", () => {
  it("accepts a complete registration", () => {
    expect(signupSchema.safeParse(ok).success).toBe(true);
  });
  it("treats the phone number as optional, and an empty string as absent", () => {
    const r = signupSchema.safeParse({ ...ok, phone: "" });
    expect(r.success).toBe(true);
    expect(r.data?.phone).toBeUndefined();
    expect(signupSchema.safeParse({ ...ok, phone: undefined }).success).toBe(true);
  });
  it("rejects malformed phone numbers", () => {
    for (const phone of ["12", "abc", "+92 300 12345678901234", "0300-12x4567"]) {
      expect(signupSchema.safeParse({ ...ok, phone }).success, phone).toBe(false);
    }
  });
  it("rejects mismatched passwords with a message on the confirm field", () => {
    const r = signupSchema.safeParse({ ...ok, confirm: "different-horse-2" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["confirm"]);
  });
  it("rejects an unknown country or study stage", () => {
    expect(signupSchema.safeParse({ ...ok, country: "XX" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, level: "V" }).success).toBe(false);
    for (const level of ["new", "I", "II", "III", "IV", "unsure"]) expect(signupSchema.safeParse({ ...ok, level }).success).toBe(true);
  });
  it("still enforces the password length and name", () => {
    expect(signupSchema.safeParse({ ...ok, password: "short", confirm: "short" }).success).toBe(false);
    expect(signupSchema.safeParse({ ...ok, fullName: "A" }).success).toBe(false);
  });
});
