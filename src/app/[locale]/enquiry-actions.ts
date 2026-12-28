"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/t";
import { msg } from "@/lib/i18n/format";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { ENQUIRY_MIN_FILL_MS, type AskState } from "@/modules/academy-platform/engagement-labels";
import { localeOf } from "./admin/action-utils";

// The question form on an academy's public page. Anyone may send one, signed in or not. The database limits how many one person or one
// academy can receive; this action adds two cheap checks against robots (a hidden field a person never fills, and a minimum time to fill
// the form) and turns every failure into a sentence in the visitor's language. It never redirects: the form shows the answer in place.

const NAME = msg("Enter your name (2 to 120 characters)");
const CONTACT = msg("Enter a phone or WhatsApp number or an email so the academy can reply");
const PHONE = msg("Enter a valid phone or WhatsApp number, for example 0300 1234567");
const EMAIL = msg("Enter a valid email address");
const QUESTION = msg("Write your question (5 to 1000 characters)");
const TOO_FAST = msg("Please read your question once more, then send it again.");
const NOT_TAKING = msg("This academy is not taking questions right now");
const BAD_COURSE = msg("That course is no longer available. Choose another one, or leave it empty.");
const LIMIT = msg("Too many questions have been sent. Please try again later, or message the academy on WhatsApp.");
const NOT_READY = msg("Questions cannot be sent right now. Please message the academy on WhatsApp or email.");
const FAILED = msg("Your question was not sent. Please check your connection and try again.");

const text = (max: number, message: string) => z.string().trim().max(max, message).transform((v) => v || null);
const schema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,60}$/),
  name: z.string().trim().min(2, NAME).max(120, NAME),
  phone: text(20, PHONE).refine((v) => v === null || /^\+?[0-9 ()-]{7,20}$/.test(v), PHONE),
  email: text(254, EMAIL).refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), EMAIL),
  message: z.string().trim().min(5, QUESTION).max(1000, QUESTION),
  course: z.string().trim().transform((v) => v || null).pipe(z.uuid().nullable()),
}).refine((v) => v.phone !== null || v.email !== null, { error: CONTACT, path: ["phone"] });

export async function askAcademy(_prev: AskState, fd: FormData): Promise<AskState> {
  const l = localeOf(fd);
  const t = getT(l);
  const error = (message: string): AskState => ({ status: "error", message: t(message) });

  // A robot fills every field it finds. A person never sees this one, so a value means a robot: pretend it worked and store nothing.
  if (String(fd.get("company_site") ?? "").trim() !== "") return { status: "sent", message: t("Sent. The academy will reply on the number or email you gave.") };
  const opened = Number(fd.get("opened_at"));
  const spent = Date.now() - opened;
  if (!Number.isFinite(opened) || spent < ENQUIRY_MIN_FILL_MS) return error(TOO_FAST);

  const parsed = schema.safeParse({
    slug: String(fd.get("slug") ?? ""), name: String(fd.get("name") ?? ""), phone: String(fd.get("phone") ?? ""),
    email: String(fd.get("email") ?? ""), message: String(fd.get("message") ?? ""), course: String(fd.get("course") ?? ""),
  });
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? FAILED);
  const d = parsed.data;

  // The cookie client records who asked when the visitor happens to be signed in; for everyone else it acts as the public.
  const supabase = await createClient();
  const { error: dbError } = await supabase.rpc("submit_enquiry", {
    p_slug: d.slug, p_name: d.name, p_phone: d.phone, p_email: d.email, p_message: d.message, p_course: d.course,
  });
  if (dbError) {
    if (isMissingMigration(dbError)) return error(NOT_READY);
    switch (dbError.code) {
      case "53400": return error(LIMIT);
      case "55000": return error(NOT_TAKING);
      case "P0002": return error(BAD_COURSE);
      default: return error(FAILED);
    }
  }
  return { status: "sent", message: t("Sent. The academy will reply on the number or email you gave.") };
}
