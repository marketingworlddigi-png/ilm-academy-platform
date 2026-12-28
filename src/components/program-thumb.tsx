/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";
import { PHOTOS } from "@/content/banners";
import { CATEGORIES, type Program } from "@/content/programs";

/** Title size in container-width units, stepped down as the name gets longer so every title fits the poster in at most three lines. */
const titleSize = (n: number) => (n <= 10 ? 14 : n <= 16 ? 11.5 : n <= 22 ? 9.5 : 8);

/**
 * The poster for one course topic. Built from live text over a credited photograph rather than a flattened image, so the title is
 * crisp at any size and is set in the visitor's own language: a duotone photo, a gold lattice, the Arabic name of the subject as a
 * large watermark, the title in bold capitals, and a gold "Course" tag. There is deliberately no inner border: a hairline frame close to
 * the edge made the photo look cut out and sliced, so the poster runs edge to edge as one piece. Decorative (the card carries
 * the real heading), so it is hidden from assistive technology.
 */
export function ProgramThumb({ p, name, tag, eager = false, className = "" }: { p: Program; name: string; tag: string; eager?: boolean; className?: string }) {
  const ph = PHOTOS[p.photo];
  const c = CATEGORIES[p.cat];
  return (
    <div aria-hidden="true" className={`pthumb ${className}`} style={{ "--p1": c.mid, "--p2": c.deep, "--k": titleSize(name.length), backgroundColor: ph.bg } as CSSProperties}>
      <img src={`/images/banners/${ph.slug}-960.webp`} alt="" width={ph.w} height={ph.h} loading={eager ? "eager" : "lazy"} decoding="async" className="pthumb-photo" style={{ objectPosition: p.pos }} />
      <span className="pthumb-wash" />
      <span className="pthumb-lattice" />
      <span lang="ar" dir="rtl" className="pthumb-ar arabic-title">{p.ar}</span>
      <span className="pthumb-body">
        <span className="pthumb-title">{name}</span>
        <span className="pthumb-tag">{tag}</span>
      </span>
    </div>
  );
}
