// What an academy can change on its certificates, and the small pure helpers the printed sheet uses.
// Nothing here talks to the database or the server, so it is easy to test. The database checks every value again.

import { z } from "zod";
import type { Locale } from "@/lib/i18n/config";

export const CERTIFICATE_LAYOUTS = ["classic", "formal", "minimal"] as const;
export type CertificateLayout = (typeof CERTIFICATE_LAYOUTS)[number];

export const LAYOUT_LABEL: Record<CertificateLayout, { name: string; text: string }> = {
  classic: { name: "Classic", text: "A framed page with everything centred. The usual look of a certificate." },
  formal: { name: "Formal", text: "A coloured band down one side holds your logo and seal. The wording sits beside it." },
  minimal: { name: "Minimal", text: "Plain and airy, with the wording on one side. Uses little ink when printed." },
};

export type CertificateDesign = {
  layout: CertificateLayout;
  /** null = the language the student is reading the site in. */
  language: Locale | null;
  heading: string | null;
  statement: string | null;
  signer_name: string | null;
  signer_title: string | null;
  signature_url: string | null;
  second_signer_name: string | null;
  second_signer_title: string | null;
  second_signature_url: string | null;
  seal_url: string | null;
  show_seal: boolean;
  footer_note: string | null;
};

export const DEFAULT_DESIGN: CertificateDesign = {
  layout: "classic", language: null, heading: null, statement: null,
  signer_name: null, signer_title: null, signature_url: null,
  second_signer_name: null, second_signer_title: null, second_signature_url: null,
  seal_url: null, show_seal: true, footer_note: null,
};

/** One certificate as the print page needs it: the printed facts, the academy's look and its design. */
export type PrintableCertificate = {
  code: string; name: string; course: string; academy: string; issued_at: string;
  academy_slug: string | null; logo_url: string | null; brand_color: string | null; accent_color: string | null;
  city: string | null; hide_platform_brand: boolean;
  design: CertificateDesign;
};

// ------------------------------------------------------------------ the form

const text = (min: number, max: number, what: string) =>
  z.string().trim().max(max, `${what} can be up to ${max} characters`).optional().transform((v) => (v ? v : null))
    .refine((v) => v === null || v.length >= min, `${what} must be at least ${min} characters`);

export const certificateDesignSchema = z.object({
  layout: z.enum(CERTIFICATE_LAYOUTS, { error: "Choose one of the three layouts" }),
  language: z.enum(["", "en-pk", "ur-pk", "ar"], { error: "Choose English, Urdu or Arabic" }).optional().transform((v) => (v ? v : null)),
  heading: text(3, 80, "The heading"),
  statement: text(3, 300, "The wording under the name"),
  signer_name: text(2, 80, "The first signer's name"),
  signer_title: text(2, 80, "The first signer's title"),
  second_signer_name: text(2, 80, "The second signer's name"),
  second_signer_title: text(2, 80, "The second signer's title"),
  footer_note: text(3, 200, "The line at the bottom"),
  show_seal: z.string().optional().transform((v) => v === "on"),
}).refine((v) => !v.second_signer_name || !!v.signer_name, { message: "Add the first signer before a second one", path: ["second_signer_name"] });

export type CertificateDesignInput = z.infer<typeof certificateDesignSchema>;

// ------------------------------------------------------------------ colour

/** A colour from the database, or the fallback when it is missing or not a plain six-digit hex colour (it is written into a style). */
export function safeHex(value: string | null | undefined, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim()) ? value.trim() : fallback;
}

/** White or near-black, whichever reads better on this background (WCAG relative luminance). Anything that is not a hex colour counts as dark. */
export function readableOn(background: string): "#ffffff" | "#14192b" {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(background.trim());
  if (!m) return "#ffffff";
  const lin = (hex: string) => {
    const c = parseInt(hex, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
  return lum > 0.4 ? "#14192b" : "#ffffff";
}
