"use client";
/* The site serves images as-is (images.unoptimized), so plain <img> with srcSet is the intended way to show these photos. */
/* eslint-disable @next/next/no-img-element */
import { useId, useRef, type CSSProperties } from "react";
import { useSlideshow } from "./use-slideshow";

export type HeroSlide = { id: string; src: string; src960: string; w: number; h: number; bg: string; win: string; caption: string };
export type HeroLabels = { choose: string; slideOf: string };

/** How long each photograph stays, in milliseconds. The timer is the progress segment under the arch: a CSS animation of this length whose end moves on. */
const DURATION = 6500;
const idx = (n: number) => String(n).padStart(2, "0");

/** A pointed arch in a 100 x 100 box that is stretched to the frame, so one path serves any size. */
const ARCH = "M0 100V44C0 22 38 11 50 0C62 11 100 22 100 44V100";

/**
 * The home page hero's picture: photographs of madrasa architecture and manuscripts seen through a tall pointed arch, with a
 * caption and a timer built from one segment per photograph; each segment is also the button for that photograph, and the arrow keys and a
 * swipe move between them. It holds still while hovered or focused with the keyboard. The photographs are decorative; what a screen
 * reader gets is the caption of the current slide. Their credits are on the /photo-credits page, not on the picture.
 *
 * showCaptions={false} leaves the written caption out of the layout (the academy home does this) but keeps it for screen readers: it is
 * the hidden text for the current slide and the name of each timer segment.
 */
export function HeroSlider({ slides, label, labels, showCaptions = true }: { slides: HeroSlide[]; label: string; labels: HeroLabels; showCaptions?: boolean }) {
  const n = slides.length;
  const uid = useId().replace(/:/g, "");
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const { root, active, activeRef, playing, go, step, keyDown, rootHandlers, stageHandlers, attrs, stateOf } = useSlideshow<HTMLElement>(n);
  const slideOf = (i: number) => labels.slideOf.replace("{n}", String(i + 1)).replace("{total}", String(n));

  return (
    <section
      ref={root}
      className="hs"
      aria-roledescription="carousel"
      aria-label={label}
      {...attrs}
      style={{ "--hs-dur": `${DURATION}ms`, "--n": n } as CSSProperties}
      onKeyDown={(e) => keyDown(e, (i) => tabs.current[i]?.focus())}
      {...rootHandlers}
    >
      <div className="hs-frame">
        <svg className="hs-line hs-line--out" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={ARCH} /></svg>
        <svg className="hs-line hs-comet" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="t3" d={ARCH} pathLength={100} />
          <path className="t2" d={ARCH} pathLength={100} />
          <path className="t1" d={ARCH} pathLength={100} />
        </svg>
        <div className="hs-clip" aria-live={playing ? "off" : "polite"} {...stageHandlers}>
          {slides.map((s, i) => {
            const isActive = i === active;
            return (
              <div
                key={s.id}
                id={`${uid}-s${i}`}
                role="tabpanel"
                aria-roledescription="slide"
                aria-labelledby={`${uid}-t${i}`}
                aria-hidden={!isActive}
                inert={!isActive}
                data-state={stateOf(i)}
                className="hs-slide"
                style={{ "--bg": s.bg } as CSSProperties}
              >
                <img
                  className="hs-img"
                  src={s.src}
                  srcSet={`${s.src960} 960w, ${s.src} ${s.w}w`}
                  sizes="(min-width: 1024px) 31rem, 92vw"
                  width={s.w}
                  height={s.h}
                  alt=""
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  decoding="async"
                  style={{ objectPosition: s.win }}
                />
              </div>
            );
          })}
          <span className="hs-shade" aria-hidden="true" />
        </div>
        <svg className="hs-line" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={ARCH} /></svg>
      </div>

      <div className="hs-meta">
        <div className="hs-tabs" role="tablist" aria-label={labels.choose}>
          {slides.map((s, i) => (
            <button
              key={s.id}
              ref={(el) => { tabs.current[i] = el; }}
              id={`${uid}-t${i}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-controls={`${uid}-s${i}`}
              aria-label={`${slideOf(i)}: ${s.caption}`}
              tabIndex={i === active ? 0 : -1}
              data-done={i < active ? "" : undefined}
              className="hs-tab"
              onClick={() => go(i)}
            >
              <span className="hs-bar" aria-hidden="true">
                <span className="hs-fill" onAnimationEnd={(e) => { if (e.animationName === "hs-fill" && i === activeRef.current) step(1); }} />
              </span>
            </button>
          ))}
        </div>

        {showCaptions ? (
          <div className="hs-row">
            <div className="hs-caps">
              {slides.map((s, i) => (
                <p key={s.id} className="hs-cap" data-state={stateOf(i)} inert={i !== active}><b>{idx(i + 1)}</b>{s.caption}</p>
              ))}
            </div>
          </div>
        ) : (
          <p className="sr-only">{slides[active]?.caption}</p>
        )}
      </div>
    </section>
  );
}
