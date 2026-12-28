/* The photographs are served as-is, so a plain <img> is the intended way to show them. */
/* eslint-disable @next/next/no-img-element */
import { GUIDE_PHOTOS, type GuidePhotoKey } from "@/content/academy/guide-photos";

// The pictures that go with the guides. Same look as the other photographs on the site (rounded frame, soft shadow), but they come from
// their own set, so a guide never shows a picture that a course page already uses. The words beside a picture carry the meaning, so the
// picture itself is decorative; the frame adds a line for screen readers saying what it shows.

const src = (file: string, size: "960" | "large") => `/images/guides/${file}-${size}.webp`;

/** A guide's photograph as a plain filled box (the caller sets its size and any rounding). Used on the cards. */
export function GuidePhotoFill({ photo, className = "" }: { photo: GuidePhotoKey; className?: string }) {
  const p = GUIDE_PHOTOS[photo];
  return (
    <span aria-hidden="true" className={`relative block overflow-hidden ${className}`} style={{ backgroundColor: p.bg }}>
      <img
        src={src(p.file, "960")} srcSet={`${src(p.file, "960")} 960w, ${src(p.file, "large")} ${p.w}w`}
        sizes="(min-width: 1024px) 34vw, (min-width: 640px) 50vw, 100vw" width={p.w} height={p.h} alt="" loading="lazy" decoding="async"
        className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: p.pos }} />
    </span>
  );
}

/** A guide's photograph in a rounded frame, with a line under it that screen readers say aloud. Used at the top of a guide. */
export function GuidePhotoFrame({ photo, aspect = "aspect-[16/9]", className = "" }: { photo: GuidePhotoKey; aspect?: string; className?: string }) {
  const p = GUIDE_PHOTOS[photo];
  return (
    <figure className={className}>
      <div className={`relative isolate overflow-hidden rounded-3xl bg-line shadow-[0_34px_60px_-36px_rgba(8,50,63,.7)] ring-1 ring-line ${aspect}`} style={{ backgroundColor: p.bg }}>
        <img
          src={src(p.file, "960")} srcSet={`${src(p.file, "960")} 960w, ${src(p.file, "large")} ${p.w}w`}
          sizes="(min-width: 1024px) 44rem, 100vw" width={p.w} height={p.h} alt="" decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover" style={{ objectPosition: p.pos }} />
        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_top,rgba(4,26,34,0.4),transparent_50%)]" />
      </div>
      <figcaption className="sr-only">Photograph: {p.caption}.</figcaption>
    </figure>
  );
}
