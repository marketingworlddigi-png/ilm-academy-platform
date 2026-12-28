import { describe, expect, it } from "vitest";
import { MAX_IMPORT_ROWS, parseStudentCsv, splitCsv } from "@/modules/academy-platform/student-csv";

const ok = (text: string) => {
  const r = parseStudentCsv(text);
  if ("error" in r) throw new Error(r.error);
  return r;
};

describe("splitCsv", () => {
  it("handles quotes, doubled quotes and line breaks inside a cell", () => {
    expect(splitCsv('a,"b, c","say ""hi""","line\nbreak"\r\nd,e,f,g')).toEqual([["a", "b, c", 'say "hi"', "line\nbreak"], ["d", "e", "f", "g"]]);
  });

  it("detects semicolons (Excel in many regions) and tabs (pasted from a sheet)", () => {
    expect(splitCsv("Name;Email\nAli;ali@example.com")).toEqual([["Name", "Email"], ["Ali", "ali@example.com"]]);
    expect(splitCsv("Name\tEmail\nAli\tali@example.com")).toEqual([["Name", "Email"], ["Ali", "ali@example.com"]]);
  });

  it("drops the byte order mark Excel adds", () => {
    expect(splitCsv(String.fromCharCode(0xfeff) + "Name,Email")[0][0]).toBe("Name");
  });
});

describe("parseStudentCsv", () => {
  it("finds the columns from the headings, in any order", () => {
    const r = ok("Phone,Student Name,E-mail\n0300 1234567,Ayesha Khan,Ayesha@Example.com\n");
    expect(r.rows).toEqual([{ name: "Ayesha Khan", email: "Ayesha@Example.com", phone: "0300 1234567" }]);
    expect(r.lineOf).toEqual([2]);
  });

  it("works without headings by recognising the column of email addresses", () => {
    const r = ok("Ayesha Khan,ayesha@example.com,0300 1234567\nBilal Ahmed,bilal@example.com,+92 321 7654321");
    expect(r.rows.map((x) => x.email)).toEqual(["ayesha@example.com", "bilal@example.com"]);
    expect(r.rows[0].name).toBe("Ayesha Khan");
    expect(r.rows[1].phone).toBe("+92 321 7654321");
  });

  it("keeps Urdu names and skips blank lines but counts them in line numbers", () => {
    const r = ok("Name,Email,Phone\n\nعائشہ خان,a@example.com,\nBilal,b@example.com,0300 1234567");
    expect(r.rows[0].name).toBe("عائشہ خان");
    expect(r.lineOf).toEqual([3, 4]);
  });

  it("removes the apostrophe Excel puts in front of a phone number", () => {
    expect(ok("Name,Email,Phone\nAli,ali@example.com,'03001234567").rows[0].phone).toBe("03001234567");
  });

  it("explains a file with no email column, an empty file and a file with only headings", () => {
    expect(parseStudentCsv("Name,Phone\nAli,0300 1234567")).toMatchObject({ error: expect.stringContaining("Email") });
    expect(parseStudentCsv("  \n \n")).toMatchObject({ error: expect.stringContaining("empty") });
    expect(parseStudentCsv("Name,Email,Phone")).toMatchObject({ error: expect.stringContaining("no students") });
  });

  it("refuses more rows than the database accepts", () => {
    const many = ["Name,Email"].concat(Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `S${i},s${i}@example.com`)).join("\n");
    expect(parseStudentCsv(many)).toMatchObject({ error: expect.stringContaining(String(MAX_IMPORT_ROWS)) });
    expect("rows" in parseStudentCsv(many.split("\n").slice(0, MAX_IMPORT_ROWS + 1).join("\n"))).toBe(true);
  });
});
