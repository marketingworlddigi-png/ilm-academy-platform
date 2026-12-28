import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COUNTRY_CURRENCY, CURRENCIES, CURRENCY_CODES, amountToMinor, convertCents, currencyForCountry, currencyLabel, currencyName, dollarsToCents, formatMoney } from "@/modules/academy-platform/currency";
import { LEGACY_CURRENCY, allMethodsFor, feeCurrency, studentMethodsFor, studentMethodsShown } from "@/modules/academy-platform/fees";
import { COUNTRIES } from "@/lib/auth/registration";
import { getT } from "@/lib/i18n/t";
import { noticeText } from "@/modules/notifications/copy";

const SQL = readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261221000051_multi_currency_fees.sql"), "utf8");
// Migration 53 replaces fee_currencies() and currency_for_country() (Bulgaria, Hungary and Romania), so those two are read from it.
const SQL53 = readFileSync(path.resolve(__dirname, "../../supabase/migrations/20261223000053_more_fee_currencies.sql"), "utf8");

describe("formatMoney", () => {
  it("writes whole amounts without decimals and others with two", () => {
    expect(formatMoney(150000, "USD")).toBe("$1,500");
    expect(formatMoney(150050, "USD")).toBe("$1,500.50");
    expect(formatMoney(5, "USD")).toBe("$0.05");
    expect(formatMoney(0, "USD")).toBe("$0");
  });

  it("uses the right symbol for each main currency and the code for the rest", () => {
    expect(formatMoney(2500, "GBP")).toBe("\u00a325");
    expect(formatMoney(2500, "EUR")).toBe("\u20ac25");
    expect(formatMoney(2500, "CAD")).toBe("CA$25");
    expect(formatMoney(2500, "AUD")).toBe("A$25");
    expect(formatMoney(2500, "NZD")).toBe("NZ$25");
    expect(formatMoney(150000, "PKR")).toBe("Rs 1,500");
    expect(formatMoney(2500, "SEK")).toBe("SEK 25");
    expect(formatMoney(2500, "AED")).toBe("AED 25");
  });

  it("treats a missing currency as US dollars and a missing amount as zero", () => {
    expect(formatMoney(2500, null)).toBe("$25");
    expect(formatMoney(2500, undefined)).toBe("$25");
    expect(formatMoney(2500, "")).toBe("$25");
    expect(formatMoney(null, "USD")).toBe("$0");
    expect(formatMoney(undefined, "GBP")).toBe("\u00a30");
  });

  it("matches the database's own wording for the same amounts", () => {
    // fmt_money in migration 51: '$' / chr(163) / chr(8364) / 'CA$' / 'A$' / 'NZ$' / 'Rs ' prefixes, otherwise 'CODE '.
    for (const code of ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "PKR"]) expect(SQL).toContain(`when '${code}' then`);
    expect(SQL).toContain("'CA$'");
    expect(SQL).toContain("'A$'");
    expect(SQL).toContain("'NZ$'");
    expect(SQL).toContain("'Rs '");
    expect(SQL).toContain("chr(163)");
    expect(SQL).toContain("chr(8364)");
  });
});

describe("amountToMinor", () => {
  it("reads plain amounts, with or without commas, symbols or a code", () => {
    expect(amountToMinor("25")).toBe(2500);
    expect(amountToMinor("49.50")).toBe(4950);
    expect(amountToMinor("1,500")).toBe(150000);
    expect(amountToMinor("$25")).toBe(2500);
    expect(amountToMinor("Rs 2500")).toBe(250000);
    expect(amountToMinor("Rs. 2,500")).toBe(250000);
    expect(amountToMinor("GBP 30")).toBe(3000);
    expect(amountToMinor("30 GBP")).toBe(3000);
    expect(amountToMinor("  12.5 ")).toBe(1250);
  });

  it("refuses anything that is not one clear amount", () => {
    for (const bad of ["", "abc", "12.345", "1.2.3", "--5", "25 and 30", "$", "10 dollars", "-5", null, undefined, 25, {}]) {
      expect(Number.isNaN(amountToMinor(bad)), `${String(bad)}`).toBe(true);
    }
  });

  it("is the same function for dollars as for any other currency", () => {
    expect(dollarsToCents("$99.99")).toBe(9999);
    expect(dollarsToCents).toBe(amountToMinor);
  });

  it("does not drift on amounts that are awkward in floating point", () => {
    expect(amountToMinor("0.29")).toBe(29);
    expect(amountToMinor("1.15")).toBe(115);
    expect(amountToMinor("19.99")).toBe(1999);
  });
});

describe("convertCents", () => {
  it("rounds half away from zero, as the database does", () => {
    expect(convertCents(2500, 0.79)).toBe(1975);
    expect(convertCents(2500, 280)).toBe(700000);
    expect(convertCents(1, 0.5)).toBe(1);
    expect(convertCents(1, 0.49)).toBe(0);
    expect(convertCents(3, 0.5)).toBe(2);
  });
});

describe("country to currency", () => {
  it("bills each main market in its own currency", () => {
    expect(currencyForCountry("US")).toBe("USD");
    expect(currencyForCountry("GB")).toBe("GBP");
    expect(currencyForCountry("CA")).toBe("CAD");
    expect(currencyForCountry("AU")).toBe("AUD");
    expect(currencyForCountry("PK")).toBe("PKR");
    expect(currencyForCountry("DE")).toBe("EUR");
    expect(currencyForCountry("IE")).toBe("EUR");
  });

  it("falls back to US dollars for a missing, odd or unlisted country", () => {
    expect(currencyForCountry(null)).toBe("USD");
    expect(currencyForCountry(undefined)).toBe("USD");
    expect(currencyForCountry("")).toBe("USD");
    expect(currencyForCountry("ZZ")).toBe("USD");
    expect(currencyForCountry("JP")).toBe("USD");
  });

  it("bills Bulgaria in euros, Hungary in forints and Romania in lei", () => {
    expect(currencyForCountry("BG")).toBe("EUR");
    expect(currencyForCountry("HU")).toBe("HUF");
    expect(currencyForCountry("RO")).toBe("RON");
    expect(currencyName("HUF")).toBe("Hungarian forint");
    expect(currencyName("RON")).toBe("Romanian leu");
    expect(formatMoney(150000, "HUF")).toBe("HUF 1,500");
  });

  it("ignores letter case", () => {
    expect(currencyForCountry("gb")).toBe("GBP");
  });

  it("only ever gives a currency an academy can bill in", () => {
    for (const code of new Set(Object.values(COUNTRY_CURRENCY))) expect(CURRENCY_CODES).toContain(code);
  });

  it("has a name and a label for every currency", () => {
    expect(CURRENCIES).toHaveLength(26);
    expect(new Set(CURRENCY_CODES).size).toBe(26);
    expect(currencyName("GBP")).toBe("British pound");
    expect(currencyName("XXX")).toBe("XXX");
    expect(currencyLabel("CAD")).toBe("Canadian dollar (CAD)");
  });
});

describe("the TypeScript tables match migrations 51 and 53", () => {
  it("lists exactly the same billing currencies, in the same order", () => {
    const m = /create or replace function public\.fee_currencies\(\)[\s\S]*?array\[([^\]]+)\]/.exec(SQL53);
    expect(m).not.toBeNull();
    const sqlCodes = [...m![1].matchAll(/'([A-Z]{3})'/g)].map((x) => x[1]);
    expect(sqlCodes).toEqual(CURRENCY_CODES);
  });

  it("maps exactly the same countries to the same currencies", () => {
    const body = /function public\.currency_for_country[\s\S]*?end\s*;/.exec(SQL53);
    expect(body).not.toBeNull();
    const pairs = [...body![0].matchAll(/when '([A-Z]{2})' then '([A-Z]{3})'/g)].map((x) => [x[1], x[2]] as const);
    expect(pairs.length).toBeGreaterThan(40);
    expect(Object.fromEntries(pairs)).toEqual(COUNTRY_CURRENCY);
    expect(body![0]).toMatch(/else 'USD'/);
  });
});

describe("the sign-up country list", () => {
  const codes = COUNTRIES.map((c) => c[0]);

  it("has no duplicates and keeps 'Another country' last", () => {
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes[codes.length - 1]).toBe("ZZ");
  });

  it("covers every country that has its own billing currency except the smaller euro countries", () => {
    for (const c of ["US", "GB", "CA", "AU", "NZ", "IE", "DE", "FR", "NL", "BE", "ES", "IT", "SE", "NO", "DK", "CH", "AT", "PT", "FI", "GR", "PL", "CZ", "HU", "RO", "BG", "LU", "MT", "AE", "SA", "QA", "PK", "IN", "BD", "MY", "SG", "ZA", "TR", "EG", "NG"]) {
      expect(codes, c).toContain(c);
    }
  });

  it("only offers countries the fee system understands (or the US-dollar fallback)", () => {
    for (const c of codes) expect(c === "ZZ" || COUNTRY_CURRENCY[c], c).toBeTruthy();
  });
});

describe("fee helpers", () => {
  it("treats a fee with no currency (before migration 51) as rupees", () => {
    expect(LEGACY_CURRENCY).toBe("PKR");
    expect(feeCurrency({})).toBe("PKR");
    expect(feeCurrency({ currency: null })).toBe("PKR");
    expect(feeCurrency(null)).toBe("PKR");
    expect(feeCurrency({ currency: "GBP" })).toBe("GBP");
  });

  it("offers only the payment methods that make sense for the currency", () => {
    const usd = studentMethodsFor("USD"), cad = studentMethodsFor("CAD"), pkr = studentMethodsFor("PKR"), gbp = studentMethodsFor("GBP");
    expect(usd).toContain("zelle");
    expect(usd).not.toContain("interac");
    expect(usd).not.toContain("jazzcash");
    expect(cad).toContain("interac");
    expect(cad).not.toContain("zelle");
    expect(pkr).toEqual(expect.arrayContaining(["jazzcash", "easypaisa"]));
    expect(pkr).not.toContain("zelle");
    expect(gbp).toEqual(["bank_transfer", "payoneer", "paypal", "wise", "card", "other"]);
    expect(pkr).toContain("payoneer");
  });

  it("shows a student only the ways to pay that the one-academy site takes", () => {
    // Academy mode: bank transfer, Payoneer and Other (plus the Pakistani wallets for rupee fees). No PayPal, Wise, Zelle, Interac or card.
    expect(studentMethodsShown("USD", true)).toEqual(["bank_transfer", "payoneer", "other"]);
    expect(studentMethodsShown("CAD", true)).toEqual(["bank_transfer", "payoneer", "other"]);
    expect(studentMethodsShown("GBP", true)).toEqual(["bank_transfer", "payoneer", "other"]);
    expect(studentMethodsShown("PKR", true)).toEqual(["bank_transfer", "payoneer", "jazzcash", "easypaisa", "other"]);
    // Platform mode keeps the full list for each currency.
    expect(studentMethodsShown("USD", false)).toEqual(studentMethodsFor("USD"));
    expect(studentMethodsShown("USD", false)).toEqual(expect.arrayContaining(["paypal", "wise", "zelle", "card"]));
    // The academy can still record any method it actually received.
    expect(allMethodsFor("USD")).toEqual(expect.arrayContaining(["cash", "paypal", "wise", "zelle", "card"]));
  });

  it("lets the academy add cash on top of what a student can pick", () => {
    expect(allMethodsFor("GBP")[0]).toBe("cash");
    expect(allMethodsFor("GBP").slice(1)).toEqual(studentMethodsFor("GBP"));
  });
});

describe("notification amounts", () => {
  const en = getT("en-pk");
  const due = { kind: "fee_due", title: "stored", body: null as string | null, params: { title: "Tuition", balance_paisa: 2500, due_on: "2026-12-05", installment_no: 1, installment_of: 1 } };

  it("writes the amount in the fee's own currency", () => {
    expect(noticeText(en, { ...due, params: { ...due.params, currency: "GBP" } }).title).toBe("Due soon: Tuition (\u00a325)");
    expect(noticeText(en, { ...due, params: { ...due.params, currency: "CAD" } }).title).toBe("Due soon: Tuition (CA$25)");
    expect(noticeText(en, { ...due, params: { ...due.params, currency: "USD" } }).title).toBe("Due soon: Tuition ($25)");
  });

  it("keeps rupees for notices written before fees had a currency", () => {
    expect(noticeText(en, due).title).toBe("Due soon: Tuition (Rs 25)");
  });

  it("applies the same rule to a new fee and to a payment received", () => {
    const nf = noticeText(en, { kind: "fee_new", title: "x", body: null, params: { title: "Tuition", amount_paisa: 4950, due_on: "2026-12-05", installments: 1, currency: "EUR" } });
    expect(nf.body).toContain("\u20ac49.50");
    const pr = noticeText(en, { kind: "payment_received", title: "x", body: null, params: { title: "Tuition", amount_paisa: 4950, receipt_no: "R-1", currency: "AUD" } });
    expect(`${pr.title} ${pr.body ?? ""}`).toContain("A$49.50");
  });
});
