/**
 * Which "How to use" clip belongs to which dashboard page. Kept apart from the clips themselves so the little link shown on every
 * dashboard page does not pull the whole guide into the page's code.
 *
 * Keys are the part of the address after /academy/{slug}. An exact key wins; otherwise the longest key ending in "/" that the address
 * starts with is used, so a batch page (/classes/{id}) finds the "classes-run" clip and a student's own page finds "students-add".
 */
const EXACT: Record<string, string> = {
  "": "overview",
  "/insights": "insights",
  "/notifications": "notifications",
  "/students": "students-add",
  "/students/new": "students-add",
  "/students/import": "students-import",
  "/parents": "parents",
  "/admissions": "admissions",
  "/enquiries": "requests",
  "/announcements": "announcements",
  "/classes": "classes-batch",
  "/reports": "reports",
  "/hifz": "hifz",
  "/recitations": "recitations",
  "/library": "library",
  "/certificates": "certificates",
  "/fees": "fees-payment",
  "/fees/charge": "fees-charge",
  "/fees/payments": "fees-payment",
  "/fees/online": "fees-online",
  "/fees/coupons": "fees-coupons",
  "/fees/reports": "fees-reports",
  "/fees/settings": "fees-settings",
  "/courses": "courses",
  "/teachers": "team",
  "/reviews": "reviews",
  "/branding": "branding",
  "/share": "share",
  "/domain": "domain",
  "/settings": "settings",
};

const UNDER: [string, string][] = [
  ["/classes/", "classes-run"],
  ["/reports/", "reports"],
  ["/hifz/", "hifz"],
  ["/certificates/", "certificates"],
  ["/library/", "library"],
  ["/courses/", "courses"],
  ["/students/", "students-add"],
];

/** Every clip the dashboard pages can point to (the guide page's own tests check each one exists). */
export const GUIDE_ROUTE_TOPICS: string[] = [...new Set([...Object.values(EXACT), ...UNDER.map(([, id]) => id)])];

/** The clip for a page, or null when the page has none (the guide itself, billing, an unknown address). `rest` is the address after /academy/{slug}. */
export function guideTopicFor(rest: string): string | null {
  const path = rest.length > 1 ? rest.replace(/\/+$/, "") : "";
  if (path in EXACT) return EXACT[path];
  for (const [prefix, id] of UNDER) if (path.startsWith(prefix)) return id;
  return null;
}

/** Splits a full address into the academy's own base and the part after it: "/en-pk/academy/al-hikma/fees" -> ["/en-pk/academy/al-hikma", "/fees"]. */
export function splitAcademyPath(pathname: string): [string, string] | null {
  const m = /^(.*?\/academy\/[^/]+)(\/.*)?$/.exec(pathname);
  return m ? [m[1], m[2] ?? ""] : null;
}
