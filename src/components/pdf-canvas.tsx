"use client";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { pageWidth, renderScale, type ReaderView } from "@/modules/library/reader-math";

type Props = {
  doc: PDFDocumentProxy;
  number: number;
  /** The scroll area this page lives in: a page is drawn only while it is near that area's visible part. */
  root: HTMLElement | null;
  availWidth: number;
  availHeight: number;
  view: ReaderView;
  zoom: number;
  /** Page height / width used until this page has been read (all pages of a book are usually the same size). */
  defaultRatio: number;
  label: string;
  /** How far outside the scroll area a page still counts as near. */
  margin?: string;
  className?: string;
};

/**
 * One PDF page on a canvas. It is drawn when it comes near the scroll area and released when it goes far away, so a long
 * book never holds hundreds of canvases in memory. A redraw (zoom, resize) happens off screen and is copied over in one go,
 * so the old picture stays up, scaled by CSS, until the sharp one is ready.
 */
export function PdfCanvas({ doc, number, root, availWidth, availHeight, view, zoom, defaultRatio, label, margin = "1400px 0px", className = "" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false);
  const [ratio, setRatio] = useState(defaultRatio);
  const [near, setNear] = useState(false);
  const width = pageWidth({ availWidth, availHeight, ratio, view, zoom });

  useEffect(() => {
    const el = box.current;
    if (!el || !root) return;
    const io = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { root, rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [root, margin]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    if (!near) {
      c.width = 0; c.height = 0; // releases the pixel memory
      drawn.current = false;
      return;
    }
    let cancelled = false;
    let task: RenderTask | null = null;
    const timer = window.setTimeout(async () => {
      try {
        const page = await doc.getPage(number);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        setRatio(base.height / base.width);
        const viewport = page.getViewport({ scale: renderScale(width, base.width, base.height, window.devicePixelRatio || 1) });
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.floor(viewport.width));
        off.height = Math.max(1, Math.floor(viewport.height));
        task = page.render({ canvas: off, viewport });
        await task.promise;
        if (cancelled) return;
        c.width = off.width; c.height = off.height;
        c.getContext("2d")?.drawImage(off, 0, 0);
        off.width = 0; off.height = 0;
        drawn.current = true;
      } catch {
        // A cancelled render rejects on purpose. A real failure leaves this one page blank rather than breaking the reader.
      }
    }, drawn.current ? 140 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); task?.cancel(); };
  }, [doc, number, near, width]);

  return (
    <div ref={box} data-page={number} className={`rd-page ${className}`} style={{ width, aspectRatio: `1 / ${ratio}` }}>
      <canvas ref={canvas} className="rd-canvas" aria-label={label} />
    </div>
  );
}
