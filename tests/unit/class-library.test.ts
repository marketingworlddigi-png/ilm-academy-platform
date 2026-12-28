import { describe, expect, it } from "vitest";
import {
  KIND_LABEL, KIND_MSG, LIBRARY_ACCEPT, LIBRARY_KINDS, LIBRARY_MAX_BYTES, LIBRARY_MIMES, LIBRARY_PATH_OK, fmtBytes, isKind, libraryMime, libraryName, linkSite, typeMsg, typeWord,
} from "@/modules/academy-platform/library-labels";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("libraryMime", () => {
  it("trusts a reported type the bucket knows", () => {
    expect(libraryMime({ name: "x.bin", type: "application/pdf" })).toBe("application/pdf");
    expect(libraryMime({ name: "x", type: "audio/mpeg; charset=binary" })).toBe("audio/mpeg");
  });
  it("falls back to the extension when the browser reports nothing", () => {
    expect(libraryMime({ name: "Notes Week 1.PDF", type: "" })).toBe("application/pdf");
    expect(libraryMime({ name: "talk.m4a", type: "" })).toBe("audio/mp4");
    expect(libraryMime({ name: "photo.jpeg", type: "application/octet-stream" })).toBe("image/jpeg");
    expect(libraryMime({ name: "a.docx", type: "" })).toContain("wordprocessingml");
  });
  it("refuses anything the bucket would not take", () => {
    expect(libraryMime({ name: "run.exe", type: "application/x-msdownload" })).toBeNull();
    expect(libraryMime({ name: "page.html", type: "text/html" })).toBeNull();
    expect(libraryMime({ name: "noextension", type: "" })).toBeNull();
    expect(libraryMime({ name: "old.doc", type: "application/msword" })).toBeNull();
  });
});

describe("libraryName", () => {
  it("puts the file in the academy folder with the right extension", () => {
    expect(libraryName(A, "application/pdf")).toMatch(new RegExp(`^${A}/[0-9a-f-]{36}\\.pdf$`));
    expect(libraryName(A, "image/jpeg")).toMatch(/\.jpg$/);
    expect(libraryName(A, "audio/x-m4a")).toMatch(/\.m4a$/);
  });
  it("gives a different name every time", () => {
    expect(libraryName(A, "application/pdf")).not.toBe(libraryName(A, "application/pdf"));
  });
  it("returns null for a type that is not accepted", () => {
    expect(libraryName(A, "application/zip")).toBeNull();
    expect(libraryName(A, "")).toBeNull();
  });
  it("makes names the path check accepts", () => {
    for (const mime of Object.keys(LIBRARY_MIMES)) expect(LIBRARY_PATH_OK(A, libraryName(A, mime) as string)).toBe(true);
  });
});

describe("LIBRARY_PATH_OK", () => {
  const ok = `${A}/33333333-3333-4333-8333-333333333333.pdf`;
  it("accepts a file in the academy's own folder", () => expect(LIBRARY_PATH_OK(A, ok)).toBe(true));
  it("refuses another academy's folder", () => expect(LIBRARY_PATH_OK(B, ok)).toBe(false));
  it("refuses nesting, traversal and unknown extensions", () => {
    expect(LIBRARY_PATH_OK(A, `${A}/sub/x.pdf`)).toBe(false);
    expect(LIBRARY_PATH_OK(A, `${A}/../x.pdf`)).toBe(false);
    expect(LIBRARY_PATH_OK(A, `${A}/x.exe`)).toBe(false);
    expect(LIBRARY_PATH_OK(A, `${A}/x.pdf.exe`)).toBe(false);
    expect(LIBRARY_PATH_OK(A, `${A}/`)).toBe(false);
  });
});

describe("fmtBytes", () => {
  it("writes sizes people can read", () => {
    expect(fmtBytes(0)).toBe("0 B");
    expect(fmtBytes(900)).toBe("900 B");
    expect(fmtBytes(1536)).toBe("1.5 KB");
    expect(fmtBytes(5 * 1024 * 1024)).toBe("5 MB");
    expect(fmtBytes(LIBRARY_MAX_BYTES)).toBe("50 MB");
    expect(fmtBytes(10 * 1024 ** 3)).toBe("10 GB");
    expect(fmtBytes(250 * 1024 * 1024)).toBe("250 MB");
  });
  it("copes with missing and negative numbers", () => {
    expect(fmtBytes(null)).toBe("0 B");
    expect(fmtBytes(undefined)).toBe("0 B");
    expect(fmtBytes(-5)).toBe("0 B");
    expect(fmtBytes(Number.NaN)).toBe("0 B");
  });
});

describe("kinds and type words", () => {
  it("has a label and a translation key for every kind", () => {
    for (const k of LIBRARY_KINDS) { expect(KIND_LABEL[k]).toBeTruthy(); expect(KIND_MSG[k]).toBeTruthy(); expect(isKind(k)).toBe(true); }
    expect(isKind("poster")).toBe(false);
    expect(isKind(undefined)).toBe(false);
  });
  it("names the file type", () => {
    expect(typeWord("application/pdf")).toBe("PDF");
    expect(typeWord("audio/mpeg")).toBe("Audio");
    expect(typeWord("image/webp")).toBe("Image");
    expect(typeMsg("application/vnd.openxmlformats-officedocument.presentationml.presentation")).toBe("PowerPoint");
    expect(typeMsg("application/x-unknown")).toBe("File");
  });
  it("offers every accepted extension in the file picker", () => {
    for (const ext of new Set(Object.values(LIBRARY_MIMES))) expect(LIBRARY_ACCEPT).toContain(`.${ext}`);
  });
});

describe("a link row in the class library", () => {
  it("names the site a link points to", () => {
    expect(linkSite("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/view")).toBe("Google Drive");
    expect(linkSite("https://www.example.org/notes.html")).toBe("example.org");
  });
  it("never throws on an address it cannot read", () => {
    expect(linkSite("not a link")).toBe("the web");
    expect(linkSite("")).toBe("the web");
  });
});
