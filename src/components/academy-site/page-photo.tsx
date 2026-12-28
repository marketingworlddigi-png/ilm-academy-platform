/* The photographs are served as-is, so a plain <img> is the intended way to lay one behind a header. */
/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from "react";
import { pagePhoto } from "@/content/academy/posters";
import { PHOTOS, type PhotoKey } from "@/content/banners";

const FADE: CSSProperties = {
  // The picture is strongest on the right and melts into the header colour on the left, so the title stays easy to read.
  maskImage: "linear-gradient(to left, #000 8%, rgba(0,0,0,0.55) 45%, transparent 85%)",
  WebkitMaskImage: "linear-gradient(to left, #000 8%, rgba(0,0,0,0.55) 45%, transparent 85%)",
};

/** A credited photograph behind an inner page's header. Decorative: the words say everything, and the credits page names the photographer. */
export function PageBackdrop({ path, photo }: { path: string; photo?: { photo: PhotoKey; pos: string } }) {
  const { key, pos } = pagePhoto(path, photo);
  const p = PHOTOS[key];
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 block overflow-hidden">
      <img
        src={`/images/banners/${p.slug}-960.webp`}
        srcSet={`/images/banners/${p.slug}-960.webp 960w, /images/banners/${p.slug}-1920.webp ${p.w}w`}
        sizes="(min-width: 1024px) 70vw, 100vw"
        width={p.w}
        height={p.h}
        alt=""
        decoding="async"
        className="absolute inset-y-0 right-0 h-full w-full object-cover opacity-30 sm:w-[78%] sm:opacity-45"
        style={{ objectPosition: pos, backgroundColor: p.bg, ...FADE }}
      />
    </span>
  );
}
