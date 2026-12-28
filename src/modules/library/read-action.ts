export type ReadActionInput = {
  accessTier: string;
  /** The copyright holder permits reading in the browser (from public_resource_info). */
  allowOnlineView: boolean;
  /** Result of can_access_resource(id, 'view') for the signed-in user; null when signed out or not yet known. */
  canView: boolean | null;
};

/**
 * What the book page offers next to the details.
 * - "read": show the Read online button.
 * - "premium": reading is allowed by the rights holder but this visitor does not have access (show a badge).
 * - "none": nothing, because online reading is not permitted at all.
 * Free books show the button to everyone (the reader asks for sign-in); other tiers need the database to say yes.
 */
export function readAction({ accessTier, allowOnlineView, canView }: ReadActionInput): "read" | "premium" | "none" {
  if (!allowOnlineView) return "none";
  if (accessTier === "free") return "read";
  return canView === true ? "read" : "premium";
}

export type DownloadActionInput = {
  accessTier: string;
  /** The book has a stored file at all (a listing that only links to the publisher's site has nothing to download). */
  hasFile: boolean;
  /** The copyright holder permits downloading (from public_resource_info). */
  allowDownload: boolean;
  /** Result of can_access_resource(id, 'download') for the signed-in user; null when signed out or not yet known. */
  canDownload: boolean | null;
};

/**
 * What the book page offers for saving a copy. Same shape as readAction: free titles show the button to everyone (the
 * download page asks for sign-in), other tiers need the database to say yes, and nothing shows without a file or a grant.
 */
export function downloadAction({ accessTier, hasFile, allowDownload, canDownload }: DownloadActionInput): "download" | "premium" | "none" {
  if (!hasFile) return "none";
  const a = readAction({ accessTier, allowOnlineView: allowDownload, canView: canDownload });
  return a === "read" ? "download" : a;
}
