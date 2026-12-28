// Recitation (migration 41): the limits, the file naming and the row shapes shared by the recorder in the browser, the server actions and the
// pages. No server-only imports, so the client bundle stays small.
//
// A recording lives in the private "recitations" bucket at <academy id>/<student id>/<random>.<ext>. The storage policy and submit_recitation
// both insist on the first two folders being the academy and the signed-in student.

export const RECITATION_BUCKET = "recitations";
export const RECITATION_MAX_BYTES = 8 * 1024 * 1024;
export const RECITATION_MAX_SECONDS = 600;
/** Speech needs very little. 32 kbps keeps a full 10 minutes near 2.4 MB, well under the 8 MB limit. */
export const RECITATION_BITRATE = 32_000;
/** File types the bucket accepts, and the extension each is saved with. */
export const RECITATION_MIMES: Record<string, string> = {
  "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-m4a": "m4a", "audio/aac": "aac",
};
/** What the browser may be asked to record as, in order of preference. */
export const RECORDER_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"] as const;

/** "audio/webm;codecs=opus" becomes "audio/webm". Storage checks the type without parameters. */
export const baseMime = (type: string): string => type.split(";")[0]?.trim().toLowerCase() ?? "";

export function recitationName(academyId: string, studentId: string, mime: string): string | null {
  const ext = RECITATION_MIMES[baseMime(mime)];
  return ext ? `${academyId}/${studentId}/${crypto.randomUUID()}.${ext}` : null;
}

/** True when the path is one recitationName could have made for this student. */
export const RECITATION_PATH_OK = (academyId: string, studentId: string, path: string): boolean =>
  path.startsWith(`${academyId}/${studentId}/`) && !path.includes("..") && /\.(webm|ogg|m4a|mp3|wav|aac)$/.test(path) && path.split("/").length === 3;

/** 95 becomes "1:35". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export type RecitationStatus = "submitted" | "reviewed";

/** One of the signed-in student's own recordings (my_recitations). */
export type MyRecitation = {
  id: string; title: string; audio_path: string; seconds: number; status: RecitationStatus; rating: string | null; feedback: string | null;
  reviewed_at: string | null; created_at: string;
};

/** One row of the academy's inbox (recitation_inbox). */
export type InboxRecitation = MyRecitation & { student_id: string; student_name: string };
