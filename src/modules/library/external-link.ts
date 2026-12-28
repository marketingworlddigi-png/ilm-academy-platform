// Books and notes that live somewhere else: a Google Drive file, a Dropbox share, an Internet Archive page, or any direct file link.
// Pure and small, so the browser forms, the server actions and the pages all use the same rules (no server-only imports).
//
// What this does and does not do:
//   * It checks that the text is one plain https address of a public site, and it works out how that address should be shown:
//     inside the page (Google Drive's preview, a direct PDF, an audio file) or only opened on the host's own page.
//   * It never fetches anything. Whether the file is really shared with "anyone with the link" is the owner's setting on the host.
//   * A link is a pointer, not a lock: anyone who has the address can open the file. The database only decides who is shown it.

export type LinkProvider = "drive" | "docs" | "dropbox" | "onedrive" | "archive" | "other";

export type ExternalLink = {
  /** The address that is stored, and that "open in a new tab" uses. Google Drive links are tidied to the plain file page. */
  url: string;
  /** The site's name, lower case, without "www." */
  host: string;
  provider: LinkProvider;
  /** "Google Drive", "Dropbox"... or the host name for any other site. */
  providerLabel: string;
  /** What the reader can show inside the page. null means the host cannot be shown in a frame, so the page offers an Open button. */
  embed: { kind: "frame" | "audio"; url: string } | null;
  /** An address that saves the file straight away, or null when only the host's own page can be opened. */
  downloadUrl: string | null;
};

export type LinkCheck = { ok: true; link: ExternalLink } | { ok: false; error: string };

export const LINK_MAX_LENGTH = 2000;
/** The same shape the database insists on (migration 48), so a link that passes here is never refused there. */
export const LINK_SHAPE = /^https:\/\/[^\s/?#@:]+\/\S*$/;

const fail = (error: string): LinkCheck => ({ ok: false, error });

const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;
const AUDIO_EXT = /\.(mp3|m4a|ogg)$/i;
const PDF_EXT = /\.pdf$/i;

/** Where a person should click in Google Drive to get the right kind of link. */
const DRIVE_HOW = "In Google Drive, open the file, choose Share, set General access to \"Anyone with the link\", then Copy link.";

function make(url: string, host: string, provider: LinkProvider, providerLabel: string, embed: ExternalLink["embed"], downloadUrl: string | null): LinkCheck {
  return { ok: true, link: { url, host, provider, providerLabel, embed, downloadUrl } };
}

function googleDrive(u: URL, host: string): LinkCheck {
  const path = u.pathname;
  if (/\/folders\//.test(path) || path.startsWith("/folderview")) {
    return fail(`That is a Drive folder. Link to the book or note itself, one file per resource. ${DRIVE_HOW}`);
  }
  const fromPath = path.match(/^\/file\/(?:u\/\d+\/)?d\/([^/]+)/)?.[1];
  const id = fromPath ?? (/^\/(open|uc|thumbnail)$/.test(path) ? u.searchParams.get("id") : null);
  if (!id || !DRIVE_ID.test(id)) return fail(`That Drive link does not point at one file. ${DRIVE_HOW}`);
  // Files shared before 2021 carry a resource key; without it Drive asks for access even though the link is public.
  const key = u.searchParams.get("resourcekey");
  const q = key ? `?resourcekey=${encodeURIComponent(key)}` : "";
  const dl = new URL("https://drive.google.com/uc");
  dl.searchParams.set("export", "download"); dl.searchParams.set("id", id);
  if (key) dl.searchParams.set("resourcekey", key);
  return make(`https://drive.google.com/file/d/${id}/view${q}`, host, "drive", "Google Drive",
    { kind: "frame", url: `https://drive.google.com/file/d/${id}/preview${q}` }, dl.href);
}

function googleDocs(u: URL, host: string): LinkCheck {
  if (u.pathname.startsWith("/forms")) return fail("A Google Form cannot be used here. Link to a document, sheet, slide deck or PDF.");
  const driveFile = u.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([^/]+)/)?.[1];
  if (driveFile) return googleDrive(new URL(`https://drive.google.com/file/d/${driveFile}/view${u.search}`), "drive.google.com");
  const m = u.pathname.match(/^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([^/]+)/);
  if (!m || !DRIVE_ID.test(m[2])) return fail("That Google link does not point at one document, sheet or slide deck. Open it, choose Share, set General access to \"Anyone with the link\", then Copy link.");
  const [, type, id] = m;
  // Google's own viewer; the Open button still takes people to the normal page, where Google offers its Download menu.
  return make(`https://docs.google.com/${type}/d/${id}/edit`, host, "docs", "Google Docs",
    { kind: "frame", url: `https://docs.google.com/${type}/d/${id}/preview` }, null);
}

/**
 * Checks one pasted address and says how it can be shown. Accepts what people really paste: with or without "https://", with tracking
 * parameters, and every common Google Drive form. Anything that is not a plain public https address is refused with a sentence the
 * administrator can act on.
 */
export function checkExternalLink(input: unknown): LinkCheck {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw) return fail("Paste the link to the file.");
  if (raw.length > LINK_MAX_LENGTH) return fail(`That link is too long (more than ${LINK_MAX_LENGTH} characters). Copy the share link again.`);
  if (/\s/.test(raw)) return fail("The link has a space in it. Paste only the link, nothing around it.");

  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`); } catch { return fail("That does not look like a web link. Copy it again from the address bar or the Share button."); }
  if (u.protocol !== "https:") return fail("The link must start with https://");
  if (u.username || u.password) return fail("Remove the user name and password from the link.");
  if (u.port) return fail("Use the normal web address, without a port number.");

  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  // A public site only: no bare names (intranet), no numbers (a machine on someone's network), nothing that names a private network.
  if (!host.includes(".") || host.endsWith(".") || /^[\d.]+$/.test(host) || host.startsWith("[") || /\.(local|localhost|internal|lan|home|corp)$/.test(host)) {
    return fail("Use the public web address of the file, not an address on a private network.");
  }
  if (!LINK_SHAPE.test(u.href) || u.href.length > LINK_MAX_LENGTH) return fail("That link could not be used. Copy it again from the host's Share button.");

  if (host === "drive.google.com") return googleDrive(u, host);
  if (host === "docs.google.com") return googleDocs(u, host);

  if (host === "dropbox.com" || host === "dl.dropboxusercontent.com") {
    const dl = new URL(u.href);
    dl.searchParams.delete("raw"); dl.searchParams.set("dl", "1");
    return make(u.href, host, "dropbox", "Dropbox", null, dl.href);
  }
  if (host === "1drv.ms" || host === "1drv.com" || host === "onedrive.live.com" || host.endsWith(".sharepoint.com")) {
    return make(u.href, host, "onedrive", "OneDrive", null, null);
  }
  if (host === "archive.org") {
    const id = u.pathname.match(/^\/details\/([A-Za-z0-9._-]+)/)?.[1];
    if (id) return make(u.href, host, "archive", "Internet Archive", { kind: "frame", url: `https://archive.org/embed/${id}` }, null);
    // /download/<item>/<file> is a plain file and is handled like any direct link below.
  }

  const label = host === "archive.org" ? "Internet Archive" : host;
  const provider: LinkProvider = host === "archive.org" ? "archive" : "other";
  if (PDF_EXT.test(u.pathname)) return make(u.href, host, provider, label, { kind: "frame", url: u.href }, u.href);
  if (AUDIO_EXT.test(u.pathname)) return make(u.href, host, provider, label, { kind: "audio", url: u.href }, u.href);
  return make(u.href, host, provider, label, null, null);
}

/** A stored address back into its description (null if it is not a valid link any more). */
export function describeLink(url: string | null | undefined): ExternalLink | null {
  const r = checkExternalLink(url);
  return r.ok ? r.link : null;
}
