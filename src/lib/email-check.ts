// Catches the mistakes a person makes while typing an email address, before anything is sent to it.
//
// What this can find: a well-known provider spelled wrongly (gmial.com, gmail.con) and a domain that does not exist or is not set
// up to receive email. What nobody can find out beforehand: whether one particular inbox exists at a real provider. Only the
// receiving mail server knows, and it says so after the message is sent, as a bounce. So a well-formed address at a real provider
// (a Gmail address nobody ever registered) still passes here.

const PROVIDERS = ["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"] as const;

/** Edit distance where one swapped pair of neighbouring letters counts as a single slip (gmial -> gmail). */
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The provider the person most likely meant, or null when the domain looks deliberate. */
export function suggestDomain(domain: string): string | null {
  const d = domain.trim().toLowerCase();
  if ((PROVIDERS as readonly string[]).includes(d)) return null;
  // Gmail has no other ending, so gmail.co, gmail.con and gmail.net are all slips. Googlemail is a different word and is left alone.
  if (d.startsWith("gmail.")) return "gmail.com";
  return PROVIDERS.find((p) => distance(d, p) === 1) ?? null;
}

export type DnsAnswer = { status: number; answers: string[] };
export type DnsLookup = (name: string, type: "MX" | "A" | "AAAA") => Promise<DnsAnswer | null>;

const RECORD = { MX: 15, A: 1, AAAA: 28 } as const;

/** Asks Cloudflare's public DNS-over-HTTPS service. Only the part after the @ is sent. Returns null when the question could not be answered. */
export const askDns: DnsLookup = async (name, type) => {
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, {
      headers: { accept: "application/dns-json" }, signal: AbortSignal.timeout(3000), cache: "no-store",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { Status?: number; Answer?: { type: number; data: string }[] };
    return { status: typeof body.Status === "number" ? body.Status : 2, answers: (body.Answer ?? []).filter((a) => a.type === RECORD[type]).map((a) => a.data) };
  } catch {
    return null;
  }
};

/**
 * Why this address should not be accepted, in words for the person typing it, or null when it looks fine. When the DNS question
 * cannot be answered (a slow network, a service outage) the address is accepted: a failed check must never stop someone being added.
 */
export async function emailProblem(email: string, lookup: DnsLookup = askDns): Promise<string | null> {
  const at = email.lastIndexOf("@");
  if (at < 1) return "Enter a valid email address.";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).trim().toLowerCase();

  const fix = suggestDomain(domain);
  if (fix) return `${domain} looks like a typing slip. Did you mean ${local}@${fix}? Check the spelling and try again.`;
  // Internationalised domain names are not checked here.
  if (!/^[\x20-\x7e]+$/.test(domain)) return null;

  const mx = await lookup(domain, "MX");
  if (!mx) return null;
  if (mx.status === 3) return `${domain} does not exist, so an email sent there could never arrive. Check the spelling after the @.`;
  if (mx.status !== 0) return null;
  // A record of "0 ." is a domain announcing that it takes no email at all.
  const real = mx.answers.filter((a) => !/^\s*0\s+\.?\s*$/.test(a));
  if (real.length > 0) return null;
  if (mx.answers.length > 0) return `${domain} says it does not accept email. Check the spelling after the @.`;
  // No mail record: a sending server falls back to the domain's own address, so that is what is left to check.
  for (const type of ["A", "AAAA"] as const) {
    const r = await lookup(domain, type);
    if (!r || r.status !== 0 || r.answers.length > 0) return null;
  }
  return `${domain} is not set up to receive email. Check the spelling after the @.`;
}
