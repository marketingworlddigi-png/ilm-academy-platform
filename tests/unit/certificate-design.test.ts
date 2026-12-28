import { describe, expect, it } from "vitest";
import { certificateDesignSchema, readableOn, safeHex } from "@/modules/academy-platform/certificate-design";

const base = { layout: "classic" };

describe("certificateDesignSchema", () => {
  it("turns empty boxes into nothing so the standard wording is used", () => {
    const r = certificateDesignSchema.parse({ ...base, language: "", heading: "  ", statement: "", signer_name: "", footer_note: "" });
    expect(r).toMatchObject({ layout: "classic", language: null, heading: null, statement: null, signer_name: null, footer_note: null, show_seal: false });
  });

  it("keeps trimmed text, the chosen language and the seal switch", () => {
    const r = certificateDesignSchema.parse({ layout: "formal", language: "ur-pk", heading: "  سندِ فراغت ", signer_name: "Mufti Ahmad", signer_title: "Principal", show_seal: "on" });
    expect(r).toMatchObject({ layout: "formal", language: "ur-pk", heading: "سندِ فراغت", signer_name: "Mufti Ahmad", show_seal: true });
  });

  it("rejects an unknown layout or language and text that is too short or too long", () => {
    expect(certificateDesignSchema.safeParse({ layout: "fancy" }).success).toBe(false);
    expect(certificateDesignSchema.safeParse({ ...base, language: "fr" }).success).toBe(false);
    expect(certificateDesignSchema.safeParse({ ...base, heading: "ab" }).success).toBe(false);
    expect(certificateDesignSchema.safeParse({ ...base, statement: "x".repeat(301) }).success).toBe(false);
    expect(certificateDesignSchema.safeParse({ ...base, footer_note: "x".repeat(201) }).success).toBe(false);
  });

  it("asks for the first signer before a second one", () => {
    const r = certificateDesignSchema.safeParse({ ...base, second_signer_name: "Second Person" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toContain("first signer");
    expect(certificateDesignSchema.safeParse({ ...base, signer_name: "First Person", second_signer_name: "Second Person" }).success).toBe(true);
  });
});

describe("safeHex", () => {
  it("accepts a six-digit hex colour and nothing else, since the value is written into a style", () => {
    expect(safeHex("#0E5A43", "#000000")).toBe("#0E5A43");
    expect(safeHex(" #0e5a43 ", "#000000")).toBe("#0e5a43");
    expect(safeHex("red", "#111111")).toBe("#111111");
    expect(safeHex("#fff", "#111111")).toBe("#111111");
    expect(safeHex("#0e5a43; background:url(x)", "#111111")).toBe("#111111");
    expect(safeHex(null, "#111111")).toBe("#111111");
  });
});

describe("readableOn", () => {
  it("picks white on dark colours and dark ink on light colours", () => {
    expect(readableOn("#08323f")).toBe("#ffffff");
    expect(readableOn("#0e5a43")).toBe("#ffffff");
    expect(readableOn("#f5a623")).toBe("#14192b");
    expect(readableOn("#ffffff")).toBe("#14192b");
  });

  it("treats anything that is not a hex colour as dark", () => {
    expect(readableOn("teal")).toBe("#ffffff");
  });
});
