import { describe, expect, it } from "vitest";
import { signupSchema } from "@/lib/auth/schemas";

const ok = { fullName: "Ahmad Raza", email: "ahmad@example.com", gender: "male", phone: "+92 300 1234567", country: "PK", level: "new", password: "correct-horse-1", confirm: "correct-horse-1" };

describe("signupSchema", () => {
  it("accepts a complete registration", () => {
    expect(signupSchema.safeParse(ok).success).toBe(true);
  });
  it("requires the WhatsApp number: empty, blank and missing are all refused", () => {
    for (const phone of ["", "   ", undefined, null]) {
      const r = signupSchema.safeParse({ ...ok, phone });
      expect(r.success, String(phone)).toBe(false);
      expect(r.error?.issues[0].path).toEqual(["phone"]);
      expect(r.error?.issues[0].message).toBe("Enter your WhatsApp number");
    }
  });
  it("trims the number it keeps", () => {
    expect(signupSchema.safeParse({ ...ok, phone: "  0300 1234567 " }).data?.phone).toBe("0300 1234567");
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
  it("requires a gender and accepts only male or female", () => {
    for (const gender of ["male", "female"]) expect(signupSchema.safeParse({ ...ok, gender }).success, gender).toBe(true);
    for (const gender of [undefined, null, "", "other", "Male"]) {
      const r = signupSchema.safeParse({ ...ok, gender });
      expect(r.success, String(gender)).toBe(false);
      expect(r.error?.issues[0].path).toEqual(["gender"]);
    }
    expect(signupSchema.safeParse({ ...ok, gender: undefined }).error?.issues[0].message).toBe("Choose your gender");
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
