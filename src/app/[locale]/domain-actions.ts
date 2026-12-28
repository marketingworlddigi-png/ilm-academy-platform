"use server";
import { requireUser } from "@/lib/auth/session";
import { siteUrl } from "@/lib/site";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { idSchema } from "@/modules/catalog/schemas";
import { requireAcademy } from "@/modules/academy-platform/data";
import { runDomainCheck } from "@/modules/academy-platform/domain-check";
import { cloudflareConfig, removeCloudflareHost } from "@/modules/academy-platform/domain-service";
import { parseHostname, platformHostOf } from "@/modules/academy-platform/domains";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { finish, localeOf } from "./admin/action-utils";

// An academy connects its own web address (learn.youracademy.com). Only the owner or a full administrator may do this, and the
// academy is found from its id, never from a path in the form. The database functions re-check who may change the address and
// whether the plan includes it; the check below uses the service key, so who is asking is verified here first (requireAcademy).

async function ctx(fd: FormData) {
  const l = localeOf(fd);
  const { supabase } = await requireUser(l);
  const id = idSchema.safeParse(fd.get("academy_id"));
  const { data } = id.success ? await supabase.from("academies").select("slug").eq("id", id.data).maybeSingle() : { data: null };
  if (!id.success || !data) return finish(l, "/academy", "error", NOT_FOUND_OR_DENIED);
  await requireAcademy(l, data.slug);
  return { l, supabase, academyId: id.data, back: `/academy/${data.slug}/domain` };
}

export async function connectDomain(fd: FormData) {
  const { l, supabase, academyId, back } = await ctx(fd);
  const parsed = parseHostname(String(fd.get("hostname") ?? ""), platformHostOf(siteUrl()));
  if (!parsed.ok) return finish(l, back, "error", parsed.message);
  const { data: before } = await supabase.from("academy_domains").select("hostname").eq("academy_id", academyId).maybeSingle();
  const { error } = await supabase.rpc("set_custom_domain", { p_academy: academyId, p_hostname: parsed.host });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  // A changed address leaves the old one behind in Cloudflare; take it out so it cannot keep serving this academy.
  const cf = cloudflareConfig();
  if (cf && before?.hostname && before.hostname !== parsed.host) await removeCloudflareHost(cf, before.hostname);
  return finish(l, back, "notice", "Address saved. Add the two records below where you bought your domain, then press Check my address.");
}

export async function checkDomain(fd: FormData) {
  const { l, academyId, back } = await ctx(fd);
  const result = await runDomainCheck(academyId);
  if (!result.done) return finish(l, back, "error", result.message);
  if (result.status === "active") return finish(l, back, "notice", "Your address is live. Students can now open your academy there.");
  if (result.status === "verified") return finish(l, back, "notice", result.error ?? "Your domain is confirmed. The secure certificate is being set up, which usually takes a few minutes. Check again shortly.");
  return finish(l, back, "error", result.error ?? "Your address is not ready yet.");
}

export async function disconnectDomain(fd: FormData) {
  const { l, supabase, academyId, back } = await ctx(fd);
  const { data: row } = await supabase.from("academy_domains").select("hostname").eq("academy_id", academyId).maybeSingle();
  const { error } = await supabase.rpc("remove_custom_domain", { p_academy: academyId });
  if (error) return finish(l, back, "error", platformErrorMessage(error));
  const cf = cloudflareConfig();
  if (cf && row?.hostname) await removeCloudflareHost(cf, row.hostname);
  return finish(l, back, "notice", "Address removed. Your academy is still available on its usual page.");
}
