import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Some site constants are fixed when a module loads (see lib/schema.ts), so the mode is set before any import runs.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import { referralBoxHidden, referralIsOn, readReferralProgram } from "@/modules/academy-platform/site-referral";
import { REFER_HREF, referContent } from "@/content/academy/refer";
import { academyRoute } from "@/lib/site-routes";
import { buildAcademySitemap } from "@/lib/seo";

/**
 * The public "Refer a family" page. It is shown only when the academy owner has switched referrals on, and the website
 * learns that from one public database question. These tests keep the three possible answers (on, off, not known) honest.
 */
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "academy");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://academy.example");
});
afterEach(() => vi.unstubAllEnvs());

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("reading the database's answer", () => {
  it("is on only with a whole percentage the owner can actually set", () => {
    expect(readReferralProgram({ enabled: true, percent: 20 })).toEqual({ state: "on", percent: 20 });
    expect(readReferralProgram({ enabled: true, percent: 5 })).toEqual({ state: "on", percent: 5 });
    expect(readReferralProgram({ enabled: true, percent: 50 })).toEqual({ state: "on", percent: 50 });
    for (const percent of [4, 51, 0, -1, 12.5, "20", null, undefined]) {
      expect(readReferralProgram({ enabled: true, percent }), String(percent)).toEqual({ state: "unknown" });
    }
  });

  it("is off when the owner has not switched it on, whatever else comes with the answer", () => {
    expect(readReferralProgram({ enabled: false })).toEqual({ state: "off" });
    expect(readReferralProgram({ enabled: false, percent: 20 })).toEqual({ state: "off" });
  });

  it("is not known for anything that is not an answer", () => {
    for (const bad of [null, undefined, "on", 1, true, [], [{ enabled: true, percent: 20 }], {}, { enabled: "true", percent: 20 }, { enabled: 1, percent: 20 }]) {
      expect(readReferralProgram(bad), JSON.stringify(bad)).toEqual({ state: "unknown" });
    }
  });
});

describe("what each answer shows", () => {
  it("shows the page and the link only when it is known to be on", () => {
    expect(referralIsOn({ state: "on", percent: 20 })).toBe(true);
    expect(referralIsOn({ state: "off" })).toBe(false);
    expect(referralIsOn({ state: "unknown" })).toBe(false);
    expect(referralIsOn(null)).toBe(false);
    expect(referralIsOn(undefined)).toBe(false);
  });

  it("hides the code box on the trial form only when it is known to be off, so a database hiccup never takes it away", () => {
    expect(referralBoxHidden({ state: "off" })).toBe(true);
    expect(referralBoxHidden({ state: "on", percent: 20 })).toBe(false);
    expect(referralBoxHidden({ state: "unknown" })).toBe(false);
    expect(referralBoxHidden(null)).toBe(false);
    expect(referralBoxHidden(undefined)).toBe(false);
  });
});

describe("the public page", () => {
  it("uses the owner's percentage everywhere it speaks of the credit", () => {
    const c = referContent(30);
    expect(c.gets.big).toBe("30%");
    const all = JSON.stringify(c);
    expect(all).toContain("30%");
    expect(all).not.toContain("20%");
  });

  it("explains who can refer, who counts as new, and when the credit ends", () => {
    const rules = referContent(20).rules.join(" ").toLowerCase();
    expect(rules).toMatch(/studying with us/);
    expect(rules).toMatch(/must not have paid/);
    expect(rules).toMatch(/12 months/);
    expect(rules).toMatch(/first fee/);
  });

  it("has a question-and-answer list that is long enough to be useful", () => {
    const faq = referContent(20).faq;
    expect(faq.length).toBeGreaterThanOrEqual(5);
    for (const f of faq) {
      expect(f.q.trim().endsWith("?"), f.q).toBe(true);
      expect(f.a.length, f.q).toBeGreaterThan(40);
    }
  });

  it("is an ordinary public academy page that needs no routing rule of its own", () => {
    expect(REFER_HREF).toBe("/refer-a-family");
    expect(academyRoute(REFER_HREF).kind).toBe("rewrite");
  });

  it("answers 404 unless the academy site is on and the program is known to be on", () => {
    const route = read("src/app/[locale]/refer-a-family/page.tsx");
    expect(route).toMatch(/isAcademyMode\(\)/);
    expect(route).toMatch(/referralIsOn\(program\)/);
    expect(route).toMatch(/notFound\(\)/);
    expect(route.indexOf("notFound()")).toBeLessThan(route.indexOf("<ReferPage"));
  });
});

describe("where the page is mentioned", () => {
  it("is in the sitemap only while referrals are on", () => {
    expect(buildAcademySitemap().map((e) => e.path)).not.toContain(REFER_HREF);
    expect(buildAcademySitemap(undefined, { referral: false }).map((e) => e.path)).not.toContain(REFER_HREF);
    const paths = buildAcademySitemap(undefined, { referral: true }).map((e) => e.path);
    expect(paths).toContain(REFER_HREF);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("reaches the footer through a browser-side link, so the shared layout stays static", () => {
    const footer = read("src/components/academy-site/footer.tsx");
    expect(footer).toContain("ReferralFooterLink");
    const link = read("src/components/academy-site/referral-footer-link.tsx");
    expect(link.startsWith('"use client"')).toBe(true);
    expect(link).toMatch(/site_referral_program/);
    expect(link).toMatch(/referralIsOn/);
    expect(read("src/app/[locale]/layout.tsx")).not.toMatch(/connection\(\)|site-referral-live/);
  });

  it("takes the code box off the free trial and enrol pages only when referrals are known to be off", () => {
    const info = read("src/components/academy-site/pages/info.tsx");
    expect(info).toMatch(/referralBoxHidden\(program\)/);
    expect(info.match(/showReferral=\{showReferral\}/g)?.length).toBe(2);
    const forms = read("src/components/academy-site/forms.tsx");
    expect(forms).toMatch(/showReferral && \(/);
  });
});

describe("the share buttons on the student's Refer a family page", () => {
  const share = read("src/components/referral-share.tsx");

  it("offers WhatsApp, e-mail and copy, each a real control at least 44 px tall", () => {
    expect(share.startsWith('"use client"')).toBe(true);
    expect(share).toMatch(/https:\/\/wa\.me\/\?text=/);
    expect(share).toMatch(/mailto:\?subject=/);
    expect(share).toMatch(/navigator\.clipboard\.writeText\(link\)/);
    expect(share).toMatch(/min-h-11/);
    expect(share).toMatch(/aria-live="polite"/);
  });

  it("opens WhatsApp in a new tab without handing the page over to it", () => {
    expect(share).toMatch(/target="_blank" rel="noopener noreferrer"/);
  });

  it("is placed under the student's own link, with every word passed in so it follows the reader's language", () => {
    const page = read("src/app/[locale]/learn/referrals/page.tsx");
    expect(page).toMatch(/<ReferralShare/);
    expect(page.indexOf("<ReferralShare")).toBeGreaterThan(page.indexOf("{link}</p>"));
    for (const word of ["Share on WhatsApp", "Send by email", "Copy link", "Link copied"]) expect(page).toContain(`t("${word}")`);
  });
});
