import "server-only";
import { createPublicClient } from "@/lib/supabase/public";
import { isMissingMigration } from "./errors";
import { DEFAULT_DESIGN, safeHex, type CertificateDesign, type PrintableCertificate } from "./certificate-design";

type Raw = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const hexOrNull = (v: unknown): string | null => safeHex(typeof v === "string" ? v : null, "") || null;

function toDesign(raw: unknown): CertificateDesign {
  const d = (raw && typeof raw === "object" ? raw : {}) as Raw;
  const layout = d.layout === "formal" || d.layout === "minimal" ? d.layout : "classic";
  const language = d.language === "en-pk" || d.language === "ur-pk" || d.language === "ar" ? d.language : null;
  return {
    ...DEFAULT_DESIGN, layout, language,
    heading: str(d.heading), statement: str(d.statement),
    signer_name: str(d.signer_name), signer_title: str(d.signer_title), signature_url: str(d.signature_url),
    second_signer_name: str(d.second_signer_name), second_signer_title: str(d.second_signer_title), second_signature_url: str(d.second_signature_url),
    seal_url: str(d.seal_url), show_seal: d.show_seal !== false, footer_note: str(d.footer_note),
  };
}

/**
 * The certificate behind a code, ready to print, or null when the code is unknown or the certificate was withdrawn.
 * Before migration 35 there is no design and no academy look, so the older public check is used and the sheet falls back to the platform colours.
 */
export async function getPrintableCertificate(code: string): Promise<PrintableCertificate | null> {
  const db = createPublicClient();
  const { data, error } = await db.rpc("certificate_print", { p_code: code });
  if (error && isMissingMigration(error)) {
    const { data: basic } = await db.rpc("verify_certificate", { p_code: code });
    const b = basic as Raw | null;
    if (!b) return null;
    return {
      code: String(b.code), name: String(b.name), course: String(b.course), academy: String(b.academy), issued_at: String(b.issued_at),
      academy_slug: null, logo_url: null, brand_color: null, accent_color: null, city: null, hide_platform_brand: false, design: DEFAULT_DESIGN,
    };
  }
  const c = data as Raw | null;
  if (error || !c) return null;
  return {
    code: String(c.code), name: String(c.name), course: String(c.course), academy: String(c.academy), issued_at: String(c.issued_at),
    academy_slug: str(c.academy_slug), logo_url: str(c.logo_url),
    brand_color: hexOrNull(c.brand_color), accent_color: hexOrNull(c.accent_color),
    city: str(c.city), hide_platform_brand: c.hide_platform_brand === true, design: toDesign(c.design),
  };
}
