"use client";
/* eslint-disable @next/next/no-img-element -- previews of pictures the academy chose, shown as they are */
import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icons";
import {
  MAX_ZOOM, MIN_ZOOM, clampView, cropRect, drawMatrix, formatBytes, initialView, outputSize, panView, rotatedSize, turn,
  zoomView, type Rotation, type View,
} from "@/lib/image-crop";

/** One shape the picture can be cut to: `aspect` is width over height, `width` the finished width in pixels. */
export type CropShape = { id: string; label: string; aspect: number; width: number };

type Kind = "logo" | "cover";
/** The picture the academy chose, held as a canvas no larger than WORK_EDGE so cropping stays quick on a phone. */
type Source = { image: HTMLCanvasElement; w: number; h: number; originalWidth: number };
type Applied = { source: Source; shapeId: string; rot: Rotation; view: View };
type Status = { tone: "ok" | "error"; text: string } | null;

const MAX_INPUT_BYTES = 25 * 1024 * 1024; // refuse enormous files before decoding them
const WORK_EDGE = 4096; // longest side of the working copy
const FILE_LIMIT = 1.8 * 1024 * 1024; // the server accepts up to 2 MB; stay clear of it
const STEP = 0.06; // arrow keys move the picture by this share of the frame

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Reads a picture file into a canvas. Rejects when the browser cannot decode it. */
async function loadSource(file: Blob): Promise<Source> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error("empty picture");
    const scale = Math.min(1, WORK_EDGE / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { image: canvas, w: canvas.width, h: canvas.height, originalWidth: w };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Paints the chosen part of the picture so it fills a canvas context of `outW` by `outH` pixels. */
function paint(ctx: CanvasRenderingContext2D, source: Source, rot: Rotation, view: View, aspect: number, outW: number, outH: number, backdrop: string | null) {
  const turned = rotatedSize(source.w, source.h, rot);
  const rect = cropRect(turned.width, turned.height, aspect, view);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, outW, outH);
  if (backdrop) { ctx.fillStyle = backdrop; ctx.fillRect(0, 0, outW, outH); }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.setTransform(...drawMatrix(source.w, source.h, rot, rect, outW));
  ctx.drawImage(source.image, 0, 0, source.w, source.h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/**
 * Cuts the chosen part and encodes it for upload. A logo stays a PNG so a transparent background survives; a cover is a
 * JPEG on white. If the file is still too large it is made a little smaller until it fits.
 */
async function renderCrop(source: Source, rot: Rotation, view: View, shape: CropShape, kind: Kind) {
  const turned = rotatedSize(source.w, source.h, rot);
  const rect = cropRect(turned.width, turned.height, shape.aspect, view);
  let size = outputSize(rect.width, shape.aspect, shape.width);
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    paint(ctx, source, rot, view, shape.aspect, size.width, size.height, kind === "cover" ? "#ffffff" : null);
    if (kind === "logo") {
      const blob = await toBlob(canvas, "image/png");
      if (blob && blob.type === "image/png" && blob.size <= FILE_LIMIT) return { blob, ext: "png", width: size.width, height: size.height };
    } else {
      for (const quality of [0.9, 0.8, 0.7, 0.6]) {
        const blob = await toBlob(canvas, "image/jpeg", quality);
        if (blob && blob.type === "image/jpeg" && blob.size <= FILE_LIMIT) return { blob, ext: "jpg", width: size.width, height: size.height };
      }
    }
    size = { width: Math.max(1, Math.round(size.width * 0.8)), height: Math.max(1, Math.round(size.height * 0.8)) };
  }
  throw new Error("could not make the picture small enough");
}

const iconBtn = "inline-flex size-10 items-center justify-center rounded-lg border border-line bg-paper text-ink hover:border-muted disabled:opacity-50";
const smallBtn = "btn btn-ghost !px-3.5 !py-2 !text-[0.88rem]";

/**
 * A file picker for the logo or the cover that lets the academy move, zoom, turn and crop the picture before it is
 * uploaded. The finished picture is placed into a real file input named `kind`, so the surrounding form submits it
 * exactly like a plain upload and the server action needs no change.
 */
export function ImageCropField({ kind, label, noun, shapes, currentUrl, hint, onPreview }: {
  kind: Kind; label: string; noun: string; shapes: CropShape[]; currentUrl: string | null; hint: string;
  /** Called with the picture to show elsewhere on the page (the new one, the current one, or null when removed). */
  onPreview?: (url: string | null) => void;
}) {
  const uid = useId();
  const pickerRef = useRef<HTMLInputElement>(null);
  const carrierRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);

  const [source, setSource] = useState<Source | null>(null);
  const [shapeId, setShapeId] = useState(shapes[0].id);
  const [rot, setRot] = useState<Rotation>(0);
  const [view, setView] = useState<View>({ cx: 0, cy: 0, zoom: MIN_ZOOM });
  const [editing, setEditing] = useState(false);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [pending, setPending] = useState<{ url: string; aspect: number; text: string } | null>(null);
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const [stageW, setStageW] = useState(0);
  const [status, setStatus] = useState<Status>(null);

  const shape = shapes.find((s) => s.id === shapeId) ?? shapes[0];
  const aspect = shape.aspect;
  const turned = source ? rotatedSize(source.w, source.h, rot) : null;
  const tw = turned?.width ?? 1, th = turned?.height ?? 1;

  // Free the preview picture when the field goes away.
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  // While the editor is open, keep the page behind it still and hand focus back afterwards.
  useEffect(() => {
    if (!editing) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = before; openerRef.current?.focus(); };
  }, [editing]);

  // Track the size of the crop window so the preview is drawn sharply at any screen size.
  useEffect(() => {
    if (!editing) return;
    const el = stageRef.current;
    if (!el) return;
    const watch = new ResizeObserver((entries) => setStageW(entries[0].contentRect.width));
    watch.observe(el);
    return () => watch.disconnect();
  }, [editing]);

  // Draw the crop window.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!editing || !source || !canvas || !stageW) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(stageW * dpr), h = Math.max(1, Math.round((stageW / aspect) * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) paint(ctx, source, rot, view, aspect, w, h, kind === "cover" ? "#ffffff" : null);
  }, [editing, source, rot, view, aspect, stageW, kind]);

  // Scroll-wheel zoom needs a listener that is allowed to stop the page from scrolling.
  useEffect(() => {
    const el = stageRef.current;
    if (!editing || !el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const anchor = { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
      setView((v) => zoomView(tw, th, aspect, v, v.zoom * Math.exp(-e.deltaY * 0.0015), anchor));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [editing, tw, th, aspect]);

  const dialogRef = useCallback((el: HTMLDialogElement | null) => { if (el && !el.open) el.showModal(); }, []);

  const publish = (url: string | null) => onPreview?.(url);
  const shown = remove ? null : pending?.url ?? currentUrl;
  const hasPicture = !!(pending || (currentUrl && !remove));

  function openEditor(next: Source, nextShape: CropShape, nextRot: Rotation, nextView: View) {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSource(next);
    setShapeId(nextShape.id);
    setRot(nextRot);
    setView(nextView);
    setEditing(true);
  }

  async function takeFile(file: Blob | undefined | null) {
    if (!file) return;
    if (file.size > MAX_INPUT_BYTES) { setStatus({ tone: "error", text: "That picture is larger than 25 MB. Choose a smaller one." }); return; }
    setStatus(null);
    try {
      const next = await loadSource(file);
      openEditor(next, shapes[0], 0, initialView(next.w, next.h));
    } catch {
      setStatus({ tone: "error", text: "That file could not be read as a picture. Choose a PNG, JPG or WebP file." });
    }
  }

  async function adjust() {
    if (pending && applied) { openEditor(applied.source, shapes.find((s) => s.id === applied.shapeId) ?? shapes[0], applied.rot, applied.view); return; }
    if (!currentUrl) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(currentUrl, { mode: "cors" });
      if (!res.ok) throw new Error("fetch failed");
      await takeFile(await res.blob());
    } catch {
      setStatus({ tone: "error", text: `The current ${noun} cannot be opened for cropping here. Choose the picture from your device again.` });
    } finally {
      setBusy(false);
    }
  }

  function cancelEdit() {
    setEditing(false);
    if (applied) { setSource(applied.source); setShapeId(applied.shapeId); setRot(applied.rot); setView(applied.view); }
    else setSource(null);
  }

  async function applyCrop() {
    if (!source) return;
    setBusy(true);
    try {
      const out = await renderCrop(source, rot, view, shape, kind);
      const file = new File([out.blob], `${kind}.${out.ext}`, { type: out.blob.type });
      const files = new DataTransfer();
      files.items.add(file);
      if (!carrierRef.current) throw new Error("no input");
      carrierRef.current.files = files.files;
      const url = URL.createObjectURL(out.blob);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;
      setPending({ url, aspect: shape.aspect, text: `${out.width} by ${out.height} pixels, ${formatBytes(out.blob.size)}` });
      setApplied({ source, shapeId: shape.id, rot, view });
      setRemove(false);
      setStatus(null);
      publish(url);
      setEditing(false);
    } catch {
      setStatus({ tone: "error", text: "The picture could not be prepared. Try a smaller area or another picture." });
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    if (carrierRef.current) carrierRef.current.value = "";
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setPending(null);
    setApplied(null);
    setSource(null);
    setStatus(null);
    publish(remove ? null : currentUrl);
  }

  function toggleRemove(on: boolean) {
    setRemove(on);
    if (on) {
      if (carrierRef.current) carrierRef.current.value = "";
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
      setPending(null);
      setApplied(null);
      setSource(null);
      setStatus(null);
    }
    publish(on ? null : currentUrl);
  }

  function chooseShape(next: CropShape) {
    setShapeId(next.id);
    setView((v) => clampView(tw, th, next.aspect, v));
  }

  /** A quarter turn re-centres the picture, because the old centre means something else once it is turned. */
  function turnBy(direction: 1 | -1) {
    if (!source) return;
    const next = turn(rot, direction);
    const t = rotatedSize(source.w, source.h, next);
    setRot(next);
    setView({ ...initialView(t.width, t.height), zoom: view.zoom });
  }
  function resetView() {
    if (!source) return;
    setRot(0);
    setView(initialView(source.w, source.h));
  }

  // ---- the crop window: drag, pinch and keyboard
  const box = () => stageRef.current?.getBoundingClientRect();
  const nudge = (dx: number, dy: number) => setView((v) => panView(tw, th, aspect, v, dx, dy));
  const zoomTo = (zoom: number) => setView((v) => zoomView(tw, th, aspect, v, zoom));

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: view.zoom };
    }
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const last = pointers.current.get(e.pointerId);
    const b = box();
    if (!last || !b) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [p, q] = [...pointers.current.values()];
      const distance = Math.hypot(p.x - q.x, p.y - q.y) || 1;
      const anchor = { x: ((p.x + q.x) / 2 - b.left) / b.width, y: ((p.y + q.y) / 2 - b.top) / b.height };
      const start = pinch.current;
      setView((v) => zoomView(tw, th, aspect, v, start.zoom * (distance / start.distance), anchor));
    } else if (pointers.current.size === 1) {
      nudge((e.clientX - last.x) / b.width, (e.clientY - last.y) / b.height);
    }
  }
  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] };
    if (moves[e.key]) { e.preventDefault(); nudge(...moves[e.key]); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomTo(view.zoom * 1.1); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomTo(view.zoom / 1.1); }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    void takeFile(e.dataTransfer.files[0]);
  }

  const rect = turned ? cropRect(tw, th, aspect, view) : null;
  const finished = rect ? outputSize(rect.width, aspect, shape.width) : null;
  const soft = !!(rect && source && rect.width * (source.originalWidth / source.w) < shape.width * 0.5);
  const tileAspect = pending ? pending.aspect : shapes[0].aspect;
  const stageStyle = { width: `min(100%, calc(46dvh * ${aspect}))`, aspectRatio: String(aspect) };

  return (
    <div>
      <p className="label" id={`${uid}-label`}>{label}</p>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        style={{ aspectRatio: String(tileAspect) }}
        className={`relative grid place-items-center overflow-hidden rounded-xl border-2 border-dashed bg-paper-2 ${kind === "logo" ? "w-32" : "w-full max-w-sm"} ${dragOver ? "border-primary bg-sheet" : "border-line"}`}
      >
        {shown
          ? <img src={shown} alt={pending ? `New ${noun}` : `Current ${noun}`} className="absolute inset-0 h-full w-full object-cover" />
          : <span className="px-3 text-center text-[0.84rem] text-ink-soft"><Icon name="image" className="mx-auto mb-1 h-6 w-6" />{remove ? `The ${noun} will be removed` : `No ${noun} yet. Drop a picture here.`}</span>}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={smallBtn} onClick={() => pickerRef.current?.click()} aria-describedby={`${uid}-label`}>
          <Icon name="upload" className="h-4 w-4" />{hasPicture ? "Change picture" : "Choose a picture"}
        </button>
        {hasPicture && <button type="button" className={smallBtn} onClick={() => void adjust()} disabled={busy} aria-describedby={`${uid}-label`}>Crop and resize</button>}
        {pending && <button type="button" className={smallBtn} onClick={discard}>Undo the new picture</button>}
      </div>

      <p className="mt-2 text-[0.84rem] text-ink-soft">{hint}</p>
      <p role="status" aria-live="polite" className={`mt-1.5 min-h-[1.1rem] text-[0.84rem] ${status?.tone === "error" ? "text-danger" : "text-primary-dark"}`}>
        {status?.text ?? (pending ? `New ${noun} ready: ${pending.text}. It is saved when you press Save branding.` : "")}
      </p>

      {currentUrl && (
        <label className="mt-1 flex items-center gap-2 text-[0.85rem]">
          <input type="checkbox" name={`remove_${kind}`} checked={remove} onChange={(e) => toggleRemove(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
          Remove the current {noun}
        </label>
      )}

      {/* The chooser only picks; the cropped result is placed into the named input that the form submits. */}
      <input ref={pickerRef} type="file" accept="image/*" className="hidden" tabIndex={-1} aria-hidden="true"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void takeFile(f); }} />
      <input ref={carrierRef} type="file" name={kind} className="hidden" tabIndex={-1} aria-hidden="true" />

      {editing && source && createPortal(
        <dialog ref={dialogRef} aria-labelledby={`${uid}-title`} onCancel={(e) => { e.preventDefault(); cancelEdit(); }}
          className="m-auto w-[min(96vw,44rem)] rounded-2xl border border-line bg-sheet p-0 text-ink shadow-2xl backdrop:bg-black/60">
          <div className="flex max-h-[94dvh] flex-col">
            <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <h2 id={`${uid}-title`} className="font-display text-[1.25rem] leading-tight text-primary-dark">Crop your {noun}</h2>
                <p className="mt-0.5 text-[0.84rem] text-ink-soft">Drag the picture to move it. Use the slider to zoom.</p>
              </div>
              <button type="button" className={iconBtn} onClick={cancelEdit} aria-label="Close without using this picture"><Icon name="x" className="h-5 w-5" /></button>
            </header>

            <div className="space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              {shapes.length > 1 && (
                <fieldset>
                  <legend className="label">Shape</legend>
                  <div className="flex flex-wrap gap-2">
                    {shapes.map((s) => (
                      <label key={s.id} className={`cursor-pointer rounded-lg border px-3 py-2 text-[0.88rem] font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--primary)] ${s.id === shape.id ? "border-primary bg-primary text-white" : "border-line bg-paper text-ink hover:border-muted"}`}>
                        <input type="radio" name={`${uid}-shape`} className="sr-only" checked={s.id === shape.id} onChange={() => chooseShape(s)} />
                        {s.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <div className="grid place-items-center rounded-xl bg-ink p-2.5 sm:p-4">
                <div ref={stageRef} style={stageStyle} tabIndex={0} role="group"
                  aria-label={`Crop area for your ${noun}. Drag to move. Arrow keys move the picture. Plus and minus zoom.`}
                  onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onKeyDown={onKeyDown}
                  className="relative cursor-grab touch-none select-none overflow-hidden rounded-md outline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--gold)] active:cursor-grabbing">
                  <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full bg-[repeating-conic-gradient(#e7e1d6_0_25%,#fff_0_50%)] bg-[length:16px_16px]" />
                  {/* Thirds, to help line things up. */}
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40 [background:linear-gradient(to_right,transparent_33.2%,#fff_33.3%,transparent_33.5%,transparent_66.5%,#fff_66.6%,transparent_66.8%),linear-gradient(to_bottom,transparent_33.2%,#fff_33.3%,transparent_33.5%,transparent_66.5%,#fff_66.6%,transparent_66.8%)]" />
                  {kind === "cover" && showPhone && (
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-x-2 border-dashed border-white/90"
                      style={{ width: `${Math.min(100, (0.75 / aspect) * 100)}%`, boxShadow: "0 0 0 100vmax rgb(0 0 0 / 0.5)" }} />
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <div>
                  <label className="label" htmlFor={`${uid}-zoom`}>Zoom</label>
                  <div className="flex items-center gap-2">
                    <button type="button" className={iconBtn} aria-label="Zoom out" onClick={() => zoomTo(view.zoom / 1.15)} disabled={view.zoom <= MIN_ZOOM}>
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
                    </button>
                    <input id={`${uid}-zoom`} type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.01} value={view.zoom} onChange={(e) => zoomTo(Number(e.target.value))}
                      className="h-10 min-w-0 flex-1 accent-[var(--primary)]" aria-valuetext={`${Math.round(view.zoom * 100)} percent`} />
                    <button type="button" className={iconBtn} aria-label="Zoom in" onClick={() => zoomTo(view.zoom * 1.15)} disabled={view.zoom >= MAX_ZOOM}>
                      <Icon name="plus" className="h-5 w-5" />
                    </button>
                    <span className="w-12 text-end text-[0.85rem] tabular-nums text-ink-soft" dir="ltr">{Math.round(view.zoom * 100)}%</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={smallBtn} onClick={() => turnBy(-1)}>Turn left</button>
                  <button type="button" className={smallBtn} onClick={() => turnBy(1)}>Turn right</button>
                  <button type="button" className={smallBtn} onClick={resetView}>Reset</button>
                </div>
              </div>

              {kind === "cover" && (
                <label className="flex items-center gap-2 text-[0.88rem]">
                  <input type="checkbox" checked={showPhone} onChange={(e) => setShowPhone(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
                  Show the part that phones display (keep the important part inside the dashed lines)
                </label>
              )}
              {soft && <p role="status" className="rounded-lg bg-paper-2 p-3 text-[0.85rem] text-gold-deep">This part of the picture is small, so it may look soft. Zoom out or choose a larger picture.</p>}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
              <p className="text-[0.84rem] text-ink-soft" aria-live="polite">{finished ? <>Saved as <span dir="ltr">{finished.width} by {finished.height}</span> pixels.</> : ""}</p>
              <div className="flex gap-2">
                <button type="button" className="btn btn-ghost" onClick={cancelEdit}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={() => void applyCrop()} disabled={busy}>{busy ? "Preparing..." : "Use this picture"}</button>
              </div>
            </footer>
          </div>
        </dialog>,
        document.body,
      )}
    </div>
  );
}
