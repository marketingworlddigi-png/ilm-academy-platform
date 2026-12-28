import { notFound } from "next/navigation";

/**
 * Catches every address that no page owns, so a mistyped or old link gets the branded 404 inside the site's own header and
 * footer (see not-found.tsx) instead of the bare framework page. It is the last route tried: every real page wins over it.
 * The 404 status and the noindex header come from the framework and from the middleware.
 */
export default function UnknownPage() {
  notFound();
}
