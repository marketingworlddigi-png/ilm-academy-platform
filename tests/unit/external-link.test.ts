import { describe, expect, it } from "vitest";
import { LINK_SHAPE, checkExternalLink, describeLink } from "@/modules/library/external-link";

const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789";

function ok(input: string) {
  const r = checkExternalLink(input);
  if (!r.ok) throw new Error(`expected ${input} to be accepted, got: ${r.error}`);
  return r.link;
}
function bad(input: unknown) {
  const r = checkExternalLink(input);
  if (r.ok) throw new Error(`expected ${String(input)} to be refused`);
  return r.error;
}

describe("Google Drive links, in every form people paste", () => {
  it("tidies a share link to the plain file page and previews it inside the page", () => {
    const l = ok(`https://drive.google.com/file/d/${ID}/view?usp=sharing`);
    expect(l.url).toBe(`https://drive.google.com/file/d/${ID}/view`);
    expect(l.provider).toBe("drive");
    expect(l.providerLabel).toBe("Google Drive");
    expect(l.embed).toEqual({ kind: "frame", url: `https://drive.google.com/file/d/${ID}/preview` });
    expect(l.downloadUrl).toBe(`https://drive.google.com/uc?export=download&id=${ID}`);
  });

  it("reads the file id from open?id=, uc?id= and the signed-in /u/0/ form", () => {
    for (const u of [
      `https://drive.google.com/open?id=${ID}`,
      `https://drive.google.com/uc?export=download&id=${ID}`,
      `https://drive.google.com/file/u/0/d/${ID}/edit`,
      `drive.google.com/file/d/${ID}/view`,
    ]) {
      expect(ok(u).url).toBe(`https://drive.google.com/file/d/${ID}/view`);
    }
  });

  it("keeps the resource key that older shared files need", () => {
    const l = ok(`https://drive.google.com/file/d/${ID}/view?resourcekey=0-AbC_dEf`);
    expect(l.url).toContain("resourcekey=0-AbC_dEf");
    expect(l.embed?.url).toContain("resourcekey=0-AbC_dEf");
    expect(l.downloadUrl).toContain("resourcekey=0-AbC_dEf");
  });

  it("refuses a folder, and explains how to get a file link", () => {
    for (const u of [`https://drive.google.com/drive/folders/${ID}`, `https://drive.google.com/drive/u/0/folders/${ID}?usp=sharing`]) {
      const e = bad(u);
      expect(e).toMatch(/folder/i);
      expect(e).toMatch(/Anyone with the link/);
    }
  });

  it("refuses a Drive page that is not one file", () => {
    expect(bad("https://drive.google.com/drive/my-drive")).toMatch(/one file/);
    expect(bad("https://drive.google.com/open?id=short")).toMatch(/one file/);
  });

  it("is idempotent, so saving a tidied link again changes nothing", () => {
    const once = ok(`https://drive.google.com/file/d/${ID}/view?usp=drive_link`);
    expect(ok(once.url).url).toBe(once.url);
  });
});

describe("Google Docs, Sheets and Slides", () => {
  it("shows the document in Google's own viewer", () => {
    const l = ok(`https://docs.google.com/document/d/${ID}/edit?usp=sharing`);
    expect(l.provider).toBe("docs");
    expect(l.url).toBe(`https://docs.google.com/document/d/${ID}/edit`);
    expect(l.embed).toEqual({ kind: "frame", url: `https://docs.google.com/document/d/${ID}/preview` });
    expect(l.downloadUrl).toBeNull();
    expect(ok(`https://docs.google.com/presentation/d/${ID}/edit#slide=id.p`).url).toBe(`https://docs.google.com/presentation/d/${ID}/edit`);
    expect(ok(`https://docs.google.com/spreadsheets/d/${ID}/edit#gid=0`).embed?.url).toContain("/spreadsheets/d/");
  });

  it("refuses a form and a page that is not one document", () => {
    expect(bad(`https://docs.google.com/forms/d/${ID}/viewform`)).toMatch(/Form/);
    expect(bad("https://docs.google.com/document/")).toMatch(/one document/);
  });

  it("is idempotent", () => {
    const once = ok(`https://docs.google.com/document/d/${ID}/edit?tab=t.0`);
    expect(ok(once.url).url).toBe(once.url);
  });
});

describe("other places a book can live", () => {
  it("Dropbox opens on its own page and saves with dl=1", () => {
    const l = ok("https://www.dropbox.com/s/abc123/book.pdf?dl=0");
    expect(l.provider).toBe("dropbox");
    expect(l.host).toBe("dropbox.com");
    expect(l.embed).toBeNull();
    expect(new URL(l.downloadUrl ?? "").searchParams.get("dl")).toBe("1");
  });

  it("OneDrive and SharePoint open on their own page only", () => {
    for (const u of ["https://1drv.ms/b/s!AbCdEf", "https://onedrive.live.com/redir?resid=ABC", "https://school-my.sharepoint.com/:b:/g/personal/x"]) {
      const l = ok(u);
      expect(l.provider).toBe("onedrive");
      expect(l.embed).toBeNull();
      expect(l.downloadUrl).toBeNull();
    }
  });

  it("an Internet Archive item page is shown through the Archive's embed address", () => {
    const l = ok("https://archive.org/details/sharh-al-wiqayah?q=fiqh");
    expect(l.provider).toBe("archive");
    expect(l.providerLabel).toBe("Internet Archive");
    expect(l.embed).toEqual({ kind: "frame", url: "https://archive.org/embed/sharh-al-wiqayah" });
  });

  it("a direct PDF is shown inside the page and can be saved", () => {
    const l = ok("https://example.org/books/Nur-ul-Anwar.pdf");
    expect(l.provider).toBe("other");
    expect(l.providerLabel).toBe("example.org");
    expect(l.embed).toEqual({ kind: "frame", url: "https://example.org/books/Nur-ul-Anwar.pdf" });
    expect(l.downloadUrl).toBe("https://example.org/books/Nur-ul-Anwar.pdf");
    expect(ok("https://archive.org/download/some-item/book.pdf").providerLabel).toBe("Internet Archive");
  });

  it("a direct audio file plays in the page", () => {
    for (const ext of ["mp3", "m4a", "ogg"]) {
      expect(ok(`https://cdn.example.com/lesson.${ext}`).embed?.kind).toBe("audio");
    }
  });

  it("any other page is only opened on its own site", () => {
    const l = ok("https://www.example.com/notes/page?id=4");
    expect(l.embed).toBeNull();
    expect(l.downloadUrl).toBeNull();
    expect(l.host).toBe("example.com");
  });
});

describe("what is refused", () => {
  it("empty and non-text input", () => {
    expect(bad("")).toMatch(/Paste/);
    expect(bad("   ")).toMatch(/Paste/);
    expect(bad(null)).toMatch(/Paste/);
    expect(bad(42)).toMatch(/Paste/);
  });

  it("anything that is not https", () => {
    expect(bad("http://example.com/a.pdf")).toMatch(/https/);
    expect(bad("ftp://example.com/a.pdf")).toMatch(/https/);
    expect(bad("javascript:alert(1)")).toMatch(/https/);
    expect(bad("data:text/html,hi")).toMatch(/https/);
    expect(bad("file:///C:/books/a.pdf")).toMatch(/https/);
  });

  it("a user name or password, a port, and spaces", () => {
    expect(bad("https://me:secret@example.com/a.pdf")).toMatch(/user name/);
    expect(bad("https://example.com:8443/a.pdf")).toMatch(/port/);
    expect(bad("https://example.com/a b.pdf")).toMatch(/space/);
  });

  it("machines on a private network", () => {
    for (const u of ["https://localhost/a.pdf", "https://intranet/a.pdf", "https://127.0.0.1/a.pdf", "https://192.168.1.5/a.pdf", "https://[::1]/a.pdf", "https://printer.local/a.pdf", "https://nas.home/a.pdf"]) {
      expect(bad(u)).toMatch(/private network/);
    }
  });

  it("text that is not a web address, and a link that is too long", () => {
    expect(bad("not a link")).toMatch(/space/);
    expect(bad("https://")).toMatch(/web link/);
    expect(bad(`https://example.com/${"a".repeat(2100)}`)).toMatch(/too long/);
  });
});

describe("the stored form", () => {
  it("fits the shape the database insists on", () => {
    for (const u of [`https://drive.google.com/file/d/${ID}/view`, "https://example.org/a.pdf", "example.org/x?y=1", "https://www.dropbox.com/s/a/b.pdf?dl=0"]) {
      expect(LINK_SHAPE.test(ok(u).url)).toBe(true);
    }
    expect(LINK_SHAPE.test("http://example.com/a")).toBe(false);
    expect(LINK_SHAPE.test("https://example.com/a b")).toBe(false);
    expect(LINK_SHAPE.test("javascript:alert(1)")).toBe(false);
  });

  it("is idempotent for every kind of host", () => {
    for (const u of ["https://www.dropbox.com/s/a/b.pdf?dl=0", "https://archive.org/details/x-y", "https://example.org/a.pdf#page=3", "https://1drv.ms/b/s!Ab"]) {
      const once = ok(u);
      expect(ok(once.url).url).toBe(once.url);
    }
  });

  it("describeLink gives the description back, or null", () => {
    expect(describeLink(`https://drive.google.com/file/d/${ID}/view`)?.provider).toBe("drive");
    expect(describeLink("nonsense with spaces")).toBeNull();
    expect(describeLink(null)).toBeNull();
    expect(describeLink(undefined)).toBeNull();
  });
});
