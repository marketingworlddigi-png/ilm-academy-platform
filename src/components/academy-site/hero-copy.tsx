"use client";
import { Fragment, type CSSProperties } from "react";
import { useSlideshow } from "@/components/use-slideshow";
import type { HeroLine } from "@/content/academy/hero-copy";

/**
 * The words in the home page hero: a title and a short description that give way to the next one, so one first screen can speak to a
 * parent, an adult learner, a sister and a new Muslim in turn. The first line is the page's real heading and quick answer; it is what shows
 * with scripts off, with reduced motion, and to a screen reader. The other lines are the same kind of text for other visitors, kept out of
 * the reading order until they are the one on show.
 *
 * Every line is in the page from the start and sits in one grid cell, so the block is as tall as its tallest line and nothing below it moves
 * when the line changes. A line leaves by fading up, and the next one arrives word by word with its description a moment after.
 *
 * There are no controls on the page. The timer is an invisible element whose CSS animation lasts as long as the line on show and whose end
 * moves on (see use-slideshow); it holds still while the block is hovered, off screen or in a hidden tab, and it never runs for a visitor who
 * has asked for reduced motion.
 */
export function HeroCopy({ lines }: { lines: HeroLine[] }) {
  const n = lines.length;
  const { root, active, step, rootHandlers, stageHandlers, attrs, stateOf } = useSlideshow<HTMLDivElement>(n);

  return (
    <div ref={root} className="hc rise" {...attrs} {...rootHandlers} style={{ "--i": 1 } as CSSProperties}>
      <div className="hc-stage" {...stageHandlers}>
        {lines.map((l, i) => {
          const state = stateOf(i);
          const Title = i === 0 ? "h1" : "p";
          return (
            <div key={l.id} className="hc-slide" data-state={state} aria-hidden={i !== 0 && state !== "active" ? true : undefined}>
              <Title className="hc-title font-display mt-4 text-balance text-4xl leading-[1.06] sm:text-5xl lg:text-[3.5rem]">
                {l.title.split(" ").map((w, k) => (
                  <Fragment key={k}>
                    {k > 0 ? " " : null}
                    <span className="hc-w" style={{ "--w": k } as CSSProperties}>{w}</span>
                  </Fragment>
                ))}
              </Title>
              <p className={`hc-text mt-4 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg${i === 0 ? " quick-answer" : ""}`}>{l.text}</p>
            </div>
          );
        })}
      </div>
      <span
        key={active}
        aria-hidden="true"
        className="hc-clock"
        style={{ "--hc-dur": `${lines[active].ms}ms` } as CSSProperties}
        onAnimationEnd={(e) => { if (e.animationName === "hc-tick") step(1); }}
      />
    </div>
  );
}
