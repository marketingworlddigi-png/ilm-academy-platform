import { describe, expect, it } from "vitest";
import { copyrightSchema, resourceSchema } from "@/modules/library/schemas";
import { isExpectedObjectName, objectNameFor } from "@/modules/library/uploads";

const base = { license_type: "unknown" };
const id = "3f1c2a5e-8b1d-4c7a-9d0e-1a2b3c4d5e6f";
const other = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

// The source record is optional notes only (migration 30). It never carries an approval status, grants or an expiry.
describe("copyrightSchema", () => {
  it("accepts a record with nothing filled in", () => {
    expect(copyrightSchema.safeParse(base).success).toBe(true);
  });
  it("needs only a valid licence type", () => {
    expect(copyrightSchema.safeParse({}).success).toBe(false);
    expect(copyrightSchema.safeParse({ license_type: "made_up" }).success).toBe(false);
    expect(copyrightSchema.safeParse({ license_type: "public_domain" }).success).toBe(true);
  });
  it("turns empty strings into null", () => {
    const ok = copyrightSchema.parse({ ...base, copyright_owner: "", attribution_text: "", publication_year: "" });
    expect(ok.copyright_owner).toBeNull();
    expect(ok.attribution_text).toBeNull();
    expect(ok.publication_year).toBeNull();
  });
  it("drops approval, grant and expiry fields so they can never be written from this form", () => {
    const out = copyrightSchema.parse({ ...base, permission_status: "approved", allow_online_view: "on", allow_download: "on", expires_on: "2027-01-31" });
    expect(out).not.toHaveProperty("permission_status");
    expect(out).not.toHaveProperty("allow_online_view");
    expect(out).not.toHaveProperty("allow_download");
    expect(out).not.toHaveProperty("expires_on");
  });
});

describe("resourceSchema", () => {
  it("requires a title and normalises empty placement to null", () => {
    expect(resourceSchema.safeParse({ title: "x", kind: "book", access_tier: "free" }).success).toBe(false);
    const r = resourceSchema.parse({ title: "Al-Ajrumiyyah", kind: "book", access_tier: "free", board_id: "", level_id: "", subject_id: "", publication_year: "" });
    expect(r.board_id).toBeNull();
    expect(r.publication_year).toBeNull();
  });
  it("rejects an unknown tier or non-uuid placement", () => {
    expect(resourceSchema.safeParse({ title: "Book", kind: "book", access_tier: "gold" }).success).toBe(false);
    expect(resourceSchema.safeParse({ title: "Book", kind: "book", access_tier: "free", level_id: "nope" }).success).toBe(false);
  });
});

describe("upload object names", () => {
  it("builds a fixed name per resource and kind", () => {
    expect(objectNameFor("main", id, "application/pdf")).toBe(`${id}/file.pdf`);
    expect(objectNameFor("cover", id, "image/webp")).toBe(`${id}/cover.webp`);
  });
  it("refuses types the bucket does not allow", () => {
    expect(objectNameFor("main", id, "text/html")).toBeNull();
    expect(objectNameFor("cover", id, "application/pdf")).toBeNull();
  });
  it("accepts only paths we would have generated for this resource", () => {
    expect(isExpectedObjectName("main", id, `${id}/file.pdf`)).toBe(true);
    expect(isExpectedObjectName("main", id, `${other}/file.pdf`)).toBe(false);
    expect(isExpectedObjectName("main", id, `${id}/../${other}/file.pdf`)).toBe(false);
    expect(isExpectedObjectName("main", id, `${id}/file.exe`)).toBe(false);
    expect(isExpectedObjectName("cover", id, `${id}/file.pdf`)).toBe(false);
  });
});
