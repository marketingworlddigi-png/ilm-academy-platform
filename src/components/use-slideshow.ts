"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";

/** Matches the reveal animations in globals.css: the outgoing slide stays underneath until its replacement has finished arriving. */
export const REVEAL_MS = 1100;

const rtl = () => document.documentElement.dir === "rtl";

// false while rendering on the server and during hydration, true afterwards, so client-only behaviour starts after the first paint matches.
const subscribeNone = () => () => {};
const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * The behaviour shared by the site's slideshows (the home hero and the photo banners): which slide is showing, which is on its way out,
 * which direction it moved, and whether the timer should run. The timer itself is a CSS animation on the active slide's progress bar
 * (its animationend calls step), so it pauses and resumes with the animation-play-state set from `playing`.
 *
 * Autoplay runs only while the slideshow is on screen, the tab is visible, nothing is hovered or focused with the keyboard, the visitor has
 * not paused it and has not asked for reduced motion. Swipe is for touch and pen only, so a mouse can still select text.
 */
export function useSlideshow<E extends HTMLElement>(n: number) {
  const root = useRef<E>(null);
  const activeRef = useRef(0);
  const leaveTimer = useRef<number | undefined>(undefined);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [dir, setDir] = useState<"next" | "prev">("next");
  const [moved, setMoved] = useState(false);
  const ready = useSyncExternalStore(subscribeNone, () => true, () => false);
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED_QUERY).matches, () => false);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [inView, setInView] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const syncVisible = () => setVisible(document.visibilityState === "visible");
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    if (root.current) io.observe(root.current);
    document.addEventListener("visibilitychange", syncVisible);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", syncVisible);
      window.clearTimeout(leaveTimer.current);
    };
  }, []);

  const go = useCallback((to: number, force?: "next" | "prev") => {
    const cur = activeRef.current;
    const target = ((to % n) + n) % n;
    if (target === cur) return;
    activeRef.current = target;
    setDir(force ?? (to > cur ? "next" : "prev"));
    setMoved(true);
    setLeaving(cur);
    setActive(target);
    window.clearTimeout(leaveTimer.current);
    leaveTimer.current = window.setTimeout(() => setLeaving(null), REVEAL_MS);
  }, [n]);
  const step = useCallback((d: 1 | -1) => go(activeRef.current + d, d === 1 ? "next" : "prev"), [go]);

  const playing = ready && !reduced && !paused && !hover && !focus && inView && visible;

  /** Arrow keys follow the reading direction; Home and End jump to the ends. `focusTab` moves focus to the tab for the new slide. */
  const keyDown = (e: KeyboardEvent<HTMLElement>, focusTab?: (i: number) => void) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const forward = rtl() ? "ArrowLeft" : "ArrowRight";
    const back = rtl() ? "ArrowRight" : "ArrowLeft";
    const cur = activeRef.current;
    const to = e.key === forward ? cur + 1 : e.key === back ? cur - 1 : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (to === null) return;
    e.preventDefault();
    go(to, e.key === forward ? "next" : e.key === back ? "prev" : undefined);
    focusTab?.(((to % n) + n) % n);
  };

  const rootHandlers = {
    onPointerEnter: (e: PointerEvent) => { if (e.pointerType === "mouse") setHover(true); },
    onPointerLeave: (e: PointerEvent) => { if (e.pointerType === "mouse") setHover(false); },
    onFocus: (e: FocusEvent<HTMLElement>) => { if (e.target.matches(":focus-visible")) setFocus(true); },
    onBlur: (e: FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false); },
  };

  // Swipe: touch and pen only. The element it is attached to should allow vertical panning (touch-action: pan-y).
  const stageHandlers = {
    onPointerDown: (e: PointerEvent) => { touch.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY }; },
    onPointerUp: (e: PointerEvent) => {
      const s = touch.current;
      touch.current = null;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      step((rtl() ? dx > 0 : dx < 0) ? 1 : -1);
    },
    onPointerCancel: () => { touch.current = null; },
  };

  /** Data attributes the stylesheet keys off. */
  const attrs = {
    "data-dir": dir,
    ...(moved ? { "data-moved": "" } : {}),
    ...(ready ? { "data-ready": "" } : {}),
    ...(playing ? { "data-play": "" } : {}),
    ...(reduced ? { "data-reduced": "" } : {}),
  };

  const stateOf = (i: number) => (i === active ? "active" : i === leaving ? "leaving" : "idle");

  return { root, active, activeRef, paused, setPaused, playing, reduced, go, step, keyDown, rootHandlers, stageHandlers, attrs, stateOf };
}
