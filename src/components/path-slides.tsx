"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { fill } from "@/lib/i18n/format";

export type PathSlide = { id: string; src: string; src960: string; w: number; h: number; bg: string; pos: string; caption: string };
export type PathLabels = { region: string; pause: string; play: string; choose: string; slideOf: string };

/** How long each photograph stays before the next one fades in. */
const EVERY = 5500;

const REDUCED = "(prefers-reduced-motion: reduce)";
const watchReduced = (cb: () => void) => {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * The photographs in the home page's "Path" panel: a slow crossfade between a few pictures of madrasas and manuscripts, with the
 * name of the current one, a pause/play button and a dot for each picture. It fills its parent (the parent supplies the slanted cut).
 * Moving content has to be stoppable, so it pauses on its own while it is off screen, hovered or focused, and does not start at all
 * for visitors who ask their device for reduced motion; the button restarts it. The pictures are all in the page from the start, only
 * stacked and faded, so a change never waits on the network.
 */
export function PathSlides({ slides, labels }: { slides: PathSlide[]; labels: PathLabels }) {
  const [i, setI] = useState(0);
  // Until the visitor presses the button, whether it plays follows their device setting (reads as "not reduced" on the server).
  const reduced = useSyncExternalStore(watchReduced, () => window.matchMedia(REDUCED).matches, () => false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = choice ?? !reduced;
  const [onScreen, setOnScreen] = useState(false);
  const [held, setHeld] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // One timer per picture: choosing a dot (or any change of i) restarts the wait instead of cutting it short.
  useEffect(() => {
    if (!playing || !onScreen || held) return;
    const id = setTimeout(() => setI((n) => (n + 1) % slides.length), EVERY);
    return () => clearTimeout(id);
  }, [i, playing, onScreen, held, slides.length]);

  return (
    <div ref={root} role="group" aria-roledescription="carousel" aria-label={labels.region} className="absolute inset-0"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <div className="path-cut absolute inset-0 bg-primary-dark">
        {slides.map((s, n) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={s.id} src={s.src960} srcSet={`${s.src960} 960w, ${s.src} 1920w`} sizes="(min-width: 1024px) 40vw, 100vw" alt={s.caption} aria-hidden={n !== i} width={s.w} height={s.h}
            loading="lazy" decoding="async" data-on={n === i ? "" : undefined} className="path-slide absolute inset-0 h-full w-full object-cover" style={{ objectPosition: s.pos, backgroundColor: s.bg }} />
        ))}
        <span aria-hidden="true" className="path-wash absolute inset-0" />
      </div>

      <p aria-live={playing ? "off" : "polite"} className="pointer-events-none absolute bottom-12 start-5 max-w-[68%] text-sm font-semibold leading-snug text-white [text-shadow:0_1px_12px_rgba(0,0,0,.7)] lg:bottom-7 lg:start-12 lg:max-w-[50%]">{slides[i].caption}</p>

      <div className="absolute end-3 top-3 flex items-center gap-1 rounded-full bg-primary-dark/75 py-1 ps-1 pe-3 backdrop-blur lg:bottom-5 lg:end-5 lg:top-auto">
        <button type="button" aria-label={playing ? labels.pause : labels.play} onClick={() => setChoice(!playing)} className="path-btn grid h-9 w-9 place-items-center rounded-full text-white">
          {playing
            ? <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><rect x="2.5" y="2" width="3" height="10" rx="1" /><rect x="8.5" y="2" width="3" height="10" rx="1" /></svg>
            : <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="currentColor" className="rtl:-scale-x-100"><path d="M3.5 2.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L4.4 1.7a.6.6 0 0 0-.9.5z" /></svg>}
        </button>
        <div role="group" aria-label={labels.choose} className="flex">
          {slides.map((s, n) => (
            <button key={s.id} type="button" aria-label={fill(labels.slideOf, { n: n + 1, total: slides.length })} aria-current={n === i ? "true" : undefined} onClick={() => setI(n)} className="path-dot group grid h-9 w-6 place-items-center">
              <span className="block h-[3px] w-4 rounded-full bg-white/40 transition-[background-color,width] duration-300 group-aria-[current=true]:w-5 group-aria-[current=true]:bg-gold" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
