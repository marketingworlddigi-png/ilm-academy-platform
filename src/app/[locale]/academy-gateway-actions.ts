"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { finish, localeOf, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// Online payment settings for an academy (migration 46). Only the owner may change where fees are collected; fee staff handle the
// payments that need a look. The database checks both, so these actions only read the form and say what happened in plain words.

const optText = (max: number, msg: string) => z.string().trim().max(max, msg).optional().transform((v) => v || null);

const gatewaySchema = z.object({
  provider: z.enum(["sandbox"], { error: "Choose a payment gateway" }),
  enabled: z.enum(["on", "off"], { error: "Choose whether online payment is on or off" }),
  mode: z.enum(["test", "live"], { error: "Choose test or live mode" }),
  merchant_ref: optText(80, "Keep the merchant ID under 80 characters"),
});

export async function saveGateway(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees/online`;
  const parsed = gatewaySchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const { error } = await supabase.rpc("save_gateway", {
    p_academy: academyId, p_provider: d.provider, p_enabled: d.enabled === "on", p_mode: d.mode, p_merchant_ref: d.merchant_ref,
  });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", d.enabled === "on" ? "Saved. Students can now pay their fees online." : "Saved. Online payment is switched off, so students pay the usual way.");
}

const noteSchema = z.string().trim().min(3, "Say what you did about it, in 3 to 300 characters").max(300, "Say what you did about it, in 3 to 300 characters");

export async function resolveReview(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("intent_id"));
  // The attempt names its academy; the page to come back to follows from it.
  const { data } = id.success ? await supabase.from("payment_intents").select("id, academies!inner(slug)").eq("id", id.data).maybeSingle() : { data: null };
  const academy = data && [data.academies].flat()[0];
  if (!id.success || !data || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const here = `/academy/${academy.slug}/fees/online`;
  const note = noteSchema.safeParse(fd.get("note") ?? "");
  if (!note.success) return finish(l, here, "error", firstIssue(note.error));
  const { error } = await supabase.rpc("resolve_payment_review", { p_intent: id.data, p_note: note.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "Marked as handled.");
}
