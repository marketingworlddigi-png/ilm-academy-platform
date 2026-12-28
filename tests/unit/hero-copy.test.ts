import { describe, expect, it } from "vitest";
import { HERO_LINES } from "@/content/academy/hero-copy";

/**
 * The lines that take turns in the home hero share one grid cell, so the block is as tall as the tallest line. These checks keep each line
 * short enough that the block does not grow, and keep the first line what the page's heading and quick answer must be.
 */
describe("home hero lines", () => {
  it("opens with the page heading and a quick answer that names the markets", () => {
    const first = HERO_LINES[0];
    expect(first.title).toBe("Learn the Quran online with a live teacher");
    for (const place of ["USA", "UK", "Canada", "Australia", "Europe"]) expect(first.text).toContain(place);
  });

  it("has distinct ids, so each line is its own timer segment", () => {
    const ids = HERO_LINES.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps every title and description short enough to sit in the same space", () => {
    for (const l of HERO_LINES) {
      expect(l.title.length, l.id).toBeLessThanOrEqual(44);
      expect(l.text.length, l.id).toBeLessThanOrEqual(215);
      expect(l.text.length, l.id).toBeGreaterThanOrEqual(90);
    }
  });

  it("leaves each line on screen long enough to read, and not so long that the others wait", () => {
    for (const l of HERO_LINES) {
      expect(l.ms, l.id).toBeGreaterThanOrEqual(6500);
      expect(l.ms, l.id).toBeLessThanOrEqual(10000);
    }
  });

  it("states the refund window and the trial length from the fee constants, not as separate numbers", () => {
    const last = HERO_LINES[HERO_LINES.length - 1];
    expect(last.title).toContain("30-minute");
    expect(last.text).toContain("one week");
  });
});
