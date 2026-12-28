import { describe, expect, it } from "vitest";
import {
  MAX_ZOOM, MIN_ZOOM, applyMatrix, clampView, clampZoom, cropRect, drawMatrix, formatBytes, initialView, outputSize,
  panView, rotatedSize, turn, visibleSize, zoomView, type Rotation,
} from "@/lib/image-crop";

describe("rotation", () => {
  it("swaps width and height for a quarter turn only", () => {
    expect(rotatedSize(400, 300, 0)).toEqual({ width: 400, height: 300 });
    expect(rotatedSize(400, 300, 90)).toEqual({ width: 300, height: 400 });
    expect(rotatedSize(400, 300, 180)).toEqual({ width: 400, height: 300 });
    expect(rotatedSize(400, 300, 270)).toEqual({ width: 300, height: 400 });
  });
  it("turns round in both directions", () => {
    expect(turn(0, 1)).toBe(90);
    expect(turn(270, 1)).toBe(0);
    expect(turn(0, -1)).toBe(270);
    expect(turn(90, -1)).toBe(0);
  });
});

describe("zoom and the visible area", () => {
  it("keeps zoom inside its range and survives bad numbers", () => {
    expect(clampZoom(0.2)).toBe(MIN_ZOOM);
    expect(clampZoom(99)).toBe(MAX_ZOOM);
    expect(clampZoom(2.5)).toBe(2.5);
    expect(clampZoom(Number.NaN)).toBe(MIN_ZOOM);
  });
  it("at zoom 1 shows the largest area of the frame's shape that fits", () => {
    // A wide picture in a square frame: the full height, a square's worth of width.
    expect(visibleSize(1000, 500, 1, 1)).toEqual({ width: 500, height: 500 });
    // A tall picture in a wide frame: the full width, a strip of height.
    expect(visibleSize(500, 1000, 2, 1)).toEqual({ width: 500, height: 250 });
    // Exactly the frame's shape: everything.
    expect(visibleSize(1600, 900, 16 / 9, 1).width).toBeCloseTo(1600);
  });
  it("shows a smaller area as zoom grows", () => {
    expect(visibleSize(1000, 500, 1, 2)).toEqual({ width: 250, height: 250 });
  });
});

describe("keeping the frame inside the picture", () => {
  it("starts in the middle", () => {
    expect(initialView(800, 600)).toEqual({ cx: 400, cy: 300, zoom: 1 });
  });
  it("pulls a view back from every edge", () => {
    const aspect = 1;
    const r = cropRect(1000, 500, aspect, { cx: -50, cy: 9999, zoom: 1 });
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(1000);
    expect(r.y + r.height).toBeLessThanOrEqual(500);
    expect(r).toEqual({ x: 0, y: 0, width: 500, height: 500 });
  });
  it("recovers from a broken centre", () => {
    const v = clampView(1000, 500, 1, { cx: Number.NaN, cy: Number.NaN, zoom: 1 });
    expect(v.cx).toBe(500);
    expect(v.cy).toBe(250);
  });
  it("never lets a zoomed area leave the picture however far it is dragged", () => {
    let view = zoomView(2000, 1000, 16 / 5, initialView(2000, 1000), 3);
    for (const [dx, dy] of [[5, 5], [-9, 4], [3, -8], [0.2, 0.2], [-30, -30]]) {
      view = panView(2000, 1000, 16 / 5, view, dx, dy);
      const r = cropRect(2000, 1000, 16 / 5, view);
      expect(r.x).toBeGreaterThanOrEqual(-1e-9);
      expect(r.y).toBeGreaterThanOrEqual(-1e-9);
      expect(r.x + r.width).toBeLessThanOrEqual(2000 + 1e-9);
      expect(r.y + r.height).toBeLessThanOrEqual(1000 + 1e-9);
    }
  });
  it("always gives a rectangle of the frame's shape", () => {
    for (const aspect of [1, 16 / 5, 16 / 9]) {
      for (const zoom of [1, 1.7, 5]) {
        const r = cropRect(1234, 987, aspect, { cx: 700, cy: 400, zoom });
        expect(r.width / r.height).toBeCloseTo(aspect, 9);
      }
    }
  });
});

describe("dragging", () => {
  it("moves the picture with the pointer, so the shown area moves the other way", () => {
    const start = zoomView(1000, 1000, 1, initialView(1000, 1000), 2); // shows 500 x 500 of the middle
    const moved = panView(1000, 1000, 1, start, 0.1, 0); // dragged right by a tenth of the frame
    expect(moved.cx).toBeCloseTo(start.cx - 50);
    expect(moved.cy).toBe(start.cy);
  });
  it("cannot move a picture that exactly fills the frame", () => {
    const start = initialView(1000, 1000);
    expect(panView(1000, 1000, 1, start, 0.4, -0.4)).toEqual(start);
  });
});

describe("zooming about a point", () => {
  it("keeps the point under the pointer where it was", () => {
    const w = 3000, h = 2000, aspect = 16 / 9;
    const start = zoomView(w, h, aspect, initialView(w, h), 1.5);
    const anchor = { x: 0.8, y: 0.3 };
    const pointAt = (v: typeof start) => {
      const vis = visibleSize(w, h, aspect, v.zoom);
      return { x: v.cx + (anchor.x - 0.5) * vis.width, y: v.cy + (anchor.y - 0.5) * vis.height };
    };
    const before = pointAt(start);
    const after = pointAt(zoomView(w, h, aspect, start, 2.4, anchor));
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });
  it("zooming all the way out returns to a view that fits", () => {
    const v = zoomView(1000, 1000, 1, { cx: 300, cy: 300, zoom: 4 }, 1);
    expect(v).toEqual({ cx: 500, cy: 500, zoom: 1 });
  });
});

describe("output size", () => {
  it("uses the wanted width when the picture has enough pixels", () => {
    expect(outputSize(3000, 16 / 5, 1600)).toEqual({ width: 1600, height: 500 });
    expect(outputSize(3000, 1, 512)).toEqual({ width: 512, height: 512 });
    expect(outputSize(3000, 16 / 9, 1600)).toEqual({ width: 1600, height: 900 });
  });
  it("does not stretch a small picture", () => {
    expect(outputSize(300.7, 1, 512)).toEqual({ width: 300, height: 300 });
  });
  it("never returns zero", () => {
    expect(outputSize(0, 1, 512)).toEqual({ width: 1, height: 1 });
  });
});

describe("drawing the picture into the frame", () => {
  const rotations: Rotation[] = [0, 90, 180, 270];

  it("without a turn, maps the shown area's corners to the output's corners", () => {
    const rect = { x: 100, y: 50, width: 400, height: 200 };
    const m = drawMatrix(1000, 600, 0, rect, 800);
    expect(applyMatrix(m, 100, 50)).toEqual({ x: 0, y: 0 });
    expect(applyMatrix(m, 500, 250)).toEqual({ x: 800, y: 400 });
  });

  it("puts the shown area's corners on the output's corners after every turn", () => {
    const origW = 1000, origH = 600;
    for (const rot of rotations) {
      const turned = rotatedSize(origW, origH, rot);
      const aspect = 2;
      const rect = cropRect(turned.width, turned.height, aspect, { cx: turned.width / 2, cy: turned.height / 2, zoom: 1.5 });
      const outW = 640;
      const m = drawMatrix(origW, origH, rot, rect, outW);
      // The four corners of the original picture, mapped into the turned picture, must be reachable: check that the
      // turned picture's own corners land where the crop arithmetic says they should.
      const corner = (x: number, y: number) => applyMatrix(m, x, y);
      const tl = rot === 0 ? corner(0, 0) : rot === 90 ? corner(0, origH) : rot === 180 ? corner(origW, origH) : corner(origW, 0);
      expect(tl.x).toBeCloseTo((0 - rect.x) * (outW / rect.width), 6);
      expect(tl.y).toBeCloseTo((0 - rect.y) * (outW / rect.width), 6);
      const br = rot === 0 ? corner(origW, origH) : rot === 90 ? corner(origW, 0) : rot === 180 ? corner(0, 0) : corner(0, origH);
      expect(br.x).toBeCloseTo((turned.width - rect.x) * (outW / rect.width), 6);
      expect(br.y).toBeCloseTo((turned.height - rect.y) * (outW / rect.width), 6);
    }
  });

  it("turns a quarter clockwise: the original's top-left ends up at the top-right", () => {
    // 1000 wide, 600 tall, turned 90 degrees clockwise: 600 wide, 1000 tall. Show all of it at scale 1.
    const m = drawMatrix(1000, 600, 90, { x: 0, y: 0, width: 600, height: 1000 }, 600);
    expect(applyMatrix(m, 0, 0)).toEqual({ x: 600, y: 0 });
    expect(applyMatrix(m, 1000, 0)).toEqual({ x: 600, y: 1000 });
    expect(applyMatrix(m, 0, 600)).toEqual({ x: 0, y: 0 });
  });

  it("scales the output to the requested width", () => {
    const m = drawMatrix(800, 800, 0, { x: 0, y: 0, width: 800, height: 800 }, 400);
    expect(m).toEqual([0.5, 0, 0, 0.5, 0, 0]);
  });
});

describe("formatBytes", () => {
  it("reads naturally", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(84 * 1024)).toBe("84 KB");
    expect(formatBytes(1.2 * 1024 * 1024)).toBe("1.2 MB");
  });
});
