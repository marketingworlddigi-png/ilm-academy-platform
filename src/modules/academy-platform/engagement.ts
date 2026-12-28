import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { call } from "./data";
import type { EnquiryRow, MyReviewState, PublicReviews, ReviewRow } from "./engagement-labels";

// Enquiries and reviews (migration 42). Each read is a function that checks who is asking; a null means migration 42 has not been run yet.

/** The academy's questions, waiting ones first, oldest first (staff with the admissions scope). */
export const getEnquiryInbox = cache((academyId: string) => call<EnquiryRow[]>("enquiry_inbox", { p_academy: academyId, p_limit: 200 }));

/** Every review of the academy, hidden ones included (owner and full administrators). */
export const getReviewInbox = cache((academyId: string) => call<ReviewRow[]>("review_inbox", { p_academy: academyId, p_limit: 200 }));

/** The signed-in student's own review state. The outer null means the database update is missing; the inner null means not an active student here. */
export const getMyReviewState = cache(async (academyId: string): Promise<{ state: MyReviewState | null } | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_review_state", { p_academy: academyId });
  if (error) return null;
  return { state: (data as MyReviewState | null) ?? null };
});

/**
 * The reviews an academy's public page shows. Read without a session so the page can be cached. Null when the database update is missing,
 * which the page also uses to know the question form cannot work yet; an academy with no reviews returns a count of 0.
 */
export async function getPublicReviews(slug: string): Promise<PublicReviews | null> {
  const { data, error } = await createPublicClient().rpc("public_reviews", { p_slug: slug, p_limit: 12 });
  if (error || !data || typeof data !== "object") return null;
  const r = data as PublicReviews;
  return { ...r, average: r.average == null ? null : Number(r.average) };
}
