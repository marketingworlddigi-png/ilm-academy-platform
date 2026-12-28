import { notFound } from "next/navigation";

/**
 * Where switched-off pages are sent by the middleware in academy mode (see site-routes.ts). It answers with a real 404 so the
 * original address looks, to people and to search engines, like a page that was never there.
 */
export const dynamic = "force-static";

export default function NotHere() {
  notFound();
}
