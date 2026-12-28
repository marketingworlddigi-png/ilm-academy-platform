/**
 * The countries offered in the phone field of the public forms, and the checks on a number.
 *
 * One list serves the browser (the country picker, with a flag for each) and the server action (which checks what arrives again, because
 * the browser can be bypassed). `min` and `max` are the digits of the number itself, not counting the country code and not counting the
 * 0 people type in front of a local number (so a United Kingdom mobile is 10 digits: 7700 900123). Ranges follow each country's numbering
 * plan for mobiles and common landlines; a few countries allow a short range because their numbers differ in length.
 *
 * Flags are the small SVG files in public/flags (MIT licence, see public/flags/LICENSE.txt), named by lower-case country code.
 */
export type PhoneCountry = {
  iso: string; name: string; dial: string; min: number; max: number;
  /** Italy keeps the 0 at the front of a landline number; everywhere else it is the "dial from inside the country" prefix and is dropped. */
  keepZero?: boolean;
};

const c = (iso: string, name: string, dial: string, min: number, max = min, keepZero = false): PhoneCountry => ({ iso, name, dial, min, max, ...(keepZero ? { keepZero } : {}) });

/** The four places the academy serves most, shown first. */
export const PINNED_ISO = ["US", "CA", "GB", "AU"] as const;

const REST: PhoneCountry[] = [
  // Africa
  c("DZ", "Algeria", "213", 8, 9), c("AO", "Angola", "244", 9), c("BJ", "Benin", "229", 8, 10), c("BW", "Botswana", "267", 7, 8),
  c("BF", "Burkina Faso", "226", 8), c("BI", "Burundi", "257", 8), c("CM", "Cameroon", "237", 8, 9), c("CV", "Cabo Verde", "238", 7),
  c("CF", "Central African Republic", "236", 8), c("TD", "Chad", "235", 8), c("KM", "Comoros", "269", 7), c("CG", "Republic of the Congo", "242", 9),
  c("CD", "DR Congo", "243", 7, 9), c("CI", "Côte d'Ivoire", "225", 8, 10), c("DJ", "Djibouti", "253", 8), c("EG", "Egypt", "20", 9, 10),
  c("GQ", "Equatorial Guinea", "240", 9), c("ER", "Eritrea", "291", 7), c("SZ", "Eswatini", "268", 8), c("ET", "Ethiopia", "251", 9),
  c("GA", "Gabon", "241", 7, 8), c("GM", "Gambia", "220", 7), c("GH", "Ghana", "233", 9), c("GN", "Guinea", "224", 8, 9),
  c("GW", "Guinea-Bissau", "245", 7, 9), c("KE", "Kenya", "254", 9, 10), c("LS", "Lesotho", "266", 8), c("LR", "Liberia", "231", 7, 9),
  c("LY", "Libya", "218", 8, 10), c("MG", "Madagascar", "261", 9), c("MW", "Malawi", "265", 7, 9), c("ML", "Mali", "223", 8),
  c("MR", "Mauritania", "222", 8), c("MU", "Mauritius", "230", 7, 8), c("MA", "Morocco", "212", 9), c("MZ", "Mozambique", "258", 8, 9),
  c("NA", "Namibia", "264", 7, 9), c("NE", "Niger", "227", 8), c("NG", "Nigeria", "234", 8, 10), c("RW", "Rwanda", "250", 9),
  c("ST", "São Tomé and Príncipe", "239", 7), c("SN", "Senegal", "221", 9), c("SC", "Seychelles", "248", 7), c("SL", "Sierra Leone", "232", 8),
  c("SO", "Somalia", "252", 7, 9), c("ZA", "South Africa", "27", 9), c("SS", "South Sudan", "211", 9), c("SD", "Sudan", "249", 9),
  c("TZ", "Tanzania", "255", 9), c("TG", "Togo", "228", 8), c("TN", "Tunisia", "216", 8), c("UG", "Uganda", "256", 9),
  c("ZM", "Zambia", "260", 9), c("ZW", "Zimbabwe", "263", 9, 10),
  // Asia and the Middle East
  c("AF", "Afghanistan", "93", 9), c("AM", "Armenia", "374", 8), c("AZ", "Azerbaijan", "994", 9), c("BH", "Bahrain", "973", 8),
  c("BD", "Bangladesh", "880", 8, 10), c("BT", "Bhutan", "975", 7, 8), c("BN", "Brunei", "673", 7), c("KH", "Cambodia", "855", 8, 9),
  c("CN", "China", "86", 10, 11), c("CY", "Cyprus", "357", 8), c("GE", "Georgia", "995", 9), c("HK", "Hong Kong", "852", 8),
  c("IN", "India", "91", 10), c("ID", "Indonesia", "62", 9, 12), c("IR", "Iran", "98", 10), c("IQ", "Iraq", "964", 8, 10),
  c("IL", "Israel", "972", 8, 9), c("JP", "Japan", "81", 9, 10), c("JO", "Jordan", "962", 8, 9), c("KZ", "Kazakhstan", "7", 10),
  c("KW", "Kuwait", "965", 8), c("KG", "Kyrgyzstan", "996", 9), c("LA", "Laos", "856", 8, 10), c("LB", "Lebanon", "961", 7, 8),
  c("MO", "Macao", "853", 8), c("MY", "Malaysia", "60", 9, 10), c("MV", "Maldives", "960", 7), c("MN", "Mongolia", "976", 8),
  c("MM", "Myanmar", "95", 7, 10), c("NP", "Nepal", "977", 8, 10), c("OM", "Oman", "968", 8), c("PK", "Pakistan", "92", 9, 10),
  c("PS", "Palestine", "970", 8, 9), c("PH", "Philippines", "63", 8, 10), c("QA", "Qatar", "974", 8), c("SA", "Saudi Arabia", "966", 9),
  c("SG", "Singapore", "65", 8), c("KR", "South Korea", "82", 8, 11), c("LK", "Sri Lanka", "94", 9), c("SY", "Syria", "963", 8, 10),
  c("TW", "Taiwan", "886", 8, 9), c("TJ", "Tajikistan", "992", 9), c("TH", "Thailand", "66", 8, 9), c("TL", "Timor-Leste", "670", 7, 8),
  c("TR", "Turkey", "90", 10), c("TM", "Turkmenistan", "993", 8), c("AE", "United Arab Emirates", "971", 8, 9), c("UZ", "Uzbekistan", "998", 9),
  c("VN", "Vietnam", "84", 9, 10), c("YE", "Yemen", "967", 7, 9),
  // Europe
  c("AL", "Albania", "355", 8, 9), c("AD", "Andorra", "376", 6, 9), c("AT", "Austria", "43", 10, 12), c("BY", "Belarus", "375", 9, 10),
  c("BE", "Belgium", "32", 8, 9), c("BA", "Bosnia and Herzegovina", "387", 8, 9), c("BG", "Bulgaria", "359", 8, 9), c("HR", "Croatia", "385", 8, 9),
  c("CZ", "Czechia", "420", 9), c("DK", "Denmark", "45", 8), c("EE", "Estonia", "372", 7, 8), c("FI", "Finland", "358", 9, 10),
  c("FR", "France", "33", 9), c("DE", "Germany", "49", 10, 11), c("GR", "Greece", "30", 10), c("HU", "Hungary", "36", 8, 9),
  c("IS", "Iceland", "354", 7), c("IE", "Ireland", "353", 7, 9), c("IT", "Italy", "39", 9, 10, true), c("XK", "Kosovo", "383", 8, 9),
  c("LV", "Latvia", "371", 8), c("LI", "Liechtenstein", "423", 7, 9), c("LT", "Lithuania", "370", 8), c("LU", "Luxembourg", "352", 6, 11),
  c("MT", "Malta", "356", 8), c("MD", "Moldova", "373", 8), c("MC", "Monaco", "377", 8, 9), c("ME", "Montenegro", "382", 8, 9),
  c("NL", "Netherlands", "31", 9), c("MK", "North Macedonia", "389", 8), c("NO", "Norway", "47", 8), c("PL", "Poland", "48", 9),
  c("PT", "Portugal", "351", 9), c("RO", "Romania", "40", 9), c("RU", "Russia", "7", 10), c("SM", "San Marino", "378", 6, 10),
  c("RS", "Serbia", "381", 8, 9), c("SK", "Slovakia", "421", 9), c("SI", "Slovenia", "386", 8), c("ES", "Spain", "34", 9),
  c("SE", "Sweden", "46", 7, 10), c("CH", "Switzerland", "41", 9), c("UA", "Ukraine", "380", 9),
  // The Americas. The Caribbean islands share the code +1 with the United States and Canada, so their numbers are the usual 10 digits.
  c("AG", "Antigua and Barbuda", "1", 10), c("AR", "Argentina", "54", 10, 11), c("BS", "Bahamas", "1", 10), c("BB", "Barbados", "1", 10),
  c("BZ", "Belize", "501", 7), c("BO", "Bolivia", "591", 8), c("BR", "Brazil", "55", 10, 11), c("CL", "Chile", "56", 9),
  c("CO", "Colombia", "57", 8, 10), c("CR", "Costa Rica", "506", 8), c("CU", "Cuba", "53", 6, 8), c("DM", "Dominica", "1", 10),
  c("DO", "Dominican Republic", "1", 10), c("EC", "Ecuador", "593", 8, 9), c("SV", "El Salvador", "503", 8), c("GD", "Grenada", "1", 10),
  c("GT", "Guatemala", "502", 8), c("GY", "Guyana", "592", 7), c("HT", "Haiti", "509", 8), c("HN", "Honduras", "504", 8),
  c("JM", "Jamaica", "1", 10), c("MX", "Mexico", "52", 10, 11), c("NI", "Nicaragua", "505", 8), c("PA", "Panama", "507", 7, 8),
  c("PY", "Paraguay", "595", 8, 9), c("PE", "Peru", "51", 8, 9), c("KN", "Saint Kitts and Nevis", "1", 10), c("LC", "Saint Lucia", "1", 10),
  c("VC", "Saint Vincent and the Grenadines", "1", 10), c("SR", "Suriname", "597", 6, 7), c("TT", "Trinidad and Tobago", "1", 10),
  c("UY", "Uruguay", "598", 7, 9), c("VE", "Venezuela", "58", 10),
  // Oceania
  c("FJ", "Fiji", "679", 7), c("KI", "Kiribati", "686", 8), c("MH", "Marshall Islands", "692", 7), c("FM", "Micronesia", "691", 7),
  c("NR", "Nauru", "674", 7), c("NZ", "New Zealand", "64", 8, 10), c("PW", "Palau", "680", 7), c("PG", "Papua New Guinea", "675", 7, 8),
  c("WS", "Samoa", "685", 7), c("SB", "Solomon Islands", "677", 7), c("TO", "Tonga", "676", 7), c("TV", "Tuvalu", "688", 7),
  c("VU", "Vanuatu", "678", 7),
];

const PINNED: PhoneCountry[] = [c("US", "United States", "1", 10), c("CA", "Canada", "1", 10), c("GB", "United Kingdom", "44", 9, 10), c("AU", "Australia", "61", 9)];

/** Pinned countries first, then the rest in alphabetical order. */
export const PHONE_COUNTRIES: PhoneCountry[] = [...PINNED, ...REST.slice().sort((a, b) => a.name.localeCompare(b.name))];

export const countryByIso = (iso: string): PhoneCountry | undefined => PHONE_COUNTRIES.find((x) => x.iso === iso);
export const DEFAULT_COUNTRY: PhoneCountry = PINNED[0];
export const flagSrc = (iso: string): string => `/flags/${iso.toLowerCase()}.svg`;

/** Lower case without accents, so "cote" finds "Côte d'Ivoire" and "sao" finds "São Tomé". */
export const plain = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Other names people type for a country. The picker searches these as well as the name, the code and the two-letter code. */
const ALSO_KNOWN_AS: Record<string, string> = {
  US: "usa america", GB: "uk britain england scotland wales northern ireland", AE: "uae emirates dubai abu dhabi sharjah", NL: "holland",
  CI: "ivory coast", MM: "burma", CV: "cape verde", SZ: "swaziland", TL: "east timor", CZ: "czech republic", TR: "turkiye",
  CD: "congo kinshasa democratic republic", CG: "congo brazzaville", KR: "korea", RU: "russian federation", SY: "syrian",
  PS: "gaza west bank", HK: "hongkong", BA: "bosnia", TT: "trinidad tobago", AG: "antigua", KN: "st kitts nevis", VC: "st vincent",
  LC: "st lucia", ST: "sao tome principe", PG: "png", VN: "viet nam", LA: "lao", BN: "darussalam",
};

/** Whether a country belongs in the picker's list for what was typed. `q` is already plain() and without a leading +. */
export function countryMatches(x: PhoneCountry, q: string): boolean {
  if (!q) return true;
  return plain(x.name).includes(q) || (ALSO_KNOWN_AS[x.iso] ?? "").includes(q) || x.dial.startsWith(q) || x.iso.toLowerCase() === q;
}

/** How well a country that matched fits what was typed: 0 = the two-letter code or a whole other name ("uk", "uae"), 1 = the name starts with it, 2 = the rest. */
export function countryRank(x: PhoneCountry, q: string): 0 | 1 | 2 {
  if (x.iso.toLowerCase() === q || (ALSO_KNOWN_AS[x.iso] ?? "").split(" ").includes(q)) return 0;
  return plain(x.name).startsWith(q) ? 1 : 2;
}

export const digitsOf = (s: string): string => s.replace(/\D/g, "");

/** The digits of the number itself as they will be saved: only digits, and the 0 that people type in front of a local number removed. */
export function nationalDigits(country: PhoneCountry, raw: string): string {
  const d = digitsOf(raw);
  // In the United States and Canada people often dial a 1 first (1 555 123 4567); it is the country code, not part of the number.
  if (country.dial === "1") return d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  return country.keepZero ? d : d.replace(/^0+/, "");
}

/** "10 digits", or "9 to 10 digits". */
export function digitRange(country: PhoneCountry): string {
  return country.min === country.max ? `${country.min} digits` : `${country.min} to ${country.max} digits`;
}

/** Whether people in this country usually type a 0 in front of a local number, so the form can say it is not needed. */
export const dropsFirstZero = (country: PhoneCountry): boolean => country.dial !== "1" && !country.keepZero;

/** What is wrong with the number typed for this country, in plain words; null when it is fine. An empty number is fine (the field is optional). */
export function checkNational(country: PhoneCountry, raw: string): string | null {
  if (!digitsOf(raw)) return null;
  const n = nationalDigits(country, raw);
  if (n.length >= country.min && n.length <= country.max) return null;
  return `Enter ${digitRange(country)} for ${country.name}.${dropsFirstZero(country) ? " Leave out the first 0 if there is one." : ""}`;
}

/** The number as it is saved and sent: a plus, the country code, a space, then the digits. WhatsApp and phone links work from this form. */
export const composePhone = (country: PhoneCountry, raw: string): string => `+${country.dial} ${nationalDigits(country, raw)}`;

/**
 * Splits a number that starts with + (or 00) into its country and the rest, by the longest country code that matches.
 * Strict (the default) only accepts a split whose length fits that country; loose also accepts a half-typed number, so a paste into the
 * field can switch the country picker. `prefer` settles a code two countries share (the United States and Canada both use 1).
 */
export function splitInternational(raw: string, opts: { loose?: boolean; prefer?: string } = {}): { country: PhoneCountry; national: string } | null {
  const t = raw.trim();
  if (!/^(\+|00)/.test(t)) return null;
  const all = digitsOf(t.startsWith("+") ? t : t.slice(2));
  let loose: { country: PhoneCountry; national: string } | null = null;
  for (const len of [3, 2, 1]) {
    const dial = all.slice(0, len);
    if (dial.length < len) continue;
    const matches = PHONE_COUNTRIES.filter((x) => x.dial === dial);
    if (!matches.length) continue;
    const national = all.slice(len);
    const ordered = [...matches].sort((a, b) => Number(b.iso === opts.prefer) - Number(a.iso === opts.prefer));
    const fit = ordered.find((x) => checkNational(x, national) === null && digitsOf(national) !== "");
    if (fit) return { country: fit, national: nationalDigits(fit, national) };
    loose ??= { country: ordered[0], national: nationalDigits(ordered[0], national) };
  }
  return opts.loose ? loose : null;
}

export type PhoneCheck = { ok: true; value: string | null } | { ok: false; message: string };
export const PHONE_MESSAGE = "Enter a valid phone or WhatsApp number, or leave it empty";
const BAD_PHONE = PHONE_MESSAGE;

/** The server's check on what arrived: empty is fine, otherwise a country code and a number of the right length. Returns the saved form. */
export function checkPhone(raw: string | null | undefined): PhoneCheck {
  const t = (raw ?? "").trim();
  if (!t) return { ok: true, value: null };
  if (!/^(\+|00)[0-9 ()-]{6,24}$/.test(t)) return { ok: false, message: BAD_PHONE };
  const s = splitInternational(t);
  if (!s) return { ok: false, message: BAD_PHONE };
  return { ok: true, value: composePhone(s.country, s.national) };
}
