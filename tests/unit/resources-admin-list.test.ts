import { describe, expect, it } from "vitest";
import {
  BULK_LIMIT, RESOURCE_PAGE_SIZE, bulkMessage, listQuery, pageCount, pageRange, parseKind, parsePage, parseState, parseView, planBulk, rowState,
  searchFilter, searchTerm, type ListRow,
} from "@/modules/library/admin-list";

describe("reading the list controls from the address", () => {
  it("falls back to safe defaults for anything unknown", () => {
    expect(parseView(undefined)).toBe("all");
    expect(parseView("drop table")).toBe("all");
    expect(parseView("ready")).toBe("ready");
    expect(parseView(["nofile", "published"])).toBe("nofile");
    expect(parseKind("book")).toBe("book");
    expect(parseKind("everything")).toBeNull();
    expect(parseKind("")).toBeNull();
  });

  it("keeps the page a whole number between 1 and 2000", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-4")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage("3.9")).toBe(3);
    expect(parsePage("999999")).toBe(2000);
  });

  it("builds a state from search params", () => {
    expect(parseState({ show: "ready", kind: "note", q: "  fiqh  ", page: "2" })).toEqual({ view: "ready", kind: "note", q: "fiqh", page: 2 });
    expect(parseState({})).toEqual({ view: "all", kind: null, q: null, page: 1 });
  });
});

describe("search text", () => {
  it("removes characters that would change a filter", () => {
    expect(searchTerm("a,b)or(id.eq.1")).toBe("a b or id.eq.1");
    expect(searchTerm("50%_off")).toBe("50 off");
    expect(searchTerm('he said "x"')).toBe("he said x");
    expect(searchTerm("back\\slash")).toBe("back slash");
  });

  it("ignores empty or one-character searches and caps the length", () => {
    expect(searchTerm("")).toBeNull();
    expect(searchTerm(" a ")).toBeNull();
    expect(searchTerm(",,,")).toBeNull();
    expect(searchTerm(undefined)).toBeNull();
    expect(searchTerm("x".repeat(500))).toHaveLength(80);
  });

  it("keeps Urdu and Arabic letters", () => {
    expect(searchTerm("فقہ حنفی")).toBe("فقہ حنفی");
    expect(searchTerm("النحو")).toBe("النحو");
  });

  it("builds a filter that cannot carry a second condition", () => {
    const f = searchFilter(searchTerm("tajweed, id.eq.1") ?? "");
    // The only commas left are the four separators between our own conditions.
    expect(f.split(",")).toHaveLength(4);
    expect(f).toContain("title.ilike.%tajweed id.eq.1%");
  });
});

describe("paging", () => {
  it("counts pages and finds each page's row range", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(1)).toBe(1);
    expect(pageCount(RESOURCE_PAGE_SIZE)).toBe(1);
    expect(pageCount(RESOURCE_PAGE_SIZE + 1)).toBe(2);
    expect(pageCount(312)).toBe(7);
    expect(pageRange(1)).toEqual([0, RESOURCE_PAGE_SIZE - 1]);
    expect(pageRange(3)).toEqual([2 * RESOURCE_PAGE_SIZE, 3 * RESOURCE_PAGE_SIZE - 1]);
  });

  it("writes a short query string and leaves out defaults", () => {
    expect(listQuery({})).toBe("");
    expect(listQuery({ view: "all", page: 1 })).toBe("");
    expect(listQuery({ view: "ready" })).toBe("?show=ready");
    expect(listQuery({ view: "published", kind: "book", q: "nahw", page: 4 })).toBe("?show=published&kind=book&q=nahw&page=4");
    expect(listQuery({ q: "a b" })).toBe("?q=a+b");
  });

  it("round-trips through parseState", () => {
    const s = { view: "nofile" as const, kind: "pdf" as const, q: "usul al fiqh", page: 3 };
    const qs = new URLSearchParams(listQuery(s).slice(1));
    expect(parseState(Object.fromEntries(qs))).toEqual(s);
  });
});

const rows: ListRow[] = [
  { id: "d-file", status: "draft", storage_path: "main/1.pdf" },
  { id: "d-nofile", status: "draft", storage_path: null },
  { id: "pub", status: "published", storage_path: "main/2.pdf" },
  { id: "arch", status: "archived", storage_path: "main/3.pdf" },
];

describe("one row's state", () => {
  it("names each state", () => {
    expect(rowState(rows[0])).toEqual({ label: "Ready to publish", tone: "info" });
    expect(rowState(rows[1])).toEqual({ label: "Needs its file", tone: "warn" });
    expect(rowState(rows[2])).toEqual({ label: "Published", tone: "ok" });
    expect(rowState(rows[3])).toEqual({ label: "Archived", tone: "neutral" });
  });
});

describe("what a bulk click may change", () => {
  it("publishes only drafts and archived rows that have a main file", () => {
    const p = planBulk("publish", ["d-file", "d-nofile", "pub", "arch", "gone"], rows);
    expect(p.apply).toEqual(["d-file", "arch"]);
    expect(p.skipped).toEqual({ noFile: 1, already: 1, missing: 1 });
  });

  it("never publishes a row without a file, however it is chosen", () => {
    const p = planBulk("publish", ["d-nofile"], rows);
    expect(p.apply).toEqual([]);
    expect(p.skipped.noFile).toBe(1);
  });

  it("moves published and archived rows back to draft and leaves drafts alone", () => {
    const p = planBulk("draft", ["d-file", "d-nofile", "pub", "arch"], rows);
    expect(p.apply).toEqual(["pub", "arch"]);
    expect(p.skipped).toEqual({ noFile: 0, already: 2, missing: 0 });
  });

  it("counts a repeated id once", () => {
    const p = planBulk("publish", ["d-file", "d-file", "d-file"], rows);
    expect(p.apply).toEqual(["d-file"]);
  });

  it("ignores ids it was not given a row for, rather than trusting the form", () => {
    const p = planBulk("publish", ["not-in-rows"], rows);
    expect(p.apply).toEqual([]);
    expect(p.skipped.missing).toBe(1);
  });

  it("treats a web link as the main file (migration 48), and a row without the flag as before", () => {
    const linked: ListRow[] = [
      { id: "l-draft", status: "draft", storage_path: null, has_external_file: true },
      { id: "l-arch", status: "archived", storage_path: null, has_external_file: true },
      { id: "no-flag", status: "draft", storage_path: null }, // column absent before migration 48
      { id: "false-flag", status: "draft", storage_path: null, has_external_file: false },
    ];
    expect(rowState(linked[0])).toEqual({ label: "Ready to publish", tone: "info" });
    expect(rowState(linked[2])).toEqual({ label: "Needs its file", tone: "warn" });
    const p = planBulk("publish", ["l-draft", "l-arch", "no-flag", "false-flag"], linked);
    expect(p.apply).toEqual(["l-draft", "l-arch"]);
    expect(p.skipped.noFile).toBe(2);
  });

  it("keeps a sensible limit", () => {
    expect(BULK_LIMIT).toBeGreaterThanOrEqual(50);
    expect(BULK_LIMIT).toBeLessThanOrEqual(200);
  });
});

describe("the message after a bulk click", () => {
  it("reports success on its own", () => {
    expect(bulkMessage("publish", 1, { apply: ["a"], skipped: { noFile: 0, already: 0, missing: 0 } })).toBe("Published 1 resource.");
    expect(bulkMessage("publish", 12, { apply: [], skipped: { noFile: 0, already: 0, missing: 0 } })).toBe("Published 12 resources.");
    expect(bulkMessage("draft", 3, { apply: [], skipped: { noFile: 0, already: 0, missing: 0 } })).toBe("Moved 3 resources back to draft.");
  });

  it("says what was left alone and why", () => {
    expect(bulkMessage("publish", 5, { apply: [], skipped: { noFile: 2, already: 1, missing: 0 } }))
      .toBe("Published 5 resources. Left alone: 2 have no main file, 1 is already published.");
    expect(bulkMessage("draft", 2, { apply: [], skipped: { noFile: 0, already: 4, missing: 1 } }))
      .toBe("Moved 2 resources back to draft. Left alone: 4 are already a draft, 1 was not found.");
  });

  it("says plainly when nothing changed", () => {
    expect(bulkMessage("publish", 0, { apply: [], skipped: { noFile: 3, already: 0, missing: 0 } })).toBe("Nothing changed. Left alone: 3 have no main file.");
  });
});
