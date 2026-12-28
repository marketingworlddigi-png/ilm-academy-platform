"use server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/session";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { runDomainCheck } from "@/modules/academy-platform/domain-check";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { addPartnerAcademySchema, extendSchema, planEditSchema } from "@/modules/academy-platform/schemas";
import { backTo, finish, localeOf, raw } from "./action-utils";

// The platform administrator's side of the academy business: check payments, move an academy between plans, give it more
// time, and edit what each plan costs and allows. The rules (who may do what, state changes, audit rows) live in the database
// functions from migration 25; these only validate the form and say what happened.

const first = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Check the form and try again.";

export async function reviewAcademyInvoice(fd: FormData) {
  const l = localeOf(fd);
  const back = backTo(fd, "/admin/academy-billing");
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("invoice_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const approve = fd.get("decision") === "approve";
  const note = String(fd.get("note") ?? "").trim().slice(0, 500);
  const { error } = await supabase.rpc("review_invoice", { p_invoice: id.data, p_approve: approve, p_note: note || null });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", approve ? "Payment confirmed. The academy's plan is active." : "Payment sent back to the academy with your note.");
}

export async function voidAcademyInvoice(fd: FormData) {
  const l = localeOf(fd);
  const back = backTo(fd, "/admin/academy-billing");
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("invoice_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const note = String(fd.get("note") ?? "").trim().slice(0, 500);
  const { error } = await supabase.rpc("void_invoice", { p_invoice: id.data, p_note: note || null });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", "Invoice cancelled.");
}

export async function extendAcademy(fd: FormData) {
  const l = localeOf(fd);
  const back = backTo(fd, "/admin/academies");
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("academy_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const parsed = extendSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const { error } = await supabase.rpc("extend_academy_subscription", { p_academy: id.data, p_days: parsed.data.days, p_note: parsed.data.note });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", `Added ${parsed.data.days} day${parsed.data.days === 1 ? "" : "s"}.`);
}

export async function moveAcademyToPlan(fd: FormData) {
  const l = localeOf(fd);
  const back = backTo(fd, "/admin/academies");
  const { supabase } = await requireSuperAdmin(l);
  const academy = idSchema.safeParse(fd.get("academy_id"));
  const plan = idSchema.safeParse(fd.get("plan_id"));
  if (!academy.success || !plan.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("set_academy_plan", { p_academy: academy.data, p_plan: plan.data });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", "Plan changed.");
}

/**
 * Adds a partner academy for an owner who already has an account. The database function (migration 49) creates it active on the
 * starting plan with the normal free trial, and refuses a taken web address or an email with no account in plain words.
 */
export async function createPartnerAcademy(fd: FormData) {
  const l = localeOf(fd);
  const back = "/admin/academies";
  const { supabase } = await requireSuperAdmin(l);
  const parsed = addPartnerAcademySchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const { data, error } = await supabase.rpc("admin_create_academy", { p_name: parsed.data.name, p_slug: parsed.data.slug, p_owner_email: parsed.data.owner_email });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  const id = idSchema.safeParse(data);
  return finish(l, id.success ? `/admin/academies/${id.data}` : back, "notice", `${parsed.data.name} was added. Its free trial has started.`);
}

// ------------------------------------------------------------------ plans

const codeSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,40}$/, "The code needs 2 to 40 lowercase letters, numbers or hyphens");

/** The optional plan columns the form offered. Each is only written when it was offered, so a database without migrations 35, 39 and 45 still saves plans. */
const offered = (fd: FormData) => ({ domain: fd.get("offers_domain") === "1", parent: fd.get("offers_parent") === "1", storage: fd.get("offers_storage") === "1" });

function planRow(d: z.infer<typeof planEditSchema>, offers: ReturnType<typeof offered>) {
  return {
    name: d.name, description: d.description, price_paisa: Math.round(d.price_rupees * 100),
    max_courses: d.max_courses, max_teachers: d.max_teachers, max_students: d.max_students,
    white_label: d.white_label, is_active: d.is_active, trial_days: d.trial_days,
    ...(offers.domain ? { custom_domain: d.custom_domain } : {}),
    ...(offers.parent ? { parent_view: d.parent_view } : {}),
    ...(offers.storage ? { storage_mb: d.storage_mb } : {}),
  };
}

export async function savePlan(fd: FormData) {
  const l = localeOf(fd);
  const back = "/admin/academy-plans";
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("plan_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const parsed = planEditSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const { data: current } = await supabase.from("academy_plans").select("is_default").eq("id", id.data).maybeSingle();
  if (!current) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  // New academies start on the default plan, so it has to stay on offer.
  if (current.is_default && !parsed.data.is_active) return finish(l, back, "error", "The plan new academies start on must stay active. Make another plan the starting plan first.");
  const { error } = await supabase.from("academy_plans").update(planRow(parsed.data, offered(fd))).eq("id", id.data);
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", `${parsed.data.name} saved. New prices apply from the next invoice; invoices already issued keep their price.`);
}

export async function createPlan(fd: FormData) {
  const l = localeOf(fd);
  const back = "/admin/academy-plans";
  const { supabase } = await requireSuperAdmin(l);
  const code = codeSchema.safeParse(fd.get("code"));
  const parsed = planEditSchema.safeParse(raw(fd));
  if (!code.success) return finish(l, back, "error", first(code.error));
  if (!parsed.success) return finish(l, back, "error", first(parsed.error));
  const { data: last } = await supabase.from("academy_plans").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("academy_plans").insert({ code: code.data, sort_order: (last?.sort_order ?? 0) + 1, ...planRow(parsed.data, offered(fd)) });
  if (error) return finish(l, back, "error", error.code === "23505" ? "A plan with that code already exists." : platformErrorMessage(error));
  return finish(l, back, "notice", `${parsed.data.name} added.`);
}

/** Makes one plan the one new academies start on. The database allows exactly one default, so the old one is cleared first. */
export async function makeDefaultPlan(fd: FormData) {
  const l = localeOf(fd);
  const back = "/admin/academy-plans";
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("plan_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const { data: plan } = await supabase.from("academy_plans").select("is_active").eq("id", id.data).maybeSingle();
  if (!plan?.is_active) return finish(l, back, "error", "Only an active plan can be the starting plan.");
  const cleared = await supabase.from("academy_plans").update({ is_default: false }).eq("is_default", true);
  if (cleared.error) return finish(l, back, "error", platformErrorMessage(cleared.error));
  const { error } = await supabase.from("academy_plans").update({ is_default: true }).eq("id", id.data);
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", "New academies will start on this plan.");
}

// ------------------------------------------------------------------ an academy's own web address

/** Runs the same check the academy can run: is the verification record in DNS, and is the certificate ready. */
export async function checkAcademyDomain(fd: FormData) {
  const l = localeOf(fd);
  const back = backTo(fd, "/admin/academies");
  await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("academy_id"));
  if (!id.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const r = await runDomainCheck(id.data);
  if (!r.done) return finish(l, back, "error", r.message);
  return finish(l, back, r.status === "pending" || r.status === "failed" ? "error" : "notice",
    r.error ?? (r.status === "active" ? "The address is live." : "The domain is confirmed. The certificate is still being set up."));
}

const DOMAIN_STATES = ["pending", "verified", "active", "failed"] as const;

/** For when the certificate service is not connected, or has to be overridden: the platform sets the state by hand. */
export async function setAcademyDomainState(fd: FormData) {
  const l = localeOf(fd);
  const back = backTo(fd, "/admin/academies");
  const { supabase } = await requireSuperAdmin(l);
  const id = idSchema.safeParse(fd.get("academy_id"));
  const state = z.enum(DOMAIN_STATES).safeParse(fd.get("state"));
  if (!id.success || !state.success) return finish(l, back, "error", NOT_FOUND_OR_DENIED);
  const note = String(fd.get("note") ?? "").trim().slice(0, 300);
  const { error } = await supabase.rpc("record_domain_state", { p_academy: id.data, p_status: state.data, p_error: note || null });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", state.data === "active" ? "The address is switched on." : "The address state is saved.");
}
