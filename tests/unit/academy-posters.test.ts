import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Some site constants are fixed when a module loads (see lib/schema.ts), so the mode is set before any import runs.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });
import { COURSES } from "@/content/academy/courses";
import { GROUP_TONE, POSTERS, SHELF_TABS, cardLine, pagePhoto, tabsFor } from "@/content/academy/posters";
import { HERO_PHOTOS, PHOTOS, licenceDeed } from "@/content/banners";
import { buildAcademyLlmsTxt } from "@/lib/llms-academy";
import { buildAcademySitemap } from "@/lib/seo";
import { PHOTO_CREDITS_SHOWN, academyRoute } from "@/lib/site-routes";

/** The poster gallery on the home page and the photographs behind the page headers: every course needs a picture, and every picture needs a credit. */
const BANNERS = path.join(process.cwd(), "public/images/banners");

describe("course posters", () => {
  it("gives every course a poster, and no poster to a course that does not exist", () => {
    const slugs = COURSES.map((c) => c.slug).sort();
    expect(Object.keys(POSTERS).sort()).toEqual(slugs);
  });

  it("uses only photographs from the credited set, with both sizes on disk", () => {
    for (const [slug, p] of Object.entries(POSTERS)) {
      expect(PHOTOS[p.photo], `${slug} -> ${p.photo}`).toBeDefined();
      const ph = PHOTOS[p.photo];
      for (const size of ["960", "1920"]) expect(fs.existsSync(path.join(BANNERS, `${ph.slug}-${size}.webp`)), `${ph.slug}-${size}.webp`).toBe(true);
      expect(p.pos, slug).toMatch(/^\d{1,3}% \d{1,3}%$/);
    }
  });

  it("colours every group of courses", () => {
    for (const c of COURSES) expect(GROUP_TONE[c.group], c.slug).toBeDefined();
  });

  it("shows each course one written sentence under its title, short enough to sit in three lines", () => {
    for (const c of COURSES) {
      const line = cardLine(c);
      expect(POSTERS[c.slug].line, c.slug).toBe(line);
      expect(line.length, `${c.slug}: ${line}`).toBeGreaterThanOrEqual(50);
      expect(line.length, `${c.slug}: ${line}`).toBeLessThanOrEqual(115);
      expect(line, c.slug).toMatch(/[.]$/);
    }
  });

  it("files each course under its group and its audiences, and leaves no filter empty", () => {
    for (const c of COURSES) {
      const tabs = tabsFor(c);
      expect(tabs, c.slug).toContain(c.group);
      for (const t of tabs) expect(SHELF_TABS.some((x) => x.id === t), `${c.slug} -> ${t}`).toBe(true);
    }
    for (const t of SHELF_TABS.filter((x) => x.id !== "all")) {
      expect(COURSES.some((c) => tabsFor(c).includes(t.id)), `no course under "${t.label}"`).toBe(true);
    }
  });
});

describe("photographs", () => {
  it("credits every photograph with a licence, and a name where the licence asks for one", () => {
    for (const [key, p] of Object.entries(PHOTOS)) {
      expect(p.licence, key).not.toBe("");
      // Artwork drawn for the site has no Commons page; everything else must point to one.
      if ("own" in p) { expect(p.source, key).toBe(""); continue; }
      expect(p.source, key).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      if (/^CC BY/.test(p.licence)) {
        expect(p.author, `${key} needs the photographer named`).not.toBe("");
        expect(licenceDeed(p.licence), `${key} needs a link to the licence`).toBeTruthy();
      }
    }
  });

  it("only puts photographs from the set in the hero", () => {
    for (const k of HERO_PHOTOS) expect(PHOTOS[k], k).toBeDefined();
  });

  it("gives a page header the same picture on every visit, and a course its own poster photograph", () => {
    expect(pagePhoto("/fees")).toEqual(pagePhoto("/fees"));
    for (const p of ["/", "/fees", "/teachers", "/about", "/for/kids", "/online-quran-classes/usa", "/guides/some-guide"]) {
      expect(PHOTOS[pagePhoto(p).key], p).toBeDefined();
    }
    for (const c of COURSES) expect(pagePhoto(`/courses/${c.slug}`)).toEqual({ key: POSTERS[c.slug].photo, pos: POSTERS[c.slug].pos });
    // Neighbouring pages should not all wear one picture.
    const picks = new Set(["/fees", "/teachers", "/about", "/faq", "/contact", "/how-it-works", "/free-trial", "/guides"].map((p) => pagePhoto(p).key));
    expect(picks.size).toBeGreaterThanOrEqual(3);
  });
});

describe("the credits page", () => {
  it("is switched off by the owner's choice (hidden, not deleted), so a visitor gets 'not found' at every address", () => {
    expect(PHOTO_CREDITS_SHOWN).toBe(false);
    expect(academyRoute("/photo-credits")).toEqual({ kind: "hidden" });
    expect(academyRoute("/en-pk/photo-credits")).toEqual({ kind: "hidden" });
    expect(academyRoute("/ur-pk/photo-credits")).toEqual({ kind: "hidden" });
  });
  it("is not listed in the academy sitemap or the academy llms.txt, and no academy page links to it while it is off", () => {
    expect(buildAcademySitemap().map((e) => e.path)).not.toContain("/photo-credits");
    expect(buildAcademyLlmsTxt()).not.toContain("photo-credits");
  });
  it("is linked only behind the PHOTO_CREDITS_SHOWN switch (the footer and the photo captions)", () => {
    const dir = path.join(process.cwd(), "src/components/academy-site");
    const files = [path.join(dir, "footer.tsx"), path.join(dir, "blocks.tsx")];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      expect(src, f).toContain("/photo-credits");
      expect(src, f).toContain("PHOTO_CREDITS_SHOWN");
    }
    // No other academy component may link to the page.
    const linking = fs.readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((n) => n.endsWith(".tsx") && !["footer.tsx", "blocks.tsx", path.join("pages", "credits.tsx")].includes(n))
      .filter((n) => /href=["']\/photo-credits/.test(fs.readFileSync(path.join(dir, n), "utf8")));
    expect(linking).toEqual([]);
  });
});
