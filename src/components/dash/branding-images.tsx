"use client";
import { useState } from "react";
import { BrandPreview } from "./brand-preview";
import { ImageCropField, type CropShape } from "./image-crop-field";

/** A logo is shown as a square tile everywhere (header, certificates, page banner), so it is cut square. */
const LOGO_SHAPES: CropShape[] = [{ id: "square", label: "Square", aspect: 1, width: 512 }];

/**
 * The cover fills the top of the academy's public page, so it is cut wide. The standard shape suits pictures that
 * would lose too much when squeezed into a thin banner.
 */
const COVER_SHAPES: CropShape[] = [
  { id: "wide", label: "Wide banner", aspect: 16 / 5, width: 1600 },
  { id: "standard", label: "Standard (16:9)", aspect: 16 / 9, width: 1600 },
];

/**
 * The logo and cover pickers together with the live preview of the page header, so a picture the academy has just cut
 * shows in the preview straight away, before anything is saved.
 */
export function BrandingImages({ name, tagline, logoUrl, coverUrl, brand, accent }: {
  name: string; tagline: string; logoUrl: string | null; coverUrl: string | null; brand: string | null; accent: string | null;
}) {
  const [logo, setLogo] = useState(logoUrl);
  const [cover, setCover] = useState(coverUrl);
  return (
    <>
      <div className="grid gap-8 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <ImageCropField kind="logo" label="Logo" noun="logo" shapes={LOGO_SHAPES} currentUrl={logoUrl} onPreview={setLogo}
          hint="Cut square. Saved at 512 by 512 pixels, with a see-through background kept." />
        <ImageCropField kind="cover" label="Cover picture" noun="cover picture" shapes={COVER_SHAPES} currentUrl={coverUrl} onPreview={setCover}
          hint="The wide banner sits behind the top of your page. On phones the sides are trimmed, so keep the important part in the middle." />
      </div>
      <div className="mt-6 border-t border-line pt-5">
        <BrandPreview name={name} tagline={tagline} logoUrl={logo} coverUrl={cover} brand={brand} accent={accent} />
      </div>
    </>
  );
}
