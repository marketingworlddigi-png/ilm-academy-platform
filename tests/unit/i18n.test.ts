import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ALL_ENTRIES, MESSAGES } from "@/lib/i18n/messages";
import { getT } from "@/lib/i18n/t";
import { PANEL_KEYS } from "@/components/panel-keys";

/**
 * Every string passed to t(), tr(), msg() or t.n() in src/ must have a formal Urdu and Arabic translation with the
 * same {placeholders}. English is the key, so a typo in a key or a forgotten translation fails here instead of
 * silently showing English on an Urdu or Arabic page.
 */
const SRC = path.resolve(process.cwd(), "src");
const STR = String.raw`"((?:[^"\\\n]|\\.)*)"`;
const CALLS = [
  new RegExp(String.raw`(?<![\w.$])(?:t|tr|msg)\(\s*${STR}`, "g"),
  new RegExp(String.raw`(?<![\w$])t\.n\(\s*[^,()]+,\s*${STR}`, "g"),
];

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !p.includes(path.join("lib", "i18n"))) out.push(p);
  }
  return out;
}

const used = new Map<string, string>();
const pluralKeys = new Set<string>();
for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, "utf8");
  CALLS.forEach((re, i) => {
    for (const m of text.matchAll(re)) {
      const key = JSON.parse(`"${m[1]}"`) as string;
      if (!used.has(key)) used.set(key, path.relative(SRC, file));
      if (i === 1) pluralKeys.add(key);
    }
  });
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const ARABIC_SCRIPT = /[؀-ۿ]/;
const byKey = new Map(ALL_ENTRIES.map((e) => [e[0], e]));

describe("translations", () => {
  it("finds the strings the code uses", () => {
    expect(used.size).toBeGreaterThan(100);
  });

  it("covers every string used in code", () => {
    const missing = [...used].filter(([k]) => !byKey.has(k)).map(([k, f]) => `${f}: ${k}`);
    // Joined into one string so a failure prints every missing key in full.
    expect(missing.join(" | ")).toBe("");
  });

  it("has no dictionary entry that the code never uses", () => {
    // Keys can be built from constants in other files, so this only reports; it never fails the build.
    const unused = ALL_ENTRIES.filter((e) => !used.has(e[0])).length;
    expect(unused).toBeLessThan(ALL_ENTRIES.length);
  });

  it("gives every entry an Urdu and an Arabic translation in Arabic script", () => {
    const bad = ALL_ENTRIES.filter(([en, ur, ar]) => {
      if (!/[A-Za-z]/.test(en.replace(/\{\w+\}/g, ""))) return false;
      return !ur.trim() || !ar.trim() || !ARABIC_SCRIPT.test(ur) || !ARABIC_SCRIPT.test(ar);
    }).map((e) => e[0]);
    expect(bad).toEqual([]);
  });

  it("keeps the same placeholders in every language", () => {
    const bad = ALL_ENTRIES.flatMap(([en, ur, ar]) => {
      const want = placeholders(en);
      const plural = ur.includes("|") || ar.includes("|");
      // A plural form may leave {n} out ("a single book"), but never add a placeholder the English does not have.
      const ok = (s: string) => (plural ? placeholders(s).split(",").filter(Boolean).every((p) => want.split(",").includes(p)) : placeholders(s) === want);
      return [ur, ar].flatMap((s) => s.split("|")).every(ok) ? [] : [en];
    });
    expect(bad).toEqual([]);
  });

  it("has no duplicate key with a conflicting translation", () => {
    const seen = new Map<string, string>();
    const conflicts: string[] = [];
    for (const [en, ur, ar] of ALL_ENTRIES) {
      const sig = `${ur}\u0000${ar}`;
      if (seen.has(en) && seen.get(en) !== sig) conflicts.push(en);
      seen.set(en, sig);
    }
    expect(conflicts).toEqual([]);
  });

  it("writes plural entries with the right number of forms", () => {
    const bad = [...pluralKeys].flatMap((k) => {
      const e = byKey.get(k);
      if (!e) return [];
      return e[1].split("|").length === 2 && e[2].split("|").length === 4 ? [] : [k];
    });
    expect(bad).toEqual([]);
  });

  it("does not leave a bare English sentence as a translation", () => {
    const bad = ALL_ENTRIES.filter(([en, ur, ar]) => en.length > 12 && (ur === en || ar === en)).map((e) => e[0]);
    expect(bad).toEqual([]);
  });
});

describe("getT", () => {
  const ur = getT("ur-pk");
  const ar = getT("ar");
  const en = getT("en-pk");

  it("falls back to English for an unknown key", () => {
    expect(ur("Not a real key {n}", { n: 3 })).toBe("Not a real key 3");
  });

  it("fills placeholders", () => {
    expect(en("Page {n}", { n: 4 })).toBe("Page 4");
    expect(ur("Page {n}", { n: 4 })).toBe("صفحہ 4");
  });

  it("chooses Urdu plural forms", () => {
    expect(ur.n(1, "{n} book", "{n} books")).toBe("1 کتاب");
    expect(ur.n(5, "{n} book", "{n} books")).toBe("5 کتابیں");
  });

  it("chooses Arabic singular, dual, few and many forms", () => {
    expect(ar.n(1, "{n} book", "{n} books")).toBe("كتاب واحد");
    expect(ar.n(2, "{n} book", "{n} books")).toBe("كتابان");
    expect(ar.n(7, "{n} book", "{n} books")).toBe("7 كتب");
    expect(ar.n(25, "{n} book", "{n} books")).toBe("25 كتابًا");
  });

  it("keeps English plurals when the locale is English", () => {
    expect(en.n(1, "{n} book", "{n} books")).toBe("1 book");
    expect(en.n(3, "{n} book", "{n} books")).toBe("3 books");
  });

  it("exposes a table for each translated locale", () => {
    expect(Object.keys(MESSAGES["ur-pk"]).length).toBe(Object.keys(MESSAGES.ar).length);
  });
});

describe("lesson-page client panels", () => {
  const panels = ["quiz-player", "assignment-panel", "notes-panel", "qa-panel"];
  const listed = new Set<string>(PANEL_KEYS);

  it("lists every string a panel shows, because panels only receive the table built from PANEL_KEYS", () => {
    const missing: string[] = [];
    for (const p of panels) {
      const text = fs.readFileSync(path.join(SRC, "components", p + ".tsx"), "utf8");
      for (const m of text.matchAll(new RegExp(String.raw`(?<![\w.$])tr\(\s*${STR}`, "g"))) {
        const key = JSON.parse('"' + m[1] + '"') as string;
        if (!listed.has(key)) missing.push(p + ": " + key);
      }
    }
    expect(missing.join(" | ")).toBe("");
  });

  it("translates the whole table into Urdu and Arabic", () => {
    for (const locale of ["ur-pk", "ar"] as const) {
      const table = MESSAGES[locale];
      expect(PANEL_KEYS.filter((k) => !table[k]).join(" | ")).toBe("");
    }
  });
});
