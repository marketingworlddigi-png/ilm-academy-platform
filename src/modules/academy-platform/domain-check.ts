import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { cloudflareConfig, cnameOf, dnsLookup, domainTarget, ensureCloudflareHost } from "./domain-service";
import { nextDomainState, txtMatches, type DomainCheck, type DomainStatus } from "./domains";

/** How long a check is not repeated. The button runs outside services, so a person pressing it ten times in a row must not call them ten times. */
export const CHECK_COOLDOWN_MS = 10_000;

export type CheckOutcome =
  | { done: true; status: DomainStatus; error: string | null }
  | { done: false; message: string };

/**
 * Looks at an academy's address and writes down what it finds: is the verification record in DNS, and (when Cloudflare is connected)
 * is the address and its secure certificate ready. The caller has already checked that this person may ask. The state is written
 * with the service key through record_domain_state, which only the platform may call.
 *
 * An address that is already live is left alone: ownership was proved when it was switched on, and a passing glitch in a DNS
 * lookup must never take an academy's site offline.
 */
export async function runDomainCheck(academyId: string): Promise<CheckOutcome> {
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { done: false, message: "Checking addresses needs a server setting that has not been added yet. Ask the platform team." };
  }
  const { data: row, error } = await admin.from("academy_domains").select("hostname, verify_token, status, checked_at").eq("academy_id", academyId).maybeSingle();
  if (error) return { done: false, message: "The web address could not be read. If this keeps happening, ask the platform team." };
  if (!row) return { done: false, message: "No web address is connected yet." };
  if (row.status === "active") return { done: false, message: "This address is already live." };
  if (row.checked_at && Date.now() - Date.parse(row.checked_at) < CHECK_COOLDOWN_MS) {
    return { done: false, message: "Checked a moment ago. Give it a few seconds, then try again." };
  }

  let txtFound: boolean;
  try {
    txtFound = txtMatches(await dnsLookup(`_ilm-verify.${row.hostname}`, "TXT"), row.verify_token);
  } catch {
    return { done: false, message: "We could not look up the DNS records just now. Try again in a minute." };
  }

  const cfg = cloudflareConfig();
  const target = domainTarget();
  let cloudflare: DomainCheck["cloudflare"] = "off";
  let cnameOk: boolean | null = null;
  // Cloudflare is only asked once the TXT record proves the domain is the academy's.
  if (txtFound && cfg) {
    cloudflare = (await ensureCloudflareHost(cfg, row.hostname)) ?? "error";
    if (typeof cloudflare === "object" && !(cloudflare.status === "active" && cloudflare.sslStatus === "active")) {
      try { cnameOk = target ? (await cnameOf(row.hostname)) === target : null; } catch { cnameOk = null; }
    }
  }

  const next = nextDomainState({ txtFound, cloudflare, cnameOk, target });
  const { error: writeError } = await admin.rpc("record_domain_state", { p_academy: academyId, p_status: next.status, p_error: next.error });
  if (writeError) {
    console.error("record_domain_state failed", writeError.code, writeError.message);
    return { done: false, message: "The result could not be saved. Try again in a minute." };
  }
  return { done: true, ...next };
}
