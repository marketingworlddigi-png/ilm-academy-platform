import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import type { Storefront } from "./types";

export type StudentBrand = { slug: string; name: string; logo_url: string | null; brand_color: string | null; show_brand: boolean };

/**
 * What a student's pages need to wear the academy's name: its name, logo and colour, and whether the platform's own header and
 * footer are to be hidden (the academy has turned the platform brand off and its plan allows that). Read through the public
 * storefront function so it works for signed-out visitors too; null when the academy cannot be found, so the pages carry on as before.
 */
export const getStudentBrand = cache(async (slug: string): Promise<StudentBrand | null> => {
  const { data, error } = await createPublicClient().rpc("academy_storefront", { p_slug: slug });
  const a = data as Storefront | null;
  if (error || !a) return null;
  return { slug: a.slug, name: a.name, logo_url: a.logo_url, brand_color: a.brand_color, show_brand: a.show_brand !== false };
});
