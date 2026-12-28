// Reads the spreadsheet an academy exports from Excel or Google Sheets and turns it into the list of students the database expects.
// Pure functions, no server code, so it is easy to test and safe to share. The database checks every row again; this only does the
// reading: finding the columns, undoing spreadsheet quirks and keeping the line number so a problem can point at the right row.

export const MAX_IMPORT_ROWS = 500;

export type ImportRow = { name: string; email: string; phone: string };
export type ParsedImport = { rows: ImportRow[]; lineOf: number[] } | { error: string };

/** What the import form shows after it was sent. `problems` are the rows that were skipped, numbered by line of the person's own file. */
export type ImportState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; rows: number; joined: number; waiting: number; skipped: number; problems: { line: number; email: string; reason: string }[] };

/** Splits CSV text into rows of cells: quotes, doubled quotes, line breaks inside quotes, and a comma, semicolon or tab between cells. */
export function splitCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  // Excel in many regions saves with semicolons, and "paste from a sheet" gives tabs. Whichever is most common in the first line wins.
  const first = src.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => first.split(ch).length - 1;
  const sep = ([["\t", count("\t")], [";", count(";")], [",", count(",")]] as const).reduce((best, c) => (c[1] > best[1] ? c : best), [",", 0] as readonly [string, number])[0];

  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

const HEADER: Record<keyof ImportRow, RegExp> = {
  name: /^(full\s*name|student(\s*name)?|name|naam|نام)$/i,
  email: /^(e-?mail(\s*address)?|mail|email\s*id|ای\s*میل)$/i,
  phone: /^(phone(\s*(no|number))?|mobile(\s*(no|number))?|whatsapp(\s*(no|number))?|contact(\s*(no|number))?|cell|tel(ephone)?|فون|موبائل)$/i,
};

const looksLikeEmail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim());

/** Excel keeps phone numbers as text by putting an apostrophe in front, and often leaves stray spaces. */
const cleanCell = (v: string | undefined) => (v ?? "").replace(/^'+/, "").trim();

export function parseStudentCsv(text: string): ParsedImport {
  const table = splitCsv(text).map((r, i) => ({ cells: r.map(cleanCell), line: i + 1 })).filter((r) => r.cells.some((c) => c !== ""));
  if (table.length === 0) return { error: "The file is empty. Add one student on each line, with a name, an email address and a phone number." };

  // Which column is which. A header row (any cell that says "email") decides it; otherwise the column full of email addresses is the email.
  const head = table[0].cells;
  const named = (k: keyof ImportRow) => head.findIndex((c) => HEADER[k].test(c));
  let hasHeader = head.some((c) => HEADER.email.test(c));
  let at: Record<keyof ImportRow, number> = { name: named("name"), email: named("email"), phone: named("phone") };

  if (!hasHeader) {
    const width = Math.max(...table.map((r) => r.cells.length));
    const emailCol = Array.from({ length: width }, (_, c) => c).find((c) => table.filter((r) => looksLikeEmail(r.cells[c] ?? "")).length * 2 > table.length);
    if (emailCol === undefined) return { error: "No column of email addresses was found. Put each student's email address in one column, and add a first line with the headings Name, Email and Phone." };
    const rest = Array.from({ length: width }, (_, c) => c).filter((c) => c !== emailCol);
    const digits = (c: number) => table.filter((r) => /^\+?[0-9 ()-]{7,20}$/.test(r.cells[c] ?? "")).length;
    const phoneCol = rest.find((c) => digits(c) * 2 > table.length) ?? -1;
    const nameCol = rest.find((c) => c !== phoneCol) ?? -1;
    at = { name: nameCol, email: emailCol, phone: phoneCol };
    hasHeader = false;
  }
  if (at.email < 0) return { error: "No Email column was found. The first line should have the headings Name, Email and Phone." };

  const body = hasHeader ? table.slice(1) : table;
  if (body.length === 0) return { error: "The file has headings but no students under them." };
  if (body.length > MAX_IMPORT_ROWS) return { error: `The file has ${body.length} students. Import up to ${MAX_IMPORT_ROWS} at a time, then import the rest in another file.` };

  const pick = (cells: string[], i: number) => (i >= 0 ? (cells[i] ?? "") : "");
  return {
    rows: body.map((r) => ({ name: pick(r.cells, at.name), email: pick(r.cells, at.email), phone: pick(r.cells, at.phone) })),
    lineOf: body.map((r) => r.line),
  };
}
