import { z } from "zod";
import { idSchema } from "@/modules/catalog/schemas";

const optText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const optId = z.preprocess((v) => (v === "" || v == null ? null : v), idSchema.nullable());
const optYear = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(600, "Year looks wrong").max(2200, "Year looks wrong").nullable());

export const RESOURCE_KINDS = ["book", "note", "pdf", "document", "audio", "other"] as const;
export const ACCESS_TIERS = ["free", "premium", "academy"] as const;
export const LICENSE_TYPES = ["original_work", "explicit_permission", "public_domain", "open_license", "commercial_license", "unknown"] as const;

/** Only absolute http(s) links; mirrors the check constraint in migration 13. */
export const officialUrl = z.string().trim().max(500, "Keep the link under 500 characters").optional().transform((v) => v || null)
  .refine((v) => v === null || /^https?:\/\/[^\s/]+[^\s]*$/i.test(v), "Enter a full web address starting with https://");

export const resourceSchema = z.object({
  title: z.string().trim().min(2, "Enter a title").max(300),
  title_ur: optText(300), title_ar: optText(300),
  author: optText(200), publisher: optText(200), edition: optText(100), language: optText(40),
  publication_year: optYear,
  description: optText(5000),
  official_source_url: officialUrl,
  kind: z.enum(RESOURCE_KINDS),
  access_tier: z.enum(ACCESS_TIERS),
  board_id: optId, level_id: optId, subject_id: optId,
});

/**
 * Optional notes about where a book comes from. Nothing here is needed to publish: the old approval status, grant
 * checkboxes and expiry date were removed in migration 30, so the form no longer sends (or changes) them.
 */
export const copyrightSchema = z.object({
  license_type: z.enum(LICENSE_TYPES),
  copyright_owner: optText(300),
  original_source: optText(500),
  publication_year: optYear,
  evidence_reference: optText(1000),
  attribution_text: optText(500),
  restrictions: optText(2000),
});
