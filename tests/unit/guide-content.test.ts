import { describe, expect, it } from "vitest";
import { GUIDE_GROUPS, GUIDE_TOPICS, topicById } from "@/modules/academy-platform/guide-content";
import { GUIDE_ROUTE_TOPICS, guideTopicFor, splitAcademyPath } from "@/modules/academy-platform/guide-routes";

/**
 * The "How to use" clips are data: each one names the block its cursor goes to, the fields it types into and the blocks it brings up.
 * A typo in any of those would leave a clip whose cursor points at nothing, so every clip is checked here, and so is the table that says
 * which clip belongs to which dashboard page.
 */
describe("guide clips", () => {
  it("has unique topic ids, each in a known group, with the words the page shows", () => {
    const ids = GUIDE_TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of GUIDE_TOPICS) {
      expect(GUIDE_GROUPS, t.id).toContain(t.group);
      expect(t.title.length, t.id).toBeGreaterThan(2);
      expect(t.where.length, t.id).toBeGreaterThan(2);
      expect(t.what.length, t.id).toBeGreaterThan(20);
      expect(t.path === "" || t.path.startsWith("/"), t.id).toBe(true);
    }
    for (const g of GUIDE_GROUPS) expect(GUIDE_TOPICS.some((t) => t.group === g), g).toBe(true);
  });

  it("gives every clip 3 to 6 steps whose cursor target, typed field and revealed blocks all exist", () => {
    for (const t of GUIDE_TOPICS) {
      const { blocks, steps, hidden = [] } = t.clip;
      const ids = blocks.map((b) => b.id);
      expect(new Set(ids).size, `${t.id}: block ids are unique`).toBe(ids.length);
      expect(steps.length, `${t.id}: step count`).toBeGreaterThanOrEqual(3);
      expect(steps.length, `${t.id}: step count`).toBeLessThanOrEqual(6);
      for (const h of hidden) expect(ids, `${t.id}: hidden block ${h} exists`).toContain(h);

      const revealed = new Set<string>();
      steps.forEach((s, n) => {
        const where = `${t.id} step ${n + 1}`;
        expect(ids, `${where}: target exists`).toContain(s.at);
        expect(s.say.length, `${where}: caption`).toBeGreaterThanOrEqual(10);
        // A step may only bring up blocks that start hidden, and may only point at a hidden block once an earlier or this step has shown it.
        for (const id of s.show ?? []) {
          expect(hidden, `${where}: shows ${id}, which must start hidden`).toContain(id);
          revealed.add(id);
        }
        if (hidden.includes(s.at)) expect(revealed.has(s.at), `${where}: points at ${s.at} before it is shown`).toBe(true);
        if (s.type != null) {
          const target = blocks.find((b) => b.id === s.at);
          expect(target?.k, `${where}: only a field can be typed into`).toBe("field");
          expect(s.type.length, `${where}: typed text`).toBeGreaterThan(0);
          // The typing has to finish well inside one step (3.6 s, less 0.8 s before it starts), however long the text.
          expect(s.type.length, `${where}: typed text is short enough`).toBeLessThanOrEqual(60);
        }
      });
      // Every block that starts hidden is shown by some step, or it would never appear.
      for (const h of hidden) expect(revealed.has(h), `${t.id}: ${h} is never shown`).toBe(true);
    }
  });

  it("uses only made-up people and addresses in the clips", () => {
    const all = JSON.stringify(GUIDE_TOPICS.map((t) => t.clip));
    for (const email of all.match(/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+/g) ?? []) expect(email, email).toMatch(/@example\.com$/);
    expect(all).not.toMatch(/\bPKR\b|\bRs\b/);
  });
});

describe("which clip belongs to which page", () => {
  it("points every dashboard page at a clip that exists", () => {
    for (const id of GUIDE_ROUTE_TOPICS) expect(topicById(id), id).toBeDefined();
  });

  it("finds the clip for a page and for a page under it", () => {
    expect(guideTopicFor("")).toBe("overview");
    expect(guideTopicFor("/fees/charge")).toBe("fees-charge");
    expect(guideTopicFor("/fees/charge/")).toBe("fees-charge");
    expect(guideTopicFor("/fees")).toBe("fees-payment");
    expect(guideTopicFor("/classes")).toBe("classes-batch");
    expect(guideTopicFor("/classes/59720ae6-9f48-4aff-86d0-564f3c9c03a3")).toBe("classes-run");
    expect(guideTopicFor("/students/new")).toBe("students-add");
    expect(guideTopicFor("/students/some-id")).toBe("students-add");
    expect(guideTopicFor("/enquiries")).toBe("requests");
  });

  it("shows no clip link on the guide itself, on billing or on an unknown page", () => {
    expect(guideTopicFor("/guide")).toBeNull();
    expect(guideTopicFor("/billing")).toBeNull();
    expect(guideTopicFor("/no-such-page")).toBeNull();
  });

  it("splits an address into the academy's own base and the page after it", () => {
    expect(splitAcademyPath("/academy/al-hikma-quran-academy/fees")).toEqual(["/academy/al-hikma-quran-academy", "/fees"]);
    expect(splitAcademyPath("/ur-pk/academy/al-hikma/classes/abc")).toEqual(["/ur-pk/academy/al-hikma", "/classes/abc"]);
    expect(splitAcademyPath("/academy/al-hikma")).toEqual(["/academy/al-hikma", ""]);
    expect(splitAcademyPath("/admin/academies/abc")).toBeNull();
    expect(splitAcademyPath("/courses")).toBeNull();
  });
});
