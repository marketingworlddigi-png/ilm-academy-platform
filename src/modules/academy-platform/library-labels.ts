// Class library (migration 45): the limits, the file naming and the row shapes shared by the uploader in the browser, the server actions and the
// pages. No server-only imports, so the client bundle stays small.
//
// A file lives in the private "academy-library" bucket at <academy id>/<random>.<ext>. The storage policy and add_academy_file both insist on
// the first folder being the academy and on the extension matching the file type.

import { msg } from "@/lib/i18n/format";
import { describeLink } from "@/modules/library/external-link";

export const LIBRARY_BUCKET = "academy-library";
export const LIBRARY_MAX_BYTES = 50 * 1024 * 1024;

/** File types the bucket accepts, and the extension each is saved with. Mirrors the allowlist in add_academy_file. */
export const LIBRARY_MIMES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp",
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/ogg": "ogg",
};

/** A browser often reports nothing for a file; the extension is then used. */
const BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg",
};

/** The file input's accept attribute. */
export const LIBRARY_ACCEPT = ".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.mp3,.m4a,.ogg";

/** The accepted type for a chosen file, or null when it is not one of ours. A reported type that the bucket knows wins over the extension. */
export function libraryMime(file: { name: string; type: string }): string | null {
  const reported = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (LIBRARY_MIMES[reported]) return reported;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXTENSION[ext] ?? null;
}

export function libraryName(academyId: string, mime: string): string | null {
  const ext = LIBRARY_MIMES[mime];
  return ext ? `${academyId}/${crypto.randomUUID()}.${ext}` : null;
}

/** True when the path is one libraryName could have made for this academy. */
export const LIBRARY_PATH_OK = (academyId: string, path: string): boolean =>
  path.startsWith(`${academyId}/`) && !path.includes("..") && path.split("/").length === 2 && /\.(pdf|docx|pptx|png|jpg|webp|mp3|m4a|ogg)$/.test(path);

export const LIBRARY_KINDS = ["book", "notes", "worksheet", "slides", "audio", "other"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

/** Plain English, for the staff pages. */
export const KIND_LABEL: Record<LibraryKind, string> = {
  book: "Book", notes: "Notes", worksheet: "Worksheet", slides: "Slides", audio: "Audio", other: "Other",
};

/** The same kinds as a student reads them (translated by the page). */
export const KIND_MSG: Record<LibraryKind, string> = {
  book: msg("Book"), notes: msg("Notes"), worksheet: msg("Worksheet"), slides: msg("Slides"), audio: msg("Audio"), other: msg("Other"),
};

export const isKind = (v: unknown): v is LibraryKind => typeof v === "string" && (LIBRARY_KINDS as readonly string[]).includes(v);

/** 1536 becomes "1.5 KB", 5242880 becomes "5 MB". */
export function fmtBytes(bytes: number | null | undefined): string {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = b / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  const text = v >= 100 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(1);
  return `${text} ${units[i]}`;
}

/** The short file-type word shown on a card: "PDF", "Word", "Audio". */
export function typeWord(mime: string): string {
  if (mime === "application/pdf") return "PDF";
  if (mime.includes("wordprocessingml")) return "Word";
  if (mime.includes("presentationml")) return "PowerPoint";
  if (mime.startsWith("image/")) return "Image";
  if (mime.startsWith("audio/")) return "Audio";
  return "File";
}

/** The file-type word as a student reads it (translated by the page). */
export function typeMsg(mime: string): string {
  if (mime === "application/pdf") return msg("PDF");
  if (mime.includes("wordprocessingml")) return msg("Word document");
  if (mime.includes("presentationml")) return msg("PowerPoint");
  if (mime.startsWith("image/")) return msg("Image");
  if (mime.startsWith("audio/")) return msg("Audio");
  return msg("File");
}

/**
 * One row of the staff list (academy_library). A row is either an uploaded file (file_path, mime_type and size_bytes set) or a web link
 * (external_url set, the other three null). Before migration 48 every row is an upload and external_url is absent.
 */
export type LibraryFile = {
  id: string; title: string; kind: LibraryKind; description: string | null; course_id: string | null; course_title: string | null;
  file_path: string | null; mime_type: string | null; size_bytes: number | null; external_url?: string | null;
  is_visible: boolean; uploaded_by_name: string; created_at: string;
};

/** One row of what a student or teacher may read (my_library). */
export type MyLibraryFile = Omit<LibraryFile, "is_visible" | "uploaded_by_name">;

/** academy_storage(): what the plan allows and what is used. can_link is absent before migration 48. */
export type StorageSummary = { limit_bytes: number; library_bytes: number; recitation_bytes: number; files: number; can_upload: boolean; can_link?: boolean };

/** The site a class-library link points to, for display: "Google Drive", or the host name for any other site. */
export function linkSite(url: string): string {
  return describeLink(url)?.providerLabel ?? "the web";
}
