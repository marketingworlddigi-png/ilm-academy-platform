"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { href, routePath, type Locale } from "@/lib/i18n/config";
import { idSchema } from "@/modules/catalog/schemas";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { HIFZ_KINDS, HIFZ_QUALITIES, KIND_LABEL, type HifzKind } from "@/modules/academy-platform/hifz-labels";
import { finish } from "./admin/action-utils";
import { academyCtx } from "./academy-ctx";

// The Hifz diary for one student and one day. The form carries three rows (sabaq, sabqi, manzil). A row with something written in it is saved,
// replacing that day's entry of the same kind. A row left empty is skipped, unless the day already had an entry of that kind: then it is removed.
// The database checks who may do it and every limit again.

/** Back to the student's diary on the day that was being edited, with a message. (finish() cannot carry a second query parameter.) */
function backTo(l: Locale, path: string, date: string, kind: "error" | "notice", message: string): never {
  revalidatePath(routePath(l, path));
  return redirect(`${href(l, path)}?date=${date}&${kind}=${encodeURIComponent(message)}`);
}

const optionalInt = (min: number, max: number, message: string) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : null), z.number({ error: message }).int(message).min(min, message).max(max, message).nullable());

const rowSchema = z.object({
  portion: z.string().trim().min(1).max(120, "Keep what was recited under 120 characters"),
  lines: optionalInt(0, 999, "Lines must be a number from 0 to 999"),
  quality: z.enum(HIFZ_QUALITIES, { error: "Choose how it went" }),
  mistakes: optionalInt(0, 99, "Mistakes must be a number from 0 to 99"),
  note: z.string().trim().max(300, "Keep the note under 300 characters").optional().transform((v) => v || null),
});

export async function saveHifzDay(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const student = idSchema.safeParse(fd.get("student_id"));
  if (!student.success) return finish(l, `${base}/hifz`, "error", NOT_FOUND_OR_DENIED);
  const here = `${base}/hifz/${student.data}`;
  const date = String(fd.get("entry_date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return finish(l, here, "error", "Choose a date");

  let saved = 0, removed = 0;
  for (const kind of HIFZ_KINDS as readonly HifzKind[]) {
    const field = (name: string) => fd.get(`${kind}_${name}`);
    const existing = idSchema.safeParse(field("id"));
    if (String(field("portion") ?? "").trim() === "") {
      if (!existing.success) continue;
      const { error } = await supabase.rpc("delete_hifz_entry", { p_entry: existing.data });
      if (error) return backTo(l, here, date, "error", `${KIND_LABEL[kind]}: ${platformErrorMessage(error)}`);
      removed++;
      continue;
    }
    const parsed = rowSchema.safeParse({ portion: field("portion"), lines: field("lines"), quality: field("quality"), mistakes: field("mistakes"), note: field("note") ?? undefined });
    if (!parsed.success) return backTo(l, here, date, "error", `${KIND_LABEL[kind]}: ${parsed.error.issues[0]?.message ?? "Check the details and try again."}`);
    const d = parsed.data;
    const { error } = await supabase.rpc("save_hifz_entry", {
      p_academy: academyId, p_student: student.data, p_date: date, p_kind: kind, p_portion: d.portion, p_lines: d.lines, p_quality: d.quality, p_mistakes: d.mistakes, p_note: d.note,
    });
    if (error) return backTo(l, here, date, "error", `${KIND_LABEL[kind]}: ${platformErrorMessage(error)}`);
    saved++;
  }

  if (saved === 0 && removed === 0) return backTo(l, here, date, "error", "Write what was recited in at least one of sabaq, sabqi or manzil.");
  const parts = [saved ? `${saved} saved` : "", removed ? `${removed} removed` : ""].filter(Boolean).join(", ");
  return backTo(l, here, date, "notice", `Diary updated: ${parts}.`);
}
