/**
 * The arithmetic behind the picture cropper (logo and cover on the academy Branding page).
 * Kept free of the browser so it can be tested on its own.
 *
 * Words used here:
 *  - picture: the image after it has been turned by a multiple of 90 degrees, size `w` by `h` pixels
 *  - frame:   the window the academy sees, of a fixed shape (`aspect` = width / height)
 *  - view:    which part of the picture sits in the frame: `cx`, `cy` is the centre of that part in picture
 *             pixels, and `zoom` is 1 when the frame is filled by the largest area that fits, higher to magnify
 */

export type Rotation = 0 | 90 | 180 | 270;
export type Size = { width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type View = { cx: number; cy: number; zoom: number };
/** The six numbers of a canvas transform: x' = a*x + c*y + e, y' = b*x + d*y + f. */
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** A picture's size once it has been turned. */
export function rotatedSize(w: number, h: number, rot: Rotation): Size {
  return rot === 90 || rot === 270 ? { width: h, height: w } : { width: w, height: h };
}

/** The next quarter turn, clockwise (`+1`) or anticlockwise (`-1`). */
export function turn(rot: Rotation, direction: 1 | -1): Rotation {
  return ((((rot + direction * 90) % 360) + 360) % 360) as Rotation;
}

/** How much of the picture the frame shows, in picture pixels, at a given zoom. */
export function visibleSize(w: number, h: number, aspect: number, zoom: number): Size {
  const z = clampZoom(zoom);
  const base = w / h >= aspect ? { width: h * aspect, height: h } : { width: w, height: w / aspect };
  return { width: base.width / z, height: base.height / z };
}

/** The view that shows the middle of the picture, as large an area as fits. */
export function initialView(w: number, h: number): View {
  return { cx: w / 2, cy: h / 2, zoom: MIN_ZOOM };
}

/** Pulls a view back so the frame never shows empty space beyond the picture's edges. */
export function clampView(w: number, h: number, aspect: number, view: View): View {
  const zoom = clampZoom(view.zoom);
  const vis = visibleSize(w, h, aspect, zoom);
  const cx = Math.min(w - vis.width / 2, Math.max(vis.width / 2, Number.isFinite(view.cx) ? view.cx : w / 2));
  const cy = Math.min(h - vis.height / 2, Math.max(vis.height / 2, Number.isFinite(view.cy) ? view.cy : h / 2));
  return { cx, cy, zoom };
}

/** The part of the picture the frame shows, in picture pixels. */
export function cropRect(w: number, h: number, aspect: number, view: View): Rect {
  const v = clampView(w, h, aspect, view);
  const vis = visibleSize(w, h, aspect, v.zoom);
  return { x: v.cx - vis.width / 2, y: v.cy - vis.height / 2, width: vis.width, height: vis.height };
}

/**
 * Drags the picture. `dx` and `dy` are how far the pointer moved as a fraction of the frame's width and height:
 * dragging right by a tenth of the frame moves the picture right, so the shown area moves left.
 */
export function panView(w: number, h: number, aspect: number, view: View, dx: number, dy: number): View {
  const vis = visibleSize(w, h, aspect, view.zoom);
  return clampView(w, h, aspect, { ...view, cx: view.cx - dx * vis.width, cy: view.cy - dy * vis.height });
}

/**
 * Changes the zoom while keeping the point under `anchor` still. `anchor` is a position inside the frame as a
 * fraction (0 to 1) of its width and height; the middle of the frame is `{ x: 0.5, y: 0.5 }`.
 */
export function zoomView(w: number, h: number, aspect: number, view: View, zoom: number, anchor = { x: 0.5, y: 0.5 }): View {
  const before = visibleSize(w, h, aspect, view.zoom);
  const next = clampZoom(zoom);
  const after = visibleSize(w, h, aspect, next);
  const px = view.cx + (anchor.x - 0.5) * before.width;
  const py = view.cy + (anchor.y - 0.5) * before.height;
  return clampView(w, h, aspect, { cx: px - (anchor.x - 0.5) * after.width, cy: py - (anchor.y - 0.5) * after.height, zoom: next });
}

/**
 * The size of the finished picture: as wide as `maxWidth`, but never wider than the area it was cut from, so a small
 * picture is not stretched into a blurry large file.
 */
export function outputSize(sourceWidth: number, aspect: number, maxWidth: number): Size {
  const width = Math.max(1, Math.min(Math.round(maxWidth), Math.floor(sourceWidth)));
  return { width, height: Math.max(1, Math.round(width / aspect)) };
}

/**
 * The canvas transform that paints the original (unturned) picture so that `rect`, an area of the turned picture,
 * fills an output `outWidth` pixels wide.
 * `origW` and `origH` are the size of the original picture before any turn.
 */
export function drawMatrix(origW: number, origH: number, rot: Rotation, rect: Rect, outWidth: number): Matrix {
  const k = outWidth / rect.width;
  // Where a point (x, y) of the original lands in the turned picture.
  const turned: Matrix = rot === 90 ? [0, 1, -1, 0, origH, 0]
    : rot === 180 ? [-1, 0, 0, -1, origW, origH]
    : rot === 270 ? [0, -1, 1, 0, 0, origW]
    : [1, 0, 0, 1, 0, 0];
  const [a, b, c, d, e, f] = turned;
  return [k * a, k * b, k * c, k * d, k * (e - rect.x), k * (f - rect.y)];
}

/** Applies a transform to a point; used by tests and by anything that needs to know where a pixel ends up. */
export function applyMatrix(m: Matrix, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

/** A readable size such as "84 KB" or "1.2 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
