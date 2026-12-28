import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PHONE_COUNTRIES, PINNED_ISO, checkNational, checkPhone, composePhone, countryByIso, countryMatches, countryRank, digitRange, nationalDigits, plain, splitInternational,
} from "@/lib/phone-countries";

const uk = countryByIso("GB")!;
const us = countryByIso("US")!;
const it_ = countryByIso("IT")!;

describe("the country list behind the phone picker", () => {
  it("has each country once, with sane lengths and a dialling code of digits", () => {
    const isos = PHONE_COUNTRIES.map((c) => c.iso);
    expect(new Set(isos).size).toBe(isos.length);
    for (const c of PHONE_COUNTRIES) {
      expect(c.dial).toMatch(/^[1-9][0-9]{0,2}$/);
      expect(c.min).toBeGreaterThanOrEqual(6);
      expect(c.max).toBeGreaterThanOrEqual(c.min);
      expect(c.dial.length + c.max).toBeLessThanOrEqual(15);
    }
  });

  it("puts the United States, Canada, the United Kingdom and Australia first, then the rest from A to Z", () => {
    expect(PHONE_COUNTRIES.slice(0, 4).map((c) => c.iso)).toEqual([...PINNED_ISO]);
    const rest = PHONE_COUNTRIES.slice(4).map((c) => c.name);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
  });

  it("covers every part of the world, not just the first few dozen countries", () => {
    expect(PHONE_COUNTRIES.length).toBeGreaterThanOrEqual(190);
    for (const iso of ["BR", "CN", "DE", "RU", "KE", "NZ", "JM", "AR", "JP", "ZA", "FJ", "UA"]) expect(countryByIso(iso), iso).toBeDefined();
  });

  it("never has a code that is the start of a different code (the shared +1 and +7 are the only repeats), so a pasted number splits one way only", () => {
    const codes = [...new Set(PHONE_COUNTRIES.map((c) => c.dial))];
    const clashes = codes.flatMap((a) => codes.filter((b) => a !== b && b.startsWith(a)).map((b) => `${a} / ${b}`));
    expect(clashes).toEqual([]);
    const shared = codes.filter((d) => PHONE_COUNTRIES.filter((c) => c.dial === d).length > 1).sort();
    expect(shared).toEqual(["1", "7"]);
  });

  it("has a flag file for every country", () => {
    const missing = PHONE_COUNTRIES.filter((c) => !fs.existsSync(path.join(process.cwd(), "public/flags", `${c.iso.toLowerCase()}.svg`))).map((c) => c.iso);
    expect(missing).toEqual([]);
  });

  it("can tell every country from its code, so a pasted +code number always lands on the right one", () => {
    for (const c of PHONE_COUNTRIES) {
      const digits = (c.keepZero ? "3" : "5").repeat(c.min);
      const sent = composePhone(c, digits);
      const back = splitInternational(sent);
      expect(back?.country.dial, c.iso).toBe(c.dial);
      expect(back?.national, c.iso).toBe(digits);
      expect(checkPhone(sent), c.iso).toEqual({ ok: true, value: sent });
    }
  });
});

describe("searching the picker", () => {
  const find = (typed: string) => PHONE_COUNTRIES.filter((c) => countryMatches(c, plain(typed.trim()).replace(/^\+/, ""))).map((c) => c.iso);
  it("lists the exact code or other name first, then names that start with it", () => {
    const ranked = (typed: string) => {
      const q = plain(typed.trim()).replace(/^\+/, "");
      return PHONE_COUNTRIES.filter((c) => countryMatches(c, q)).sort((x, y) => countryRank(x, q) - countryRank(y, q)).map((c) => c.iso);
    };
    expect(ranked("uk")[0]).toBe("GB");
    expect(ranked("uk")).toContain("UA");
    expect(ranked("uae")[0]).toBe("AE");
    expect(ranked("pk")[0]).toBe("PK");
    expect(ranked("ger")[0]).toBe("DE");
  });
  it("finds a country by name, without accents, by an old or short name, by its code or by its two letters", () => {
    expect(plain("Côte d'Ivoire")).toBe("cote d'ivoire");
    expect(find("cote")).toContain("CI");
    expect(find("ivory")).toContain("CI");
    expect(find("sao tome")).toEqual(["ST"]);
    expect(find("uae")).toEqual(["AE"]);
    expect(find("uk")).toContain("GB");
    expect(find("holland")).toEqual(["NL"]);
    expect(find("+971")).toContain("AE");
    expect(find("971")).toContain("AE");
    expect(find("pk")).toContain("PK");
  });
  it("finds both Congos for \"congo\" and nothing for a made-up word", () => {
    expect(find("congo").sort()).toEqual(["CD", "CG"]);
    expect(find("zzzz")).toEqual([]);
  });
  it("shows every country for an empty box", () => {
    expect(find("")).toHaveLength(PHONE_COUNTRIES.length);
  });
});

describe("the digits of a number", () => {
  it("drops the 0 people type before a local number", () => {
    expect(nationalDigits(uk, "07700 900123")).toBe("7700900123");
    expect(nationalDigits(uk, "(0) 7700-900-123")).toBe("7700900123");
  });
  it("keeps the 0 where it belongs to the number (Italy)", () => {
    expect(nationalDigits(it_, "06 1234 5678")).toBe("0612345678");
  });
  it("drops a dialled 1 in front of a United States or Canada number", () => {
    expect(nationalDigits(us, "1 (555) 123-4567")).toBe("5551234567");
    expect(nationalDigits(us, "555 123 4567")).toBe("5551234567");
  });
});

describe("the length check", () => {
  it("accepts a number of the right length and an empty box", () => {
    expect(checkNational(uk, "7700 900123")).toBeNull();
    expect(checkNational(uk, "")).toBeNull();
    expect(checkNational(us, "555 123 4567")).toBeNull();
  });
  it("names the country and the length when it is wrong, and mentions the first 0 only where that applies", () => {
    expect(checkNational(uk, "77009")).toBe("Enter 9 to 10 digits for United Kingdom. Leave out the first 0 if there is one.");
    expect(checkNational(us, "555")).toBe("Enter 10 digits for United States.");
    expect(digitRange(countryByIso("AU")!)).toBe("9 digits");
  });
  it("refuses a number that is too long", () => {
    expect(checkNational(us, "555123456789")).not.toBeNull();
  });
});

describe("splitting a number that starts with its country code", () => {
  it("finds the country by the longest matching code", () => {
    expect(splitInternational("+44 7700 900123")).toMatchObject({ country: { iso: "GB" }, national: "7700900123" });
    expect(splitInternational("0044 7700 900123")).toMatchObject({ country: { iso: "GB" }, national: "7700900123" });
    expect(splitInternational("+971 50 123 4567")).toMatchObject({ country: { iso: "AE" }, national: "501234567" });
  });
  it("lets the picker's own country win when two share a code", () => {
    expect(splitInternational("+1 555 123 4567", { prefer: "CA" })?.country.iso).toBe("CA");
    expect(splitInternational("+1 555 123 4567")?.country.iso).toBe("US");
  });
  it("says nothing for a number without a code, and accepts a half-typed one only when asked", () => {
    expect(splitInternational("07700 900123")).toBeNull();
    expect(splitInternational("+44 77")).toBeNull();
    expect(splitInternational("+44 77", { loose: true })).toMatchObject({ country: { iso: "GB" }, national: "77" });
  });
});

describe("the server's check on the phone value", () => {
  it("passes an empty value as nothing", () => {
    expect(checkPhone("")).toEqual({ ok: true, value: null });
    expect(checkPhone("   ")).toEqual({ ok: true, value: null });
    expect(checkPhone(undefined)).toEqual({ ok: true, value: null });
  });
  it("saves one tidy form: plus, code, space, digits", () => {
    expect(checkPhone("+44 7700 900123")).toEqual({ ok: true, value: "+44 7700900123" });
    expect(checkPhone("+44 (0) 7700-900-123")).toEqual({ ok: true, value: "+44 7700900123" });
    expect(checkPhone("0044 7700900123")).toEqual({ ok: true, value: "+44 7700900123" });
    expect(checkPhone("+1 555 123 4567")).toEqual({ ok: true, value: "+1 5551234567" });
  });
  it("refuses a number with no country code, a wrong length, an unknown code or letters", () => {
    for (const bad of ["07700900123", "7700900123", "+44 123", "+44 77009001234567", "+999 12345678", "+44 77OO900123", "call me", "+", "+1"]) {
      expect(checkPhone(bad).ok, bad).toBe(false);
    }
  });
  it("fits inside the database's own phone limit (7 to 20 characters of digits, spaces and a plus)", () => {
    for (const c of PHONE_COUNTRIES) {
      const sent = composePhone(c, "5".repeat(c.max));
      expect(sent, c.iso).toMatch(/^\+?[0-9 ()-]{7,20}$/);
    }
  });
});
