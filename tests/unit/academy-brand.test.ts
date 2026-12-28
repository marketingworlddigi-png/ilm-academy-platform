import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_NAME, OG_IMAGE, brandLines } from "@/content/academy/brand";

describe("academy brand", () => {
  it("is called Al Hikma Quran Academy unless NEXT_PUBLIC_BRAND_NAME overrides it", () => {
    expect(BRAND_NAME).toBe(process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || "Al Hikma Quran Academy");
  });

  it("splits the name for the phone header: the name on top, the kind of school below", () => {
    expect(brandLines("Al Hikma Quran Academy")).toEqual({ main: "Al Hikma", sub: "Quran Academy" });
    expect(brandLines("Al Noor Online Quran Academy")).toEqual({ main: "Al Noor", sub: "Online Quran Academy" });
    expect(brandLines("Noor Institute")).toEqual({ main: "Noor", sub: "Institute" });
  });

  it("keeps a name whole when it does not end like a school", () => {
    expect(brandLines("Noor")).toEqual({ main: "Noor", sub: null });
    expect(brandLines("Academy")).toEqual({ main: "Academy", sub: null });
    expect(brandLines("  Dar Al Hikma  ")).toEqual({ main: "Dar Al Hikma", sub: null });
  });

  it("has a social-share picture of its own, not the platform's", () => {
    expect(OG_IMAGE).toBe("/og-academy.png");
    expect(OG_IMAGE).not.toBe("/og-default.png");
    expect(existsSync(join(process.cwd(), "public", "og-academy.png"))).toBe(true);
  });
});
