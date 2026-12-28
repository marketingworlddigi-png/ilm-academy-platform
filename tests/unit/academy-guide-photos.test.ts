import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { GUIDE_PHOTOS } from "@/content/academy/guide-photos";
import { GUIDES } from "@/content/academy/guides";
import { PHOTOS } from "@/content/banners";

const DIR = path.join(process.cwd(), "public/images/guides");

describe("the photograph for each guide", () => {
  it("gives every guide a photograph from the guide set, and no two guides share one", () => {
    const keys = GUIDES.map((g) => g.photo);
    for (const g of GUIDES) expect(Object.keys(GUIDE_PHOTOS), g.slug).toContain(g.photo);
    expect(new Set(keys).size, "two guides use the same picture").toBe(keys.length);
  });

  it("leaves no picture in the set unused", () => {
    const used = new Set(GUIDES.map((g) => g.photo));
    expect(Object.keys(GUIDE_PHOTOS).filter((k) => !used.has(k as never))).toEqual([]);
  });

  it("has both sizes of every picture on disk, at the size the record says", () => {
    for (const p of Object.values(GUIDE_PHOTOS)) {
      for (const size of ["960", "large"]) {
        const file = path.join(DIR, `${p.file}-${size}.webp`);
        expect(fs.existsSync(file), `${p.file}-${size}.webp`).toBe(true);
        expect(fs.statSync(file).size, `${p.file}-${size}.webp is empty`).toBeGreaterThan(5_000);
      }
      expect(p.w).toBeGreaterThanOrEqual(960);
      expect(p.h).toBeLessThan(p.w);
      expect(p.bg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.caption.length).toBeGreaterThan(10);
    }
  });

  it("does not reuse a file that the course and page photographs already use", () => {
    const sitePhotos = new Set(Object.values(PHOTOS).map((p) => p.slug));
    for (const p of Object.values(GUIDE_PHOTOS)) expect(sitePhotos.has(p.file), p.file).toBe(false);
  });

  it("carries no credit, licence or source text in the record or the component", () => {
    // The guide pictures carry no credit line anywhere in the code. Only the fields and the markup are checked.
    for (const p of Object.values(GUIDE_PHOTOS)) expect(Object.keys(p).sort()).toEqual(["bg", "caption", "file", "h", "pos", "w"]);
    const comp = fs.readFileSync(path.join(process.cwd(), "src/components/academy-site/guide-photo.tsx"), "utf8");
    expect(comp).not.toMatch(/photo-credits|licen[cs]e|photographer|author|creative commons|wikimedia/i);
  });
});
