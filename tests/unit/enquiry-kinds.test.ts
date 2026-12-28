import { describe, expect, it } from "vitest";
import { ENQUIRY_HEADING, ENQUIRY_KINDS, ENQUIRY_KIND_LABEL, enquiryBody, enquiryKind, parseRequest } from "@/modules/academy-platform/engagement-labels";

/**
 * The academy website's free-trial and enrollment forms both save into the question inbox, with a heading as the first line of the message.
 * The dashboard reads that heading back to tell the two apart from plain questions, so what the form writes and what the page reads
 * have to stay in step.
 */
const trial = [ENQUIRY_HEADING.trial, "Learner: My child, age 8", "Level: Never studied", "Wants: Noorani Qaida, One to one"].join("\n");
const enroll = [ENQUIRY_HEADING.enroll, "Learner: Myself, age 34", "Time zone: United Kingdom"].join("\n");

describe("kinds of request in the inbox", () => {
  it("reads a free trial request, an enrollment request and a plain question", () => {
    expect(enquiryKind(trial)).toBe("trial");
    expect(enquiryKind(enroll)).toBe("enroll");
    expect(enquiryKind("How much is a month of tajweed classes?")).toBe("question");
  });

  it("is not fooled by the heading appearing later, or by a different case", () => {
    expect(enquiryKind(`Hello\n${ENQUIRY_HEADING.enroll}`)).toBe("question");
    expect(enquiryKind(ENQUIRY_HEADING.trial.toLowerCase())).toBe("question");
    expect(enquiryKind("")).toBe("question");
  });

  it("copes with leading blank space and Windows line endings", () => {
    expect(enquiryKind(`\n  ${trial}`)).toBe("trial");
    expect(enquiryKind(trial.replace(/\n/g, "\r\n"))).toBe("trial");
  });

  it("shows a request without its heading, and a question as it is", () => {
    expect(enquiryBody(trial)).toBe("Learner: My child, age 8\nLevel: Never studied\nWants: Noorani Qaida, One to one");
    expect(enquiryBody(enroll)).not.toContain(ENQUIRY_HEADING.enroll);
    expect(enquiryBody("How much is a month?")).toBe("How much is a month?");
  });

  it("has a label for every kind, and the two headings are different", () => {
    for (const k of ENQUIRY_KINDS) expect(ENQUIRY_KIND_LABEL[k].length).toBeGreaterThan(0);
    expect(ENQUIRY_HEADING.trial).not.toBe(ENQUIRY_HEADING.enroll);
  });
});

/** What the add-student page shows beside the form, and the course it picks, come from the lines the website form wrote. */
describe("reading the answers back out of a request", () => {
  const full = [
    ENQUIRY_HEADING.trial, "Learner: Myself, age 18", "Level: Reads the Quran slowly", "Wants: Arabic Language, One-to-one",
    "Teacher: A male teacher", "Time zone: Europe, Austria (Vienna)", "Days: Tue, Thu, Sat", "Times: After school, 4 to 6",
  ].join("\n");

  it("reads every labelled line the form writes", () => {
    expect(parseRequest(full)).toEqual({
      learner: "Myself, age 18", learnerName: null, learnerGender: null, level: "Reads the Quran slowly", course: "Arabic Language", format: "One-to-one",
      teacher: "A male teacher", zone: "Europe, Austria (Vienna)", days: "Tue, Thu, Sat", times: "After school, 4 to 6", note: null,
    });
  });

  it("reads whether the learner is male or female, and keeps it apart from the learner line", () => {
    const read = (label: string) => parseRequest([ENQUIRY_HEADING.trial, "Learner: My child, age 8", `Learner gender: ${label}`].join("\n"));
    expect(read("Male")?.learnerGender).toBe("male");
    expect(read("Female")?.learnerGender).toBe("female");
    expect(read(" female ")?.learnerGender).toBe("female");
    expect(read("Both")?.learnerGender).toBe("both");
    expect(read("Male")?.learner).toBe("My child, age 8");
    expect(read("Something else")?.learnerGender).toBeNull();
    expect(parseRequest([ENQUIRY_HEADING.trial, "Learner: My child, age 8"].join("\n"))?.learnerGender).toBeNull();
  });

  it("reads the learner's own name and keeps it apart from the learner line and from who sent the request", () => {
    const read = (name: string, learner = "My child, age 8") => parseRequest([ENQUIRY_HEADING.trial, `Learner: ${learner}`, `Learner name: ${name}`, "Level: Beginner"].join("\n"));
    expect(read("Aisha")?.learnerName).toBe("Aisha");
    expect(read("Aisha")?.learner).toBe("My child, age 8");
    expect(read("Aisha")?.level).toBe("Beginner");
    expect(read("Aisha, Omar", "More than one child, ages 7 and 9")?.learnerName).toBe("Aisha, Omar");
    expect(read("Aisha, Omar", "More than one child, ages 7 and 9")?.learner).toBe("More than one child, ages 7 and 9");
  });

  it("gives no learner name for older requests, or when the learner is the person who asked", () => {
    expect(parseRequest([ENQUIRY_HEADING.trial, "Learner: My child, age 8"].join("\n"))?.learnerName).toBeNull();
    expect(parseRequest(full)?.learnerName).toBeNull();
  });

  it("keeps a course name that has a comma of its own, because the format is taken from the end", () => {
    const r = parseRequest([ENQUIRY_HEADING.enroll, "Wants: Quran, Tajweed and Tafsir, Small group (up to 4)"].join("\n"));
    expect(r?.course).toBe("Quran, Tajweed and Tafsir");
    expect(r?.format).toBe("Small group (up to 4)");
  });

  it("treats 'Not sure yet' as no course chosen", () => {
    const r = parseRequest([ENQUIRY_HEADING.trial, "Wants: Not sure yet, Not sure yet"].join("\n"));
    expect(r?.course).toBeNull();
    expect(r?.format).toBe("Not sure yet");
  });

  it("keeps a note that runs over several lines, and does not read its lines as other answers", () => {
    const r = parseRequest([full, "Note: Please call after Maghrib", "Days: only weekends"].join("\n"));
    expect(r?.note).toBe("Please call after Maghrib\nDays: only weekends");
    expect(r?.days).toBe("Tue, Thu, Sat");
  });

  it("copes with Windows line endings and lines it does not know", () => {
    const r = parseRequest(`${full.replace(/\n/g, "\r\n")}\r\nColour: green`);
    expect(r?.course).toBe("Arabic Language");
    expect(r?.times).toBe("After school, 4 to 6");
  });

  it("gives nothing for a plain question", () => {
    expect(parseRequest("QUESTION\nHow much is a month?")).toBeNull();
    expect(parseRequest("")).toBeNull();
  });
});
