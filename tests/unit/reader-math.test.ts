import { describe, expect, it } from "vitest";
import {
  MAX_CANVAS_PIXELS, MAX_PAGE_WIDTH, MAX_ZOOM, MIN_ZOOM, clampPage, keyEffect, pageAtOffset, pageWidth, parsePageInput, parseTheme, parseView, renderScale, stepZoom,
} from "@/modules/library/reader-math";

describe("stepZoom", () => {
  it("moves one step up or down", () => {
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(0.5, 1)).toBe(0.75);
    expect(stepZoom(2, -1)).toBe(1.5);
  });
  it("stops at both ends", () => {
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(stepZoom(MIN_ZOOM, -1)).toBe(MIN_ZOOM);
  });
  it("snaps a value between steps to the next step in that direction", () => {
    expect(stepZoom(1.1, 1)).toBe(1.25);
    expect(stepZoom(1.1, -1)).toBe(1);
  });
});

describe("clampPage", () => {
  it("keeps the page inside the book", () => {
    expect(clampPage(0, 5)).toBe(1);
    expect(clampPage(9, 5)).toBe(5);
    expect(clampPage(3, 5)).toBe(3);
    expect(clampPage(2.6, 5)).toBe(3);
  });
  it("is safe for an empty book and bad numbers", () => {
    expect(clampPage(4, 0)).toBe(1);
    expect(clampPage(Number.NaN, 5)).toBe(1);
  });
});

describe("pageWidth", () => {
  const base = { availWidth: 1300, availHeight: 700, ratio: 1.4 };
  it("fits the width in continuous mode but never wider than the cap", () => {
    expect(pageWidth({ ...base, view: "scroll", zoom: 1 })).toBe(MAX_PAGE_WIDTH);
    expect(pageWidth({ ...base, availWidth: 360, view: "scroll", zoom: 1 })).toBe(360);
  });
  it("fits the whole page on screen in single-page mode", () => {
    // 700 high at ratio 1.4 is 500 wide, narrower than the 1300 available
    expect(pageWidth({ ...base, view: "single", zoom: 1 })).toBe(500);
    // a phone: the width is the limit, not the height
    expect(pageWidth({ availWidth: 360, availHeight: 640, ratio: 1.4, view: "single", zoom: 1 })).toBe(360);
  });
  it("multiplies by zoom and never collapses", () => {
    expect(pageWidth({ ...base, view: "single", zoom: 2 })).toBe(1000);
    expect(pageWidth({ availWidth: 10, availHeight: 10, ratio: 1.4, view: "scroll", zoom: 0.5 })).toBeGreaterThanOrEqual(40);
  });
  it("falls back to a sane ratio for a bad value", () => {
    expect(pageWidth({ ...base, ratio: 0, view: "single", zoom: 1 })).toBe(500);
  });
});

describe("renderScale", () => {
  it("renders at device resolution, at most 2x", () => {
    expect(renderScale(600, 600, 800, 1)).toBe(1);
    expect(renderScale(600, 600, 800, 3)).toBe(2);
  });
  it("keeps a huge zoom within the canvas pixel budget", () => {
    const s = renderScale(3000, 600, 800, 2); // would be 10x
    expect(600 * s * (800 * s)).toBeLessThanOrEqual(MAX_CANVAS_PIXELS * 1.001);
  });
});

describe("pageAtOffset", () => {
  const tops = [0, 100, 250, 400];
  const at = (line: number) => pageAtOffset(tops.length, (i) => tops[i], line);
  it("returns the last page that starts above the line", () => {
    expect(at(0)).toBe(1);
    expect(at(99)).toBe(1);
    expect(at(100)).toBe(2);
    expect(at(260)).toBe(3);
    expect(at(10_000)).toBe(4);
  });
  it("handles a line above everything and an empty book", () => {
    expect(at(-50)).toBe(1);
    expect(pageAtOffset(0, () => 0, 10)).toBe(1);
  });
  it("only reads a few pages of a very long book", () => {
    let reads = 0;
    pageAtOffset(500, (i) => { reads++; return i * 1300; }, 400_000);
    expect(reads).toBeLessThanOrEqual(10);
  });
});

describe("parsePageInput", () => {
  it("accepts a whole number inside the book", () => {
    expect(parsePageInput("3", 5)).toBe(3);
    expect(parsePageInput(" 5 ", 5)).toBe(5);
  });
  it("rejects everything else", () => {
    for (const bad of ["", "0", "6", "-1", "2.5", "abc", "1e2", "99999999"]) expect(parsePageInput(bad, 5)).toBeNull();
  });
});

describe("keyEffect", () => {
  const ltr = { rtl: false, view: "single" as const };
  const rtl = { rtl: true, view: "single" as const };
  it("turns pages with the arrows in single-page mode, following the reading direction", () => {
    expect(keyEffect({ key: "ArrowRight" }, ltr)).toBe("next");
    expect(keyEffect({ key: "ArrowLeft" }, ltr)).toBe("prev");
    expect(keyEffect({ key: "ArrowRight" }, rtl)).toBe("prev");
    expect(keyEffect({ key: "ArrowLeft" }, rtl)).toBe("next");
    expect(keyEffect({ key: "PageDown" }, rtl)).toBe("next");
    expect(keyEffect({ key: "Home" }, ltr)).toBe("first");
    expect(keyEffect({ key: "End" }, ltr)).toBe("last");
  });
  it("leaves scrolling keys to the browser in continuous mode", () => {
    for (const key of ["ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End"]) expect(keyEffect({ key }, { rtl: false, view: "scroll" })).toBeNull();
  });
  it("zooms and goes full screen in either mode", () => {
    const scroll = { rtl: false, view: "scroll" as const };
    expect(keyEffect({ key: "+" }, scroll)).toBe("zoom-in");
    expect(keyEffect({ key: "=" }, scroll)).toBe("zoom-in");
    expect(keyEffect({ key: "-" }, scroll)).toBe("zoom-out");
    expect(keyEffect({ key: "0" }, scroll)).toBe("zoom-reset");
    expect(keyEffect({ key: "f" }, scroll)).toBe("fullscreen");
  });
  it("ignores shortcuts that carry a modifier, so the browser's own zoom keeps working", () => {
    expect(keyEffect({ key: "+", ctrlKey: true }, ltr)).toBeNull();
    expect(keyEffect({ key: "-", metaKey: true }, ltr)).toBeNull();
    expect(keyEffect({ key: "ArrowRight", altKey: true }, ltr)).toBeNull();
  });
});

describe("saved preferences", () => {
  it("fall back to the defaults for anything unexpected", () => {
    expect(parseView("single")).toBe("single");
    expect(parseView("nonsense")).toBe("scroll");
    expect(parseView(null)).toBe("scroll");
    expect(parseTheme("night")).toBe("night");
    expect(parseTheme("sepia")).toBe("sepia");
    expect(parseTheme("hotpink")).toBe("light");
    expect(parseTheme(undefined)).toBe("light");
  });
});
