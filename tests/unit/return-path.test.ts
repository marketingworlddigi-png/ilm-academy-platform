import { describe, expect, it } from "vitest";
import { isTeamEntry, loginUrl, postLoginPath, signupUrl, teamLoginUrl, teamSignupUrl } from "@/lib/auth/return-path";
import { downloadAction, readAction } from "@/modules/library/read-action";

describe("loginUrl", () => {
  it("encodes the return path", () => {
    expect(loginUrl("en-pk")).toBe("/en-pk/login");
    expect(loginUrl("en-pk", "/en-pk/books/abc/read")).toBe("/en-pk/login?next=%2Fen-pk%2Fbooks%2Fabc%2Fread");
  });
});

describe("the team's own front doors", () => {
  it("are the ordinary sign-up and sign-in pages with a team marker and no return address", () => {
    expect(teamSignupUrl("en-pk")).toBe("/en-pk/signup?for=team");
    expect(teamLoginUrl("en-pk")).toBe("/en-pk/login?for=team");
  });
  it("recognise only the exact marker", () => {
    expect(isTeamEntry("team")).toBe(true);
    for (const v of [undefined, "", "Team", "teams", "team ", ["team"], null, 1]) expect(isTeamEntry(v)).toBe(false);
  });
});

describe("signupUrl", () => {
  it("carries the return path to sign-up", () => {
    expect(signupUrl("en-pk")).toBe("/en-pk/signup");
    expect(signupUrl("en-pk", "/en-pk/pricing")).toBe("/en-pk/signup?next=%2Fen-pk%2Fpricing");
  });
});

describe("postLoginPath", () => {
  it("returns same-site paths", () => {
    expect(postLoginPath("en-pk", "/en-pk/books/abc/read")).toBe("/en-pk/books/abc/read");
  });
  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", null, undefined, 42])("falls back to the account page for %j", (v) => {
    expect(postLoginPath("ur-pk", v)).toBe("/ur-pk/account");
  });
});

describe("readAction", () => {
  it("free books show Read online to everyone when reading is permitted", () => {
    expect(readAction({ accessTier: "free", allowOnlineView: true, canView: null })).toBe("read");
  });
  it("premium shows Read online only when the database says the user may view", () => {
    expect(readAction({ accessTier: "premium", allowOnlineView: true, canView: true })).toBe("read");
    expect(readAction({ accessTier: "premium", allowOnlineView: true, canView: false })).toBe("premium");
    expect(readAction({ accessTier: "premium", allowOnlineView: true, canView: null })).toBe("premium");
    expect(readAction({ accessTier: "academy", allowOnlineView: true, canView: false })).toBe("premium");
  });
  it("shows nothing when the rights holder does not permit online reading", () => {
    expect(readAction({ accessTier: "free", allowOnlineView: false, canView: true })).toBe("none");
    expect(readAction({ accessTier: "premium", allowOnlineView: false, canView: true })).toBe("none");
  });
});

describe("downloadAction", () => {
  it("free books with a file show Download to everyone when downloading is permitted", () => {
    expect(downloadAction({ accessTier: "free", hasFile: true, allowDownload: true, canDownload: null })).toBe("download");
  });
  it("premium and academy titles show Download only when the database says the user may download", () => {
    expect(downloadAction({ accessTier: "premium", hasFile: true, allowDownload: true, canDownload: true })).toBe("download");
    expect(downloadAction({ accessTier: "premium", hasFile: true, allowDownload: true, canDownload: false })).toBe("premium");
    expect(downloadAction({ accessTier: "academy", hasFile: true, allowDownload: true, canDownload: null })).toBe("premium");
  });
  it("shows nothing without a stored file or without a download grant", () => {
    expect(downloadAction({ accessTier: "free", hasFile: false, allowDownload: true, canDownload: true })).toBe("none");
    expect(downloadAction({ accessTier: "free", hasFile: true, allowDownload: false, canDownload: true })).toBe("none");
    expect(downloadAction({ accessTier: "premium", hasFile: true, allowDownload: false, canDownload: true })).toBe("none");
  });
});
