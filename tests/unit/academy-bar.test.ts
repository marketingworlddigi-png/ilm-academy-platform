import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The sign-in buttons are a client component that pulls in the sign-out server action; only the bar's own markup is under test.
vi.mock("@/components/header-auth", () => ({ HeaderAuth: () => null }));
import { AcademyBar } from "@/components/academy/academy-bar";

const brand = { slug: "noor", name: "Noor Academy", logo_url: null, brand_color: "#7a1f3d", show_brand: false };
const html = (b: Parameters<typeof AcademyBar>[0]["brand"]) => renderToStaticMarkup(createElement(AcademyBar, { brand: b, locale: "en-pk" }));

describe("AcademyBar", () => {
  it("shows nothing for an academy that still shows the platform brand, or an unknown one", () => {
    expect(html({ ...brand, show_brand: true })).toBe("");
    expect(html(null)).toBe("");
  });

  it("wears the academy's name and colour and hides the platform's header and footer when the brand is off", () => {
    const out = html(brand);
    expect(out).toContain("Noor Academy");
    expect(out).toContain("[data-platform-chrome]{display:none !important}");
    expect(out).toContain("#7a1f3d");
    expect(out).toContain('href="/en-pk/a/noor"');
    expect(out).toContain(">NA<");
  });

  it("falls back to the platform green for a bad colour and only uses a real http(s) logo", () => {
    const bad = html({ ...brand, brand_color: "javascript:alert(1)", logo_url: "javascript:alert(1)" });
    expect(bad).toContain("#0e5a43");
    expect(bad).not.toContain("javascript:");
    expect(html({ ...brand, logo_url: "https://cdn.example.org/logo.png" })).toContain('src="https://cdn.example.org/logo.png"');
  });
});
