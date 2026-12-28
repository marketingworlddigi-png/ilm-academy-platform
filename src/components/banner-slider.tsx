"use client";
/* The site serves images as-is (images.unoptimized), so plain <img> with srcSet is the intended way to show these photos. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useId, useRef, type CSSProperties, type ReactNode } from "react";
import { Arrow } from "@/lib/i18n/rich";
import { useSlideshow } from "./use-slideshow";

export type BannerSlide = {
  id: string;
  tab: string;
  title: ReactNode;
  text: string;
  cta: { label: string; href: string };
  photo: { src: string; src960: string; w: number; h: number; bg: string; pos: string; win: string };
};
export type BannerLabels = { choose: string; slideOf: string };

/** How long each slide stays, in milliseconds. The progress bar in the rail is a CSS animation of this length and ends the slide. */
const DURATION = 7500;
const idx = (n: number) => String(n).padStart(2, "0");

const ARCH = "M0 100V44C0 22 38 11 50 0C62 11 100 22 100 44V100";

export function BannerSlider({ slides, label, labels, size }: { slides: BannerSlide[]; label: string; labels: BannerLabels; size: "wide" | "compact" }) {
  const n = slides.length;
  const uid = useId().replace(/:/g, "");
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const { root, active, activeRef, playing, go, step, keyDown, rootHandlers, stageHandlers, attrs, stateOf } = useSlideshow<HTMLElement>(n);
  const slideOf = (i: number) => labels.slideOf.replace("{n}", String(i + 1)).replace("{total}", String(n));

  return (
    <section
      ref={root}
      className="bn"
      aria-roledescription="carousel"
      aria-label={label}
      data-size={size}
      {...attrs}
      style={{ "--bn-dur": `${DURATION}ms`, "--n": n } as CSSProperties}
      onKeyDown={(e) => keyDown(e, (i) => tabs.current[i]?.focus())}
      {...rootHandlers}
    >
      <div className="bn-stage" aria-live={playing ? "off" : "polite"} {...stageHandlers}>
        {slides.map((s, i) => {
          const isActive = i === active;
          const state = stateOf(i);
          const p = s.photo;
          const srcSet = `${p.src960} 960w, ${p.src} ${p.w}w`;
          return (
            <div
              key={s.id}
              id={`${uid}-s${i}`}
              role="tabpanel"
              aria-roledescription="slide"
              aria-labelledby={`${uid}-t${i}`}
              aria-hidden={!isActive}
              inert={!isActive}
              data-state={state}
              className="bn-slide"
              style={{ "--bg": p.bg } as CSSProperties}
            >
              <div className="bn-bg" aria-hidden="true">
                <img className="bn-photo" src={p.src} srcSet={srcSet} sizes="100vw" width={p.w} height={p.h} alt="" loading="lazy" decoding="async" style={{ objectPosition: p.pos }} />
              </div>
              <div className="bn-scrim" aria-hidden="true" />

              <div className="bn-inner">
                <div className="bn-copy">
                  <p className="bn-count" style={{ "--i": 0 } as CSSProperties}><b>{idx(i + 1)}</b><span aria-hidden="true">/ {idx(n)}</span></p>
                  <p className="bn-eyebrow" style={{ "--i": 1 } as CSSProperties}>{s.tab}</p>
                  <h2 className="bn-title font-display" style={{ "--i": 2 } as CSSProperties}>{s.title}</h2>
                  <p className="bn-text" style={{ "--i": 3 } as CSSProperties}>{s.text}</p>
                  <div className="bn-actions" style={{ "--i": 4 } as CSSProperties}>
                    <Link href={s.cta.href} className="bn-cta">{s.cta.label}<Arrow /></Link>
                  </div>
                </div>

                <figure className="bn-arch" aria-hidden="true" style={{ "--i": 3 } as CSSProperties}>
                  <svg className="bn-arch-line bn-arch-line--out" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={ARCH} /></svg>
                  <div className="bn-arch-clip">
                    <img className="bn-arch-img" src={p.src} srcSet={srcSet} sizes="100vw" width={p.w} height={p.h} alt="" loading="lazy" decoding="async" style={{ objectPosition: p.win }} />
                  </div>
                  <svg className="bn-arch-line" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={ARCH} /></svg>
                </figure>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bn-rail">
        <div className="bn-rail-in">
          <div className="bn-tabs" role="tablist" aria-label={labels.choose}>
            {slides.map((s, i) => (
              <button
                key={s.id}
                ref={(el) => { tabs.current[i] = el; }}
                id={`${uid}-t${i}`}
                type="button"
                role="tab"
                aria-selected={i === active}
                aria-controls={`${uid}-s${i}`}
                aria-label={`${slideOf(i)}: ${s.tab}`}
                tabIndex={i === active ? 0 : -1}
                data-done={i < active ? "" : undefined}
                className="bn-tab"
                onClick={() => go(i)}
              >
                <span className="bn-tab-label" aria-hidden="true"><b>{idx(i + 1)}</b>{s.tab}</span>
                <span className="bn-bar" aria-hidden="true">
                  <span className="bn-fill" onAnimationEnd={(e) => { if (e.animationName === "bn-fill" && i === activeRef.current) step(1); }} />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
