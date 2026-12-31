import { describe, expect, it } from "vitest";
import { emailProblem, suggestDomain, type DnsAnswer, type DnsLookup } from "@/lib/email-check";

/** A stand-in for the DNS service: answers by domain and record type, and counts the questions asked. */
function dns(table: Record<string, Partial<Record<"MX" | "A" | "AAAA", DnsAnswer | null>>>) {
  const asked: string[] = [];
  const lookup: DnsLookup = async (name, type) => {
    asked.push(`${type} ${name}`);
    const row = table[name];
    // An explicit null means "DNS could not answer"; a missing entry means "answered, with nothing".
    return row && type in row ? (row[type] as DnsAnswer | null) : { status: 0, answers: [] };
  };
  return { lookup, asked };
}

const MAIL = { MX: { status: 0, answers: ["10 mx.example.net."] } };

describe("suggestDomain", () => {
  it.each([
    ["gmial.com", "gmail.com"], ["gmail.con", "gmail.com"], ["gmail.co", "gmail.com"], ["gmai.com", "gmail.com"], ["gnail.com", "gmail.com"],
    ["gmail.net", "gmail.com"], ["hotmial.com", "hotmail.com"], ["hotmail.con", "hotmail.com"], ["yahoo.con", "yahoo.com"],
    ["yaho.com", "yahoo.com"], ["outlok.com", "outlook.com"], ["icloud.co", "icloud.com"],
  ])("%s is a slip for %s", (typed, meant) => expect(suggestDomain(typed)).toBe(meant));

  it.each([
    "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "example.com", "school.edu", "yahoo.co.uk", "hotmail.co.uk",
    "outlook.com.au", "googlemail.com", "proton.me", "alhikmaquranacademy.com", "mail.example.org",
  ])("%s is left alone", (domain) => expect(suggestDomain(domain)).toBeNull());

  it("ignores capitals and stray spaces", () => expect(suggestDomain(" GMIAL.com ")).toBe("gmail.com"));
});

describe("emailProblem", () => {
  it("names the likely typo and offers the corrected address, keeping what was typed before the @", async () => {
    const { lookup, asked } = dns({});
    expect(await emailProblem("aisha@gmial.com", lookup)).toContain("Did you mean aisha@gmail.com?");
    expect(asked).toEqual([]); // a slip is caught without asking DNS
  });

  it("accepts a domain that has a mail server", async () => {
    expect(await emailProblem("aisha@example.com", dns({ "example.com": MAIL }).lookup)).toBeNull();
  });

  it("refuses a domain that does not exist", async () => {
    const { lookup } = dns({ "no-such-place.example": { MX: { status: 3, answers: [] } } });
    expect(await emailProblem("aisha@no-such-place.example", lookup)).toContain("does not exist");
  });

  it("refuses a domain that announces it takes no email (a null MX record)", async () => {
    const { lookup } = dns({ "silent.example": { MX: { status: 0, answers: ["0 ."] } } });
    expect(await emailProblem("aisha@silent.example", lookup)).toContain("does not accept email");
  });

  it("accepts a domain with no mail record but an address of its own, as sending servers do", async () => {
    const { lookup } = dns({ "small.example": { MX: { status: 0, answers: [] }, A: { status: 0, answers: ["203.0.113.7"] } } });
    expect(await emailProblem("aisha@small.example", lookup)).toBeNull();
  });

  it("refuses a domain with no mail record and no address at all", async () => {
    const { lookup, asked } = dns({ "parked.example": { MX: { status: 0, answers: [] }, A: { status: 0, answers: [] }, AAAA: { status: 0, answers: [] } } });
    expect(await emailProblem("aisha@parked.example", lookup)).toContain("not set up to receive email");
    expect(asked).toEqual(["MX parked.example", "A parked.example", "AAAA parked.example"]);
  });

  it("lets an address through when DNS cannot answer, so a failed check never stops someone being added", async () => {
    expect(await emailProblem("aisha@example.com", dns({ "example.com": { MX: null } }).lookup)).toBeNull();
    expect(await emailProblem("aisha@example.com", dns({ "example.com": { MX: { status: 2, answers: [] } } }).lookup)).toBeNull();
    expect(await emailProblem("aisha@example.com", dns({ "example.com": { MX: { status: 0, answers: [] }, A: null } }).lookup)).toBeNull();
  });

  it("does not check internationalised domain names", async () => {
    const { lookup, asked } = dns({});
    expect(await emailProblem("aisha@münchen.example", lookup)).toBeNull();
    expect(asked).toEqual([]);
  });

  it("cannot tell that one inbox at a real provider was never registered, and says nothing about it", async () => {
    // This is the honest limit: the address is well formed and the provider is real, so only a bounce can reveal it.
    expect(await emailProblem("a.name.nobody.registered@gmail.com", dns({ "gmail.com": MAIL }).lookup)).toBeNull();
  });

  it("asks for a valid address when there is no domain", async () => {
    expect(await emailProblem("no-at-sign", dns({}).lookup)).toBe("Enter a valid email address.");
  });
});
