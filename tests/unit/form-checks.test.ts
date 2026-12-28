import { describe, expect, it } from "vitest";
import { checkAges, checkEmail, checkLearnerName, checkName, cleanAge, cleanEmail, cleanLearnerName, cleanName } from "@/lib/form-checks";

describe("the name field", () => {
  it("takes letters of any language, with the marks, dots, hyphens and apostrophes of real names", () => {
    for (const n of ["Aisha Al-Farsi", "Jean-Luc", "O'Brien", "O’Neil", "José Núñez", "عائشة خان", "Dr. Smith", "Li Wei"]) {
      expect(cleanName(n), n).toBe(n);
      expect(checkName(n).ok, n).toBe(true);
    }
  });
  it("removes digits and symbols as they are typed", () => {
    expect(cleanName("Aisha 123 Khan!")).toBe("Aisha Khan");
    expect(cleanName("Ali123 !@# Khan")).toBe("Ali Khan");
    expect(cleanName("Ali  Khan")).toBe("Ali Khan");
    expect(cleanName("<b>Ali</b>")).toBe("bAlib");
    expect(cleanName("ali@example.com")).toBe("aliexample.com");
  });
  it("needs at least two letters and tidies the spaces", () => {
    expect(checkName("A").ok).toBe(false);
    expect(checkName("J.").ok).toBe(false);
    expect(checkName("12").ok).toBe(false);
    expect(checkName("").ok).toBe(false);
    expect(checkName("  Aisha    Khan ")).toEqual({ ok: true, value: "Aisha Khan" });
  });
  it("refuses a name made of anything else", () => {
    expect(checkName("Ali 2").ok).toBe(false);
    expect(checkName("Ali@home").ok).toBe(false);
  });
});

describe("the email field", () => {
  it("accepts ordinary addresses", () => {
    for (const e of ["name@example.com", "a.b+c@mail.example.co.uk", "o'brien@example.org", "x_y-z@sub-domain.example.io"]) {
      expect(checkEmail(e).ok, e).toBe(true);
    }
  });
  it("catches the typos that never reach anyone", () => {
    for (const e of ["name@gmail", "name@gmail.c", "name@.com", "@example.com", "a@@b.com", "a@b..com", "name @example.com", "name@exam ple.com", "plainaddress", ""]) {
      expect(checkEmail(e).ok, e).toBe(false);
    }
  });
  it("removes spaces as the address is typed or pasted", () => {
    expect(cleanEmail(" name @ example.com ")).toBe("name@example.com");
  });
  it("does not accept an address longer than the database allows", () => {
    expect(checkEmail(`${"a".repeat(250)}@example.com`).ok).toBe(false);
  });
});

describe("the age field", () => {
  it("lets only digits be typed for one learner, two at most", () => {
    expect(cleanAge("12abc", false)).toBe("12");
    expect(cleanAge("123", false)).toBe("12");
    expect(cleanAge("9, 12", false)).toBe("91");
  });
  it("lets digits, commas and single spaces be typed for several children", () => {
    expect(cleanAge("7, 9 and 12", true)).toBe("7, 9 12");
    expect(cleanAge("7,,9", true)).toBe("7,,9");
  });
  it("treats an empty age as nothing", () => {
    expect(checkAges("", false)).toEqual({ ok: true, value: null });
    expect(checkAges("  ", true)).toEqual({ ok: true, value: null });
    expect(checkAges(null, false)).toEqual({ ok: true, value: null });
  });
  it("accepts one age from 3 to 99", () => {
    expect(checkAges("9", false)).toEqual({ ok: true, value: "9" });
    expect(checkAges("3", false)).toEqual({ ok: true, value: "3" });
    expect(checkAges("99", false)).toEqual({ ok: true, value: "99" });
    for (const bad of ["2", "0", "100", "007", "150"]) expect(checkAges(bad, false).ok, bad).toBe(false);
  });
  it("refuses letters and several ages for one learner", () => {
    expect(checkAges("nine", false)).toEqual({ ok: false, message: "Use numbers only for the age." });
    expect(checkAges("9 and 12", true).ok).toBe(false);
    expect(checkAges("9, 12", false)).toEqual({ ok: false, message: "Enter one age, or choose More than one child above." });
  });
  it("says several ages the way a person would", () => {
    expect(checkAges("9, 12", true)).toEqual({ ok: true, value: "9 and 12" });
    expect(checkAges("7 9 12", true)).toEqual({ ok: true, value: "7, 9 and 12" });
    expect(checkAges("9", true)).toEqual({ ok: true, value: "9" });
    expect(checkAges("07", true).ok).toBe(true);
  });
  it("allows up to eight ages, each from 3 to 99", () => {
    expect(checkAges("4 5 6 7 8 9 10 11", true).ok).toBe(true);
    expect(checkAges("4 5 6 7 8 9 10 11 12", true)).toEqual({ ok: false, message: "Enter up to 8 ages." });
    expect(checkAges("4, 120", true).ok).toBe(false);
  });
});

describe("the learner's name when the lesson is for someone else", () => {
  it("checks one name the way the name field does", () => {
    expect(checkLearnerName("Aisha Khan", false)).toEqual({ ok: true, value: "Aisha Khan" });
    expect(checkLearnerName("  Aisha   Khan ", false)).toEqual({ ok: true, value: "Aisha Khan" });
    expect(checkLearnerName("A", false).ok).toBe(false);
    expect(checkLearnerName("", false).ok).toBe(false);
  });
  it("asks for one name only when one learner is chosen", () => {
    const r = checkLearnerName("Aisha, Omar", false);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe("Enter one name, or choose More than one child above.");
  });
  it("takes several names separated by commas when more than one child is chosen", () => {
    expect(checkLearnerName("Aisha, Omar", true)).toEqual({ ok: true, value: "Aisha, Omar" });
    expect(checkLearnerName("Aisha,Omar,  Zayd", true)).toEqual({ ok: true, value: "Aisha, Omar, Zayd" });
    expect(checkLearnerName("Aisha", true)).toEqual({ ok: true, value: "Aisha" });
  });
  it("allows up to eight names and no empty or one-letter ones", () => {
    expect(checkLearnerName("Aa, Bb, Cc, Dd, Ee, Ff, Gg, Hh", true).ok).toBe(true);
    expect(checkLearnerName("Aa, Bb, Cc, Dd, Ee, Ff, Gg, Hh, Ii", true).ok).toBe(false);
    expect(checkLearnerName("Aisha, , Omar", true)).toEqual({ ok: true, value: "Aisha, Omar" });
    expect(checkLearnerName("Aisha, O", true).ok).toBe(false);
    expect(checkLearnerName(" , ", true).ok).toBe(false);
    expect(checkLearnerName("", true).ok).toBe(false);
  });
  it("refuses a list that is too long", () => {
    const long = Array.from({ length: 8 }, () => "Abcdefghijklmnopqrst").join(", ");
    expect(long.length).toBeGreaterThan(120);
    expect(checkLearnerName(long, true).ok).toBe(false);
  });
  it("removes digits and symbols as they are typed, and keeps commas only for several names", () => {
    expect(cleanLearnerName("Ai1sha, Omar!", true)).toBe("Aisha, Omar");
    expect(cleanLearnerName("Aisha,, Omar", true)).toBe("Aisha, Omar");
    expect(cleanLearnerName("Aisha, Omar", false)).toBe("Aisha Omar");
    expect(cleanLearnerName("Ali123 Khan", false)).toBe("Ali Khan");
  });
});
