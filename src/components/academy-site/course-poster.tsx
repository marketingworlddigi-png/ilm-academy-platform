/* The poster photographs are served as-is, so a plain <img> is the intended way to show them. */
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { CSSProperties } from "react";
import { PHOTOS } from "@/content/banners";
import { GROUP_TONE, cardLine, posterOf } from "@/content/academy/posters";
import type { Course } from "@/content/academy/courses";
import { LESSON_MINUTES } from "@/content/academy/fees";
import { AudienceTags } from "./blocks";

/** Title size in container-width units, stepped down as the name gets longer so every title fits the poster in at most three lines. */
const titleSize = (n: number) => (n <= 10 ? 14 : n <= 16 ? 11.5 : n <= 22 ? 9.5 : 8);

/**
 * The poster for one course: live text over a credited photograph (a toned photo, a gold lattice, the Arabic word for the subject as a
 * large watermark, the title and a gold "Course" tag). It uses the same .pthumb styles the platform's course cards use. Decorative,
 * because the card beside it carries the real heading, so it is hidden from assistive technology.
 */
function Poster({ c, eager }: { c: Course; eager: boolean }) {
  const poster = posterOf(c);
  const photo = PHOTOS[poster.photo];
  const tone = GROUP_TONE[c.group];
  return (
    <div aria-hidden="true" className="pthumb" style={{ "--p1": tone.mid, "--p2": tone.deep, "--k": titleSize(c.name.length), backgroundColor: photo.bg } as CSSProperties}>
      {/* Artwork drawn for the site is lettering of its own, so the card, which draws the Arabic word itself, shows only the toned background. */}
      {!("own" in photo) && <img src={`/images/banners/${photo.slug}-960.webp`} alt="" width={photo.w} height={photo.h} loading={eager ? "eager" : "lazy"} decoding="async" className="pthumb-photo" style={{ objectPosition: poster.pos }} />}
      <span className="pthumb-wash" />
      <span className="pthumb-lattice" />
      {c.ar && <span lang="ar" dir="rtl" className="pthumb-ar arabic-title">{c.ar}</span>}
      <span className="pthumb-body">
        <span className="pthumb-title">{c.name}</span>
        <span className="pthumb-tag">Course</span>
      </span>
    </div>
  );
}

/** One course card: the poster, the name, one line about it, who it is for, and a button. The whole card is one link. The level a course starts at is on its own page. */
export function CoursePosterCard({ c, eager = false }: { c: Course; eager?: boolean }) {
  return (
    <article className="pcard group relative flex h-full flex-col overflow-hidden rounded-[14px] border border-line bg-sheet text-ink">
      <Poster c={c} eager={eager} />
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-[1.35rem] leading-tight">
          <Link href={`/courses/${c.slug}`} className="outline-offset-4 after:absolute after:inset-0 after:content-['']">{c.name}</Link>
        </h3>
        <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted">{cardLine(c)}</p>
        <AudienceTags who={c.who} minutes={LESSON_MINUTES} className="mt-3 border-t border-line pt-3" />
        <span aria-hidden="true" className="pcard-btn mt-4 inline-flex w-fit items-center gap-2.5 rounded-full bg-primary-dark py-1.5 ps-4 pe-1.5 text-sm font-semibold text-white">
          View course
          <span className="pcard-btn-dot grid h-7 w-7 place-items-center rounded-full bg-gold text-ink">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6h8M6.5 2.5L10 6l-3.5 3.5" /></svg>
          </span>
        </span>
      </div>
    </article>
  );
}
