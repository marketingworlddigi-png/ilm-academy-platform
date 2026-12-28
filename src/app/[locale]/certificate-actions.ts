"use server";
import { redirect } from "next/navigation";
import { href } from "@/lib/i18n/config";
import { requireUser } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { msg } from "@/lib/i18n/format";
import { certificateDesignSchema } from "@/modules/academy-platform/certificate-design";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { storeImage, type AcademyImageKind } from "@/modules/academy-platform/images";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { finish, localeOf, raw } from "./admin/action-utils";

// Issues the certificate through claim_certificate(), which re-checks every lesson and quiz on the server.
// The course page address is rebuilt from the database, never taken from the form.
export async function claimCertificate(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("course_id"));
  if (!id.success) return redirect(href(l, "/learn"));
  const { data: c } = await supabase.from("courses").select("slug, academies!inner(slug)").eq("id", id.data).maybeSingle();
  const a = c && [c.academies].flat()[0];
  if (!c || !a) return redirect(href(l, "/learn"));
  const back = href(l, `/courses/${a.slug}/${c.slug}`);
  const { data: code, error } = await supabase.rpc("claim_certificate", { p_course: id.data });
  if (error || typeof code !== "string") {
    const text = ["22023", "42501"].includes(error?.code ?? "") ? error!.message : msg("We could not issue the certificate. Please try again.");
    return redirect(`${back}?error=${encodeURIComponent(text)}`);
  }
  return redirect(href(l, `/certificates/${code}`));
}

// The pictures on the form: the form field, how the stored file is named, and the column it fills.
const DESIGN_IMAGES = [
  ["signature", "signature", "signature_url"],
  ["second_signature", "signature2", "second_signature_url"],
  ["seal", "seal", "seal_url"],
] as const satisfies readonly (readonly [string, AcademyImageKind, string])[];

// The owner or a full administrator saves how the academy's certificates look. The academy is found from its id (never a path in the form),
// a picture that was not replaced or removed stays as it was, and the database function re-checks who may do this.
export async function saveCertificateDesign(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("academy_id"));
  const { data: academy } = id.success ? await supabase.from("academies").select("slug").eq("id", id.data).maybeSingle() : { data: null };
  if (!id.success || !academy) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  const back = `/academy/${academy.slug}/certificates/design`;

  const parsed = certificateDesignSchema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, back, "error", parsed.error.issues[0]?.message ?? "Check the form and try again.");

  const { data: current } = await supabase.from("certificate_designs").select("signature_url, second_signature_url, seal_url").eq("academy_id", id.data).maybeSingle();
  const urls: Record<string, string | null> = {
    signature_url: current?.signature_url ?? null, second_signature_url: current?.second_signature_url ?? null, seal_url: current?.seal_url ?? null,
  };
  for (const [field, kind, column] of DESIGN_IMAGES) {
    const stored = await storeImage(supabase, id.data, kind, fd.get(field));
    if (stored?.error) return finish(l, back, "error", stored.error);
    if (stored?.url) urls[column] = stored.url;
    else if (fd.get(`remove_${field}`) === "on") urls[column] = null;
  }

  const d = parsed.data;
  const { error } = await supabase.rpc("save_certificate_design", {
    p_academy: id.data, p_layout: d.layout, p_language: d.language, p_heading: d.heading, p_statement: d.statement,
    p_signer_name: d.signer_name, p_signer_title: d.signer_title, p_signature_url: urls.signature_url,
    p_second_signer_name: d.second_signer_name, p_second_signer_title: d.second_signer_title, p_second_signature_url: urls.second_signature_url,
    p_seal_url: urls.seal_url, p_show_seal: d.show_seal, p_footer_note: d.footer_note,
  });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  return finish(l, back, "notice", "Saved. Every certificate, including ones already issued, now prints with this design.");
}

// Academy owners and admins withdraw a certificate. The database function re-checks who may do this; the page address is
// rebuilt from the academy slug, which is validated against what the user can actually see.
export async function revokeCertificate(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const slug = String(fd.get("academy") ?? "");
  const { data: academy } = await supabase.from("academies").select("slug").eq("slug", slug).maybeSingle();
  if (!academy) return redirect(href(l, "/academy"));
  const back = href(l, `/academy/${academy.slug}/certificates`);
  const { error } = await supabase.rpc("revoke_certificate", { p_code: String(fd.get("code") ?? ""), p_reason: String(fd.get("reason") ?? "") });
  if (error) return redirect(`${back}?error=${encodeURIComponent(["22023", "P0002"].includes(error.code) ? error.message : "We could not withdraw the certificate.")}`);
  return redirect(`${back}?notice=${encodeURIComponent("Certificate withdrawn.")}`);
}
