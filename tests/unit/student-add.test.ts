import { describe, expect, it } from "vitest";
import {
  addedMessage, asGender, asRelation, checkEdit, checkStudent, editArgs, familyAddedMessage, familyBadge, FAMILY_RELATIONS, needsChoice, NO_FIELDS, readAddStudent,
  readDecision, readEditStudent, sameName, studentRow, type AddStudentFields, type EditStudentFields,
} from "@/modules/academy-platform/student-add";

const ok: AddStudentFields = { ...NO_FIELDS, name: "Ayesha Khan", email: "ayesha@example.com", phone: "+44 7700 900123" };
const form = (o: Record<string, string>) => { const fd = new FormData(); for (const [k, v] of Object.entries(o)) fd.set(k, v); return fd; };

describe("reading the Add a student form", () => {
  it("trims every field and leaves the missing ones empty", () => {
    expect(readAddStudent(form({ name: "  Ayesha Khan ", email: " ayesha@example.com\n" }))).toEqual({ ...NO_FIELDS, name: "Ayesha Khan", email: "ayesha@example.com" });
  });
  it("caps very long text so it cannot travel any further", () => {
    const f = readAddStudent(form({ name: "x".repeat(5000), email: "y".repeat(5000), phone: "1".repeat(5000) }));
    expect(f.name.length).toBe(200);
    expect(f.email.length).toBe(300);
    expect(f.phone.length).toBe(60);
  });
  it("reads brother or sister, and treats anything else as not set", () => {
    expect(readAddStudent(form({ name: "A B", gender: "male" })).gender).toBe("male");
    expect(readAddStudent(form({ name: "A B", gender: "female" })).gender).toBe("female");
    expect(readAddStudent(form({ name: "A B", gender: "both" })).gender).toBe("");
    expect(readAddStudent(form({ name: "A B", gender: "" })).gender).toBe("");
    expect(readAddStudent(form({ name: "A B" })).gender).toBe("");
  });
});

describe("brother or sister", () => {
  it("accepts only male and female", () => {
    expect(asGender("male")).toBe("male");
    expect(asGender("female")).toBe("female");
    for (const v of ["", "Male", "both", "other", null, undefined, 1]) expect(asGender(v)).toBe("");
  });
});

describe("checking the details before they are sent", () => {
  it("accepts a name and an email, with or without a phone number", () => {
    expect(checkStudent(ok)).toBeNull();
    expect(checkStudent({ ...ok, phone: "" })).toBeNull();
  });
  it("asks for the name and the email, in that order", () => {
    expect(checkStudent({ ...ok, name: "", email: "" })).toMatch(/name/i);
    expect(checkStudent({ ...ok, email: "" })).toMatch(/email/i);
  });
  it("applies the database's own limits to the name", () => {
    expect(checkStudent({ ...ok, name: "A" })).toMatch(/2 to 120/);
    expect(checkStudent({ ...ok, name: "A".repeat(121) })).toMatch(/2 to 120/);
    expect(checkStudent({ ...ok, name: "A".repeat(120) })).toBeNull();
  });
  it("rejects an email that is not one", () => {
    for (const email of ["ayesha", "ayesha@", "ayesha@example", "ay esha@example.com", "@example.com"]) {
      expect(checkStudent({ ...ok, email })).toMatch(/email/i);
    }
  });
  it("rejects a phone number the database would refuse", () => {
    for (const phone of ["12345", "abc1234567", "0300-123-4567 ext 9", "1".repeat(21)]) {
      expect(checkStudent({ ...ok, phone })).toMatch(/phone/i);
    }
    for (const phone of ["0300 1234567", "+92 321 7654321", "(020) 7946-0958"]) expect(checkStudent({ ...ok, phone })).toBeNull();
  });
});

describe("the line sent to the database", () => {
  it("is just the name, email and phone", () => {
    expect(studentRow({ ...ok, course_id: "c", batch_id: "b" })).toEqual({ name: "Ayesha Khan", email: "ayesha@example.com", phone: "+44 7700 900123" });
  });
  it("adds brother or sister only when one was chosen", () => {
    expect(studentRow({ ...ok, gender: "female" })).toEqual({ name: "Ayesha Khan", email: "ayesha@example.com", phone: "+44 7700 900123", gender: "female" });
    expect(studentRow({ ...ok, gender: "male" })).toMatchObject({ gender: "male" });
    expect("gender" in studentRow({ ...ok, gender: "" })).toBe(false);
  });
});

describe("what the person is told afterwards", () => {
  it("says someone with an account joined, and names the course when there is one", () => {
    expect(addedMessage({ joined: 1, waiting: 0, skipped: 0 }, ok, null)).toEqual({ ok: true, waiting: false, message: "Ayesha Khan has joined your academy." });
    const withCourse = addedMessage({ joined: 1, waiting: 0, skipped: 0 }, ok, "Tajweed");
    expect(withCourse.ok && withCourse.message).toBe("Ayesha Khan has joined your academy and is enrolled in Tajweed.");
  });
  it("says someone without an account is waiting, and which email they must use", () => {
    const m = addedMessage({ joined: 0, waiting: 1, skipped: 0 }, { ...ok, email: "Ayesha@Example.com" }, "Tajweed");
    expect(m.ok && m.waiting).toBe(true);
    expect(m.ok && m.message).toContain("waiting list");
    expect(m.ok && m.message).toContain("in Tajweed,");
    expect(m.ok && m.message).toContain("ayesha@example.com");
  });
  it("passes on the database's reason when the line was skipped", () => {
    expect(addedMessage({ joined: 0, waiting: 0, skipped: 1, problems: [{ reason: "The email address is not valid" }] }, ok, null)).toEqual({ ok: false, message: "The email address is not valid" });
    expect(addedMessage({ joined: 0, waiting: 0, skipped: 1 }, ok, null)).toEqual({ ok: false, message: "That student could not be added." });
  });
  it("never claims success when nothing was added", () => {
    expect(addedMessage({ joined: 0, waiting: 0, skipped: 0 }, ok, null)).toEqual({ ok: false, message: "No student was added." });
  });
});

describe("two people on one email address", () => {
  it("treats letter case and extra spaces as the same name", () => {
    expect(sameName("Noman Khan", "  noman   KHAN ")).toBe(true);
    expect(sameName("Noman Khan", "Aziz Khan")).toBe(false);
    expect(sameName(null, "")).toBe(true);
  });
  it("asks who this is only when the email is used and nobody on it has the typed name", () => {
    const sharing = [{ name: "Noman Khan", relation: "self", state: "active" }];
    expect(needsChoice("Aziz Khan", sharing)).toBe(true);
    expect(needsChoice("noman khan", sharing)).toBe(false);
    expect(needsChoice("Aziz Khan", [])).toBe(false);
  });
  it("keeps only the five known relations", () => {
    for (const r of FAMILY_RELATIONS) expect(asRelation(r.value)).toBe(r.value);
    expect(asRelation("cousin")).toBe("");
    expect(asRelation(undefined)).toBe("");
    expect(FAMILY_RELATIONS.map((r) => r.value)).toEqual(["child", "spouse", "parent", "sibling", "other"]);
  });
  it("reads the answer to the question, and ignores anything it did not offer", () => {
    expect(readDecision(form({ decision: "different", relation: "child" }))).toEqual({ decision: "different", relation: "child" });
    expect(readDecision(form({ decision: "same" }))).toEqual({ decision: "same", relation: "" });
    expect(readDecision(form({ decision: "maybe", relation: "uncle" }))).toEqual({ decision: "", relation: "" });
    expect(readDecision(form({}))).toEqual({ decision: "", relation: "" });
  });
  it("labels a family learner on the Students list", () => {
    expect(familyBadge("child")).toBe("Family · Child");
    expect(familyBadge("spouse")).toBe("Family · Husband or wife");
    expect(familyBadge("nonsense")).toBe("Family · Family member");
    expect(familyBadge(null)).toBe("Family · Family member");
  });
  it("tells the academy the person was added separately, on which email, and in which course", () => {
    const m = familyAddedMessage({ ...ok, name: "Aziz Khan", email: "Family@Example.com" }, "Tajweed");
    expect(m).toContain("Aziz Khan has been added as a separate student on family@example.com");
    expect(m).toContain("enrolled in Tajweed");
    expect(familyAddedMessage({ ...ok, name: "Aziz Khan" }, null)).not.toContain("enrolled in");
  });
});

describe("editing a student", () => {
  const family: EditStudentFields = { managed: true, name: "Safiya Khan", family_email: "family@example.com", relation: "child", phone: "", gender: "female" };
  const own: EditStudentFields = { managed: false, name: "", family_email: "", relation: "", phone: "+44 7700 900123", gender: "male" };

  it("reads the form, trims it and caps long text", () => {
    expect(readEditStudent(form({ managed: "1", name: "  Safiya Khan ", family_email: " family@example.com ", relation: "child", phone: " 0300 1234567 ", gender: "female" })))
      .toEqual({ managed: true, name: "Safiya Khan", family_email: "family@example.com", relation: "child", phone: "0300 1234567", gender: "female" });
    const long = readEditStudent(form({ name: "x".repeat(5000), family_email: "y".repeat(5000), phone: "1".repeat(5000) }));
    expect([long.name.length, long.family_email.length, long.phone.length]).toEqual([200, 300, 60]);
  });
  it("treats a form without the family marker as a student with their own account", () => {
    expect(readEditStudent(form({ name: "Someone", phone: "0300 1234567" })).managed).toBe(false);
    expect(readEditStudent(form({ managed: "yes" })).managed).toBe(false);
  });
  it("lets only brother or sister through, and one of the five relations", () => {
    const f = readEditStudent(form({ managed: "1", gender: "both", relation: "cousin" }));
    expect(f.gender).toBe("");
    expect(f.relation).toBe("");
  });
  it("accepts a correct edit for either kind of student", () => {
    expect(checkEdit(family)).toBeNull();
    expect(checkEdit(own)).toBeNull();
    expect(checkEdit({ ...own, phone: "", gender: "" })).toBeNull();
  });
  it("asks a family learner for a name, a family email and a relation", () => {
    expect(checkEdit({ ...family, name: "" })).toMatch(/name/i);
    expect(checkEdit({ ...family, name: "A" })).toMatch(/2 to 120/);
    expect(checkEdit({ ...family, family_email: "" })).toMatch(/email/i);
    expect(checkEdit({ ...family, family_email: "not-an-email" })).toMatch(/does not look right/);
    expect(checkEdit({ ...family, relation: "" })).toMatch(/related/i);
  });
  it("does not ask a student with their own account for a name or email", () => {
    expect(checkEdit({ ...own, name: "", family_email: "", relation: "" })).toBeNull();
  });
  it("rejects a phone number that is not one, for anybody", () => {
    expect(checkEdit({ ...own, phone: "call me" })).toMatch(/phone/i);
    expect(checkEdit({ ...family, phone: "12" })).toMatch(/phone/i);
  });
  it("always sends the phone and brother or sister, and the family details only for a family learner", () => {
    expect(editArgs(own)).toEqual({ p_phone: "+44 7700 900123", p_gender: "male", p_name: null, p_relation: null, p_family_email: null });
    expect(editArgs(family)).toEqual({ p_phone: "", p_gender: "female", p_name: "Safiya Khan", p_relation: "child", p_family_email: "family@example.com" });
  });
  it("does not send a name for a student with their own account even when the form carried one", () => {
    expect(editArgs({ ...own, name: "Someone Else", family_email: "x@example.com", relation: "child" })).toMatchObject({ p_name: null, p_relation: null, p_family_email: null });
  });
});
