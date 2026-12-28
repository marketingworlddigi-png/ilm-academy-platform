import { describe, expect, it } from "vitest";
import { CHILDREN_PHOTOS, PHOTOS } from "@/content/banners";
import { COURSES, GROUP_ORDER } from "@/content/academy/courses";
import { GROUP_PHOTO } from "@/content/academy/posters";
import {
  SITE_PHOTO_KEYS, faqToText, linesOf, mergeSiteCourses, parseFaq, parseSitePage, sitePageFromForm, toSiteCourse, type SiteCourseRow,
} from "@/modules/academy-platform/site-page";

/**
 * A course the owner adds in the dashboard gets a website page through these rules. They are pure, so they are tested directly:
 * what the form may store, what a stored page may contain, and how a dashboard row becomes the same shape the written courses use.
 */

const row = (over: Partial<SiteCourseRow> = {}): SiteCourseRow => ({
  slug: "my-new-course", title: "My New Course", summary: null, description: null, site_page: null, work: null, published_at: null, ...over,
});

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};

describe("the photographs a course may wear", () => {
  it("are all real, and never the children's photographs kept for the home and enrol pages", () => {
    expect(SITE_PHOTO_KEYS.length).toBeGreaterThan(3);
    for (const k of SITE_PHOTO_KEYS) {
      expect(PHOTOS[k], k).toBeDefined();
      expect(CHILDREN_PHOTOS).not.toContain(k);
    }
  });
});

describe("reading a stored page", () => {
  it("treats nothing, junk and a wrong type as an empty page", () => {
    expect(parseSitePage(null)).toEqual({});
    expect(parseSitePage(undefined)).toEqual({});
    expect(parseSitePage("text")).toEqual({});
    expect(parseSitePage(42)).toEqual({});
  });

  it("keeps a valid page as it is", () => {
    const page = { group: GROUP_ORDER[0], who: ["kids", "women"], suits: ["Beginners"], faq: [{ q: "Is it live?", a: "Yes." }] };
    expect(parseSitePage(page)).toEqual(page);
  });

  it("ignores a page that no longer fits the rules, as a whole, instead of half trusting it", () => {
    expect(parseSitePage({ group: "not-a-group", who: ["kids"] })).toEqual({});
    expect(parseSitePage({ who: ["teens"] })).toEqual({});
    expect(parseSitePage({ who: ["kids", "men", "women", "kids"] })).toEqual({});
    expect(parseSitePage({ suits: Array.from({ length: 9 }, () => "x") })).toEqual({});
    expect(parseSitePage({ photo: CHILDREN_PHOTOS[0] })).toEqual({});
  });
});

describe("text lines", () => {
  it("linesOf trims, drops blanks and handles Windows line endings", () => {
    expect(linesOf("  one \r\n\r\n two\n   \nthree")).toEqual(["one", "two", "three"]);
    expect(linesOf("")).toEqual([]);
  });

  it("parseFaq reads Question | Answer per line and keeps a bar inside the answer", () => {
    expect(parseFaq("Is it live? | Yes, every class.\nCost? | See fees | and the trial")).toEqual({
      ok: true,
      faq: [{ q: "Is it live?", a: "Yes, every class." }, { q: "Cost?", a: "See fees | and the trial" }],
    });
    expect(parseFaq("")).toEqual({ ok: true, faq: [] });
  });

  it("parseFaq names the line that has no bar or no answer, and does not guess", () => {
    expect(parseFaq("Fine | Yes\nNo bar here")).toEqual({ ok: false, line: 2 });
    expect(parseFaq("Question | ")).toEqual({ ok: false, line: 1 });
    expect(parseFaq(" | Answer only")).toEqual({ ok: false, line: 1 });
  });

  it("faqToText and parseFaq are inverses", () => {
    const faq = [{ q: "A?", a: "One." }, { q: "B?", a: "Two." }];
    expect(parseFaq(faqToText(faq))).toEqual({ ok: true, faq });
    expect(faqToText(undefined)).toBe("");
  });
});

describe("the dashboard form", () => {
  it("accepts a blank form and stores nothing at all", () => {
    expect(sitePageFromForm(form({}))).toEqual({ ok: true, page: {} });
  });

  it("stores only what was written, with lists split into lines", () => {
    const r = sitePageFromForm(form({
      group: GROUP_ORDER[1], ar: "  نور ", photo: SITE_PHOTO_KEYS[0], suits: "Beginners\n\nReturning students",
      work: "Letters\r\nShort words", faq: "Is it live? | Yes.", time: "",
    }));
    expect(r).toEqual({
      ok: true,
      page: { group: GROUP_ORDER[1], ar: "نور", photo: SITE_PHOTO_KEYS[0], suits: ["Beginners", "Returning students"], work: ["Letters", "Short words"], faq: [{ q: "Is it live?", a: "Yes." }] },
    });
    // Whatever the form stores, the website reads back unchanged.
    if (r.ok) expect(parseSitePage(r.page)).toEqual(r.page);
  });

  it("tells the owner which question is wrong", () => {
    const r = sitePageFromForm(form({ faq: "Fine | Yes\nMissing the bar" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Question 2 needs a bar/);
  });

  it("refuses text that is too long, a made-up group and a children's photograph, each in plain words", () => {
    const tooLong = sitePageFromForm(form({ ar: "x".repeat(31) }));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.message).toMatch(/Arabic word is too long/);

    const group = sitePageFromForm(form({ group: "made-up" }));
    expect(group.ok).toBe(false);
    if (!group.ok) expect(group.message).toMatch(/group/i);

    const photo = sitePageFromForm(form({ photo: CHILDREN_PHOTOS[0] }));
    expect(photo.ok).toBe(false);
    if (!photo.ok) expect(photo.message).toMatch(/photograph/i);

    const many = sitePageFromForm(form({ suits: Array.from({ length: 9 }, (_, i) => `line ${i}`).join("\n") }));
    expect(many.ok).toBe(false);
  });
});

describe("a dashboard row becomes a website course", () => {
  it("leaves every fact the owner did not write blank instead of inventing one", () => {
    const c = toSiteCourse(row());
    expect(c).toMatchObject({ slug: "my-new-course", name: "My New Course", title: "My New Course", ar: "", who: [], level: "", lesson: "", time: "" });
    expect(c.suits).toEqual([]);
    expect(c.faq).toEqual([]);
    expect(c.work).toEqual([]);
    expect(c.next).toEqual([]);
    expect(c.poster?.line).toBe("");
  });

  it("falls back from the long description to the summary to the title", () => {
    expect(toSiteCourse(row({ description: "The full story. More.", summary: "Short." })).answer).toBe("The full story. More.");
    expect(toSiteCourse(row({ summary: "Only a summary." })).answer).toBe("Only a summary.");
    expect(toSiteCourse(row()).answer).toBe("My New Course");
    expect(toSiteCourse(row({ description: "First sentence here. Second one." })).description).toBe("First sentence here.");
  });

  it("uses the group's photograph unless the owner picked one, and the owner's group unless none was picked", () => {
    expect(toSiteCourse(row()).group).toBe("reading");
    expect(toSiteCourse(row()).poster?.photo).toBe(GROUP_PHOTO.reading);
    const g = GROUP_ORDER[GROUP_ORDER.length - 1];
    const photo = SITE_PHOTO_KEYS[SITE_PHOTO_KEYS.length - 1];
    const c = toSiteCourse(row({ site_page: { group: g, photo, line: "A card line." } }));
    expect(c.group).toBe(g);
    expect(c.poster).toEqual({ photo, pos: PHOTOS[photo].pos, line: "A card line." });
  });

  it("lists the lesson titles as the work when the owner wrote no list, and the owner's list when they did", () => {
    expect(toSiteCourse(row({ work: [" Letters ", "", "Words"] })).work).toEqual(["Letters", "Words"]);
    expect(toSiteCourse(row({ work: ["Letters"], site_page: { work: ["Own list"] } })).work).toEqual(["Own list"]);
  });

  it("builds the search title and the intent phrase from the title", () => {
    expect(toSiteCourse(row()).seoTitle).toBe("My New Course Online with a Live Teacher");
    expect(toSiteCourse(row()).intent).toBe("my new course online");
    const long = "A very long course title that goes past forty-eight characters";
    expect(toSiteCourse(row({ title: long })).seoTitle).toBe(long);
  });

  it("cuts long text at the end of a sentence, or at a word, and never past the limit", () => {
    const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
    const a = toSiteCourse(row({ description: long })).answer;
    expect(a.length).toBeLessThanOrEqual(600);
    expect(a).toMatch(/is here\.$/);

    const solid = toSiteCourse(row({ description: "x".repeat(700) })).answer;
    expect(solid.length).toBeLessThanOrEqual(600);

    const words = toSiteCourse(row({ description: Array.from({ length: 200 }, () => "wordy").join(" ") })).answer;
    expect(words.length).toBeLessThanOrEqual(600);
    expect(words).toMatch(/wordy\.$/);
  });
});

describe("the list the website shows", () => {
  it("is the written courses untouched, then the owner's own in the order given", () => {
    const merged = mergeSiteCourses([row({ slug: "zeta", title: "Zeta" }), row({ slug: "alpha", title: "Alpha" })]);
    expect(merged.slice(0, COURSES.length)).toEqual(COURSES);
    expect(merged.slice(COURSES.length).map((c) => c.slug)).toEqual(["zeta", "alpha"]);
  });

  it("never lets a dashboard course replace a written page that shares its web address", () => {
    const clash = row({ slug: COURSES[0].slug, title: "Impostor", description: "Not the real page." });
    const merged = mergeSiteCourses([clash]);
    expect(merged).toHaveLength(COURSES.length);
    expect(merged[0]).toEqual(COURSES[0]);
  });

  it("adds one page per web address even if the feed repeats it", () => {
    expect(mergeSiteCourses([row(), row({ title: "Same address again" })])).toHaveLength(COURSES.length + 1);
  });

  it("is just the written courses when the feed is empty", () => {
    expect(mergeSiteCourses([])).toEqual(COURSES);
  });
});
