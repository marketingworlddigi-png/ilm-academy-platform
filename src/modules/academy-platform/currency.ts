// Fee currencies. The academy prices in US dollars; each student is billed in the currency of their own country.
// This file is plain (no server-only code) so pages, actions and tests can all use it. The country-to-currency table and the money
// wording mirror migrations 51 and 53 (currency_for_country, fee_currencies and fmt_money; 53 added Bulgaria, Hungary and Romania);
// tests/unit/currency.test.ts compares the two so they cannot drift.

export type CurrencyInfo = { code: string; name: string };

/** Every currency an academy can bill in, in the order the exchange-rate screen lists them. All have two decimal places. */
export const CURRENCIES: CurrencyInfo[] = [
  { code: "USD", name: "US dollar" }, { code: "GBP", name: "British pound" }, { code: "CAD", name: "Canadian dollar" },
  { code: "EUR", name: "Euro" }, { code: "AUD", name: "Australian dollar" }, { code: "NZD", name: "New Zealand dollar" },
  { code: "CHF", name: "Swiss franc" }, { code: "SEK", name: "Swedish krona" }, { code: "NOK", name: "Norwegian krone" },
  { code: "DKK", name: "Danish krone" }, { code: "PLN", name: "Polish zloty" }, { code: "CZK", name: "Czech koruna" },
  { code: "AED", name: "UAE dirham" }, { code: "SAR", name: "Saudi riyal" }, { code: "QAR", name: "Qatari riyal" },
  { code: "PKR", name: "Pakistani rupee" }, { code: "INR", name: "Indian rupee" }, { code: "BDT", name: "Bangladeshi taka" },
  { code: "MYR", name: "Malaysian ringgit" }, { code: "SGD", name: "Singapore dollar" }, { code: "ZAR", name: "South African rand" },
  { code: "TRY", name: "Turkish lira" }, { code: "EGP", name: "Egyptian pound" }, { code: "NGN", name: "Nigerian naira" },
  { code: "HUF", name: "Hungarian forint" }, { code: "RON", name: "Romanian leu" },
];

export const CURRENCY_CODES: string[] = CURRENCIES.map((c) => c.code);

export const currencyName = (code: string): string => CURRENCIES.find((c) => c.code === code)?.name ?? code;

/** The euro countries. Bulgaria began using the euro on 1 January 2026. */
const EURO_COUNTRIES = ["AT", "BE", "BG", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"];

/** Country (two letters) to currency. A missing or unlisted country is billed in US dollars. */
export const COUNTRY_CURRENCY: Record<string, string> = {
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON",
  ...Object.fromEntries(EURO_COUNTRIES.map((c) => [c, "EUR"])),
  AE: "AED", SA: "SAR", QA: "QAR", PK: "PKR", IN: "INR", BD: "BDT", MY: "MYR", SG: "SGD", ZA: "ZAR", TR: "TRY", EG: "EGP", NG: "NGN",
};

export const currencyForCountry = (country: string | null | undefined): string => COUNTRY_CURRENCY[(country ?? "").toUpperCase()] ?? "USD";

const PREFIX: Record<string, string> = { USD: "$", GBP: "\u00a3", EUR: "\u20ac", CAD: "CA$", AUD: "A$", NZD: "NZ$", PKR: "Rs " };

/** "$1,500", "$1,500.50", "£1,500", "CA$1,500", "Rs 1,500", "SEK 1,500": the same wording the database puts in its own messages. */
export function formatMoney(minor: number | null | undefined, currency: string | null | undefined): string {
  const cur = currency || "USD";
  const n = Math.round(minor ?? 0);
  const whole = n % 100 === 0;
  const text = (n / 100).toLocaleString("en-US", whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${PREFIX[cur] ?? `${cur} `}${text}`;
}

/** An amount typed in any currency ("$25", "1,500", "49.50", "Rs 2500", "GBP 30", "30 GBP") becomes whole minor units (cents, pence,
 *  paisa). A symbol or code before or after the number is ignored; anything else is NaN, which no amount check accepts. */
export function amountToMinor(v: unknown): number {
  if (typeof v !== "string") return Number.NaN;
  const m = /^[^\d.-]*(\d+(?:\.\d{1,2})?)[a-z]{0,3}$/i.exec(v.replace(/[,\s]/g, "").replace(/^rs\./i, "rs"));
  return m ? Math.round(Number(m[1]) * 100) : Number.NaN;
}

/** US dollars typed as "$25", "1,500" or "49.50" become whole cents. Same rules as amountToMinor. */
export const dollarsToCents = amountToMinor;

/** An amount in US cents in another currency's minor units, rounded the way the database does it (round half away from zero). */
export const convertCents = (usdCents: number, perUsd: number): number => Math.round(usdCents * perUsd);

/** The currency a student with this country would be billed in, plus a plain label for it, for the charge screen. */
export const currencyLabel = (code: string): string => `${currencyName(code)} (${code})`;
