"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { downloadAction, readAction } from "@/modules/library/read-action";

type Props = {
  resourceId: string; accessTier: string; allowOnlineView: boolean; allowDownload: boolean; hasFile: boolean;
  readHref: string; downloadHref: string; pricingHref?: string;
  labels: { read: string; download: string; academy: string; premium: string; plans: string };
};

/**
 * The book page itself is public and cached, so the per-visitor part runs in the browser: for non-free books it asks the
 * database (can_access_resource) whether this signed-in user may view and may download. The reader and the download page
 * re-check on the server regardless, and the database is the only thing that actually decides.
 */
export function ReadAction({ resourceId, accessTier, allowOnlineView, allowDownload, hasFile, readHref, downloadHref, pricingHref, labels }: Props) {
  const canOfferDownload = allowDownload && hasFile;
  const needsCheck = (allowOnlineView || canOfferDownload) && accessTier !== "free";
  const [access, setAccess] = useState<{ view: boolean | null; download: boolean | null }>({ view: null, download: null });
  const [checked, setChecked] = useState(!needsCheck);

  useEffect(() => {
    if (!needsCheck) return;
    let live = true;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      const can = async (purpose: "view" | "download") =>
        data.user ? (await supabase.rpc("can_access_resource", { p_resource: resourceId, p_purpose: purpose })).data === true : false;
      const [view, download] = await Promise.all([allowOnlineView ? can("view") : false, canOfferDownload ? can("download") : false]);
      if (live) { setAccess({ view, download }); setChecked(true); }
    })();
    return () => { live = false; };
  }, [needsCheck, resourceId, allowOnlineView, canOfferDownload]);

  if (!checked) return <p className="mt-6 h-10" aria-hidden="true" />;
  const read = readAction({ accessTier, allowOnlineView, canView: access.view });
  const download = downloadAction({ accessTier, hasFile, allowDownload, canDownload: access.download });

  if (read === "read" || download === "download") {
    return (
      <p className="mt-6 flex flex-wrap items-center gap-3">
        {/* The transparent border keeps this button the same height as the bordered Download button beside it. */}
        {read === "read" && <Link className="btn btn-primary border border-transparent" href={readHref}>{labels.read}</Link>}
        {/* A plain anchor on purpose: the route answers with a file, so the browser must navigate to it, not the client router. */}
        {download === "download" && (
          <a className={`btn ${read === "read" ? "btn-ghost" : "btn-primary"}`} href={downloadHref}>
            <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 16h12" />
            </svg>
            {labels.download}
          </a>
        )}
      </p>
    );
  }
  if (read === "premium" || download === "premium") {
    return (
      <p className="mt-6">
        <span className="inline-block rounded-full border border-brand px-3 py-1 text-sm font-semibold text-brand">
          {accessTier === "academy" ? labels.academy : labels.premium}
        </span>
        {accessTier !== "academy" && pricingHref && <Link className="ms-3 text-sm font-semibold text-brand underline" href={pricingHref}>{labels.plans}</Link>}
      </p>
    );
  }
  return null;
}
