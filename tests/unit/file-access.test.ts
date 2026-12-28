import { describe, expect, it, vi } from "vitest";
import { getProtectedFileUrl } from "@/modules/library/file-access";

function fakeClient({ allowed, path, link, linkError }: { allowed: boolean | null; path?: string | null; link?: unknown; linkError?: { code: string } }) {
  const sign = vi.fn().mockResolvedValue({ data: { signedUrl: "https://signed" }, error: null });
  const rpc = vi.fn(async (name: string) => {
    if (name === "can_access_resource") return { data: allowed, error: null };
    // resource_link_for: before migration 48 the function does not exist.
    if (linkError) return { data: null, error: linkError };
    return { data: link === undefined ? null : link, error: null };
  });
  const client: any = {
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: path === undefined ? null : { storage_path: path } }) }) }) }),
    storage: { from: () => ({ createSignedUrl: sign }) },
  };
  return { client, sign, rpc };
}

describe("getProtectedFileUrl", () => {
  it("never signs a URL when the database denies access", async () => {
    const { client, sign } = fakeClient({ allowed: false, path: "x/y.pdf" });
    expect(await getProtectedFileUrl(client, "r1", "view")).toEqual({ ok: false, reason: "denied" });
    expect(sign).not.toHaveBeenCalled();
  });
  it("treats a non-true answer as denied", async () => {
    const { client } = fakeClient({ allowed: null, path: "x/y.pdf" });
    expect((await getProtectedFileUrl(client, "r1", "view")).ok).toBe(false);
  });
  it("signs a short-lived URL when allowed; download flag only for download", async () => {
    const { client, sign } = fakeClient({ allowed: true, path: "r1/y.pdf" });
    expect(await getProtectedFileUrl(client, "r1", "view")).toMatchObject({ ok: true, kind: "stored", expiresInSeconds: 60 });
    expect(sign).toHaveBeenLastCalledWith("r1/y.pdf", 60, undefined);
    await getProtectedFileUrl(client, "r1", "download");
    expect(sign).toHaveBeenLastCalledWith("r1/y.pdf", 60, { download: true });
  });
  it("reports missing file", async () => {
    const { client } = fakeClient({ allowed: true, path: null });
    expect(await getProtectedFileUrl(client, "r1", "view")).toEqual({ ok: false, reason: "no_file" });
  });
});

describe("a book whose file is a web link", () => {
  const DRIVE = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789/view";

  it("hands back the link, described, when access is allowed and nothing is stored", async () => {
    const { client, sign, rpc } = fakeClient({ allowed: true, path: null, link: DRIVE });
    const r = await getProtectedFileUrl(client, "r1", "view");
    expect(r).toMatchObject({ ok: true, kind: "link", url: DRIVE, expiresInSeconds: null });
    if (r.ok && r.kind === "link") {
      expect(r.link.provider).toBe("drive");
      expect(r.link.embed?.url).toContain("/preview");
    }
    expect(rpc).toHaveBeenCalledWith("resource_link_for", { p_resource: "r1", p_purpose: "view" });
    expect(sign).not.toHaveBeenCalled();
  });

  it("never asks for the link when access is denied", async () => {
    const { client, rpc } = fakeClient({ allowed: false, path: null, link: DRIVE });
    expect(await getProtectedFileUrl(client, "r1", "view")).toEqual({ ok: false, reason: "denied" });
    expect(rpc).not.toHaveBeenCalledWith("resource_link_for", expect.anything());
  });

  it("prefers a stored file and does not look for a link when there is one", async () => {
    const { client, rpc } = fakeClient({ allowed: true, path: "r1/y.pdf", link: DRIVE });
    expect(await getProtectedFileUrl(client, "r1", "view")).toMatchObject({ ok: true, kind: "stored" });
    expect(rpc).not.toHaveBeenCalledWith("resource_link_for", expect.anything());
  });

  it("is simply 'no file' before migration 48, when the function does not exist", async () => {
    const { client } = fakeClient({ allowed: true, path: null, linkError: { code: "PGRST202" } });
    expect(await getProtectedFileUrl(client, "r1", "view")).toEqual({ ok: false, reason: "no_file" });
  });

  it("is 'no file' when there is no link, and never passes on an address the rules refuse", async () => {
    expect(await getProtectedFileUrl(fakeClient({ allowed: true, path: null, link: null }).client, "r1", "view")).toEqual({ ok: false, reason: "no_file" });
    expect(await getProtectedFileUrl(fakeClient({ allowed: true, path: null, link: "javascript:alert(1)" }).client, "r1", "view")).toEqual({ ok: false, reason: "no_file" });
    expect(await getProtectedFileUrl(fakeClient({ allowed: true, path: null, link: "http://example.org/a.pdf" }).client, "r1", "view")).toEqual({ ok: false, reason: "no_file" });
  });
});
