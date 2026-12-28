import { describe, expect, it } from "vitest";
import { noteOf, quickDetails, quickDetailsSchema, quickPhone, quickSignupSchema, readQuickNote } from "@/modules/admission/quick";
import { groupByAcademy, preselected, type QuickCourse } from "@/modules/admission/quick-courses";

const id = "3f1c1f0e-8d0a-4b6e-9d3b-0a1b2c3d4e5f";
const ok = { course_id: id, full_name: "Ahmad Raza", gender: "male", country: "PK", phone: "0300 1234567", email: "ahmad@example.com", password: "correct-horse-1" };

describe("quickPhone", () => {
  it("reads a local number in the chosen country, forgiving spaces, dashes and the leading 0", () => {
    expect(quickPhone("PK", "0300 1234567")).toBe("+923001234567");
    expect(quickPhone("PK", "300-1234567")).toBe("+923001234567");
    expect(quickPhone("GB", "07911 123456")).toBe("+447911123456");
  });
  it("takes a number typed with + or 00 as international, whatever country was chosen", () => {
    expect(quickPhone("PK", "+971 50 123 4567")).toBe("+971501234567");
    expect(quickPhone("PK", "00971501234567")).toBe("+971501234567");
    expect(quickPhone("AE", "+92 300 1234567")).toBe("+923001234567");
  });
  it("refuses what cannot be a real number", () => {
    for (const bad of ["", "abc", "123", "+12", "+0300 1234567", "0300 12345678901234567"]) expect(quickPhone("PK", bad), bad).toBeNull();
  });
});

describe("quickSignupSchema", () => {
  it("accepts a complete form and keeps the number in international form", () => {
    const r = quickSignupSchema.safeParse(ok);
    expect(r.success).toBe(true);
    expect(r.data?.phone).toBe("+923001234567");
    expect(r.data?.country).toBe("PK");
  });
  it("needs a course, a name, a gender, a country, a number, an email and a long enough password", () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ course_id: "" }, "course_id"], [{ course_id: "not-a-course" }, "course_id"],
      [{ full_name: "A" }, "full_name"], [{ gender: "" }, "gender"], [{ gender: "other" }, "gender"],
      [{ country: "ZZ" }, "country"], [{ phone: "" }, "phone"], [{ phone: "12" }, "phone"],
      [{ email: "nope" }, "email"], [{ password: "short" }, "password"],
    ];
    for (const [patch, field] of cases) {
      const r = quickSignupSchema.safeParse({ ...ok, ...patch });
      expect(r.success, JSON.stringify(patch)).toBe(false);
      expect(r.error?.issues[0].path[0], JSON.stringify(patch)).toBe(field);
    }
  });
  it("trims the name and upper-cases the country", () => {
    const r = quickSignupSchema.safeParse({ ...ok, full_name: "  Ahmad Raza ", country: "pk" });
    expect(r.data?.full_name).toBe("Ahmad Raza");
    expect(r.data?.country).toBe("PK");
  });
});

describe("quickDetailsSchema (someone already signed in)", () => {
  it("does not ask for an email or a password", () => {
    const { email: _e, password: _p, ...signedIn } = ok;
    void _e; void _p;
    expect(quickDetailsSchema.safeParse(signedIn).success).toBe(true);
  });
});

describe("the note kept on the new account", () => {
  const note = noteOf(quickSignupSchema.parse(ok));
  it("holds only what is needed to finish later, never the email or the password", () => {
    expect(Object.keys(note).sort()).toEqual(["country", "course_id", "full_name", "gender", "phone"]);
  });
  it("is read back, and anything damaged is ignored", () => {
    expect(readQuickNote({ pending_admission: note })).toEqual(note);
    expect(readQuickNote({ pending_admission: { ...note, phone: "0300" } })).toBeNull();
    expect(readQuickNote({ pending_admission: { ...note, course_id: "x" } })).toBeNull();
    expect(readQuickNote({})).toBeNull();
    expect(readQuickNote(null)).toBeNull();
  });
  it("sends the academy only the gender and the country as extra answers", () => {
    expect(quickDetails(note)).toEqual({ gender: "male", country: "PK" });
  });
});

const course = (n: number, academy: string, mode: "open" | "admission" = "open"): QuickCourse =>
  ({ id: `id-${n}`, slug: `course-${n}`, title: `Course ${n}`, mode, fee_paisa: 0, fee_period: "one_time", academy: { slug: academy, name: `Academy ${academy}` } });

describe("grouping and preselecting courses", () => {
  const list = [course(1, "a"), course(2, "b"), course(3, "a", "admission")];
  it("groups by academy in the order academies first appear", () => {
    const g = groupByAcademy(list);
    expect(g.map((x) => x.academy)).toEqual(["Academy a", "Academy b"]);
    expect(g[0].courses.map((c) => c.id)).toEqual(["id-1", "id-3"]);
  });
  it("opens on the course named by id, or by academy and course address", () => {
    expect(preselected(list, { c: "id-2" })).toBe("id-2");
    expect(preselected(list, { academy: "a", course: "course-3" })).toBe("id-3");
  });
  it("ignores a course that is not on the list", () => {
    expect(preselected(list, { c: "nope" })).toBeNull();
    expect(preselected(list, { academy: "a", course: "nope" })).toBeNull();
    expect(preselected(list, {})).toBeNull();
    expect(preselected(list, { c: ["id-1"] })).toBeNull();
  });
});
