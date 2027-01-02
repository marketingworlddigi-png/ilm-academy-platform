import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BRAND_NAME, OG_IMAGE, brandLines, contact, whatsappFrom } from "@/content/academy/brand";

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

describe("academy WhatsApp number", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("turns a number typed with its country code into a link, a text to show and the international form", () => {
    expect(whatsappFrom("+44 7700 900123")).toEqual({ number: "447700900123", href: "https://wa.me/447700900123", display: "+44 7700 900123", e164: "+447700900123" });
    expect(whatsappFrom("  +1   415 555 0100 ")?.display).toBe("+1 415 555 0100");
  });

  it("shows a number typed without the plus as plus and the digits, and spaces are not trusted", () => {
    expect(whatsappFrom("447700900123")?.display).toBe("+447700900123");
    expect(whatsappFrom("44-7700-900123")?.display).toBe("+447700900123");
  });

  it("gives nothing for an empty or too-short value", () => {
    expect(whatsappFrom("")).toBeNull();
    expect(whatsappFrom(undefined)).toBeNull();
    expect(whatsappFrom("12 34")).toBeNull();
  });

  it("has a number of its own, so a rebuild without the host setting keeps it", () => {
    vi.stubEnv("NEXT_PUBLIC_WHATSAPP", "");
    const w = contact().whatsapp;
    expect(w).not.toBeNull();
    expect(w?.href).toMatch(/^https:\/\/wa\.me\/\d{8,15}$/);
    expect(w?.display.startsWith("+")).toBe(true);
  });

  it("lets the host setting replace it", () => {
    vi.stubEnv("NEXT_PUBLIC_WHATSAPP", "+44 7700 900123");
    expect(contact().whatsapp?.href).toBe("https://wa.me/447700900123");
  });
});
