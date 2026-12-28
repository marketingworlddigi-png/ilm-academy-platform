import { describe, expect, it } from "vitest";
import { APP_NAME_MAX, appShortNameSchema, buildAppManifest, shortNameFrom } from "@/modules/academy-platform/app-manifest";

const noor = { slug: "noor-academy", name: "Noor Academy", brand_color: "#0e5a43", logo_url: "https://cdn.example.com/noor/logo.png?v=3", tagline: "Learn the Qur'an online" };

describe("buildAppManifest", () => {
  it("names, colours and identifies the app after the academy, not the platform", () => {
    const m = buildAppManifest(noor, "en-pk");
    expect(m).toMatchObject({
      id: "/en-pk/a/noor-academy", start_url: "/en-pk/a/noor-academy", scope: "/", display: "standalone",
      name: "Noor Academy", short_name: "Noor Academy", description: "Learn the Qur'an online", theme_color: "#0e5a43", lang: "en-PK", dir: "ltr",
    });
    expect(JSON.stringify(m)).not.toMatch(/Ilm Academy/);
  });

  it("gives each academy its own app id, so two installs on the same site stay separate", () => {
    expect(buildAppManifest(noor, "en-pk").id).not.toBe(buildAppManifest({ ...noor, slug: "other-academy" }, "en-pk").id);
  });

  it("follows the reader's language and direction", () => {
    expect(buildAppManifest(noor, "ur-pk")).toMatchObject({ start_url: "/ur-pk/a/noor-academy", lang: "ur-PK", dir: "rtl" });
    expect(buildAppManifest(noor, "ar")).toMatchObject({ start_url: "/ar/a/noor-academy", lang: "ar", dir: "rtl" });
  });

  it("uses the academy's own short name when it chose one", () => {
    expect(buildAppManifest({ ...noor, app_short_name: "Noor" }, "en-pk").short_name).toBe("Noor");
    expect(buildAppManifest({ ...noor, app_short_name: "   " }, "en-pk").short_name).toBe("Noor Academy");
  });

  it("uses the logo as the icon only when it is a plain https link, with its real picture type", () => {
    expect(buildAppManifest(noor, "en-pk").icons).toEqual([{ src: noor.logo_url, sizes: "192x192 512x512", type: "image/png", purpose: "any" }]);
    expect(buildAppManifest({ ...noor, logo_url: "https://x.example/a.webp" }, "en-pk").icons[0].type).toBe("image/webp");
    expect(buildAppManifest({ ...noor, logo_url: "https://x.example/logo" }, "en-pk").icons[0]).not.toHaveProperty("type");
    for (const bad of [null, "", "http://x.example/a.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "https://x.example/a b.png"]) {
      expect(buildAppManifest({ ...noor, logo_url: bad }, "en-pk").icons).toEqual([{ src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" }]);
    }
  });

  it("falls back to the platform colour for a missing or malformed brand colour", () => {
    for (const bad of [null, "", "red", "#12345", "#gggggg", "0e5a43"]) expect(buildAppManifest({ ...noor, brand_color: bad }, "en-pk").theme_color).toBe("#08323f");
    expect(buildAppManifest({ ...noor, brand_color: "#0E5A43" }, "en-pk").theme_color).toBe("#0e5a43");
  });

  it("keeps a very long name and tagline within what a phone shows", () => {
    const m = buildAppManifest({ ...noor, name: "A".repeat(200), tagline: "T".repeat(500) }, "en-pk");
    expect(m.name).toHaveLength(45);
    expect(m.description).toHaveLength(140);
  });

  it("falls back to the name when there is no tagline", () => {
    expect(buildAppManifest({ ...noor, tagline: null }, "en-pk").description).toBe("Noor Academy");
  });
});

describe("shortNameFrom", () => {
  it("keeps a name that fits, else its first word, else a cut of it", () => {
    expect(shortNameFrom("Noor Academy")).toBe("Noor Academy");
    expect(shortNameFrom("Al-Hira Institute of Islamic Studies")).toBe("Al-Hira");
    expect(shortNameFrom("Muhammadiyya Lahore Institute")).toBe("Muhammadiyya");
    expect(shortNameFrom("Dar-ul-Uloom-e-Madinatul-Ilm")).toBe("Dar-ul-Uloom");
    expect(shortNameFrom("Muhammadiyyahinstitute")).toHaveLength(12);
    expect(shortNameFrom("  Noor   Academy  ")).toBe("Noor Academy");
  });

  it("never returns more than a home screen can show", () => {
    for (const n of ["Jamia Darul Uloom Karachi", "A", "Dar-ul-Uloom-e-Madinatul-Ilm", "اکیڈمی برائے علوم اسلامیہ و عربیہ"]) {
      expect(shortNameFrom(n).length).toBeLessThanOrEqual(APP_NAME_MAX);
    }
  });
});

describe("appShortNameSchema", () => {
  it("accepts empty (derive it), or 2 to 14 characters", () => {
    expect(appShortNameSchema.parse("")).toBeNull();
    expect(appShortNameSchema.parse("   ")).toBeNull();
    expect(appShortNameSchema.parse(" Noor ")).toBe("Noor");
    expect(appShortNameSchema.parse("x".repeat(14))).toHaveLength(14);
  });

  it("refuses one character or more than 14", () => {
    expect(appShortNameSchema.safeParse("N").success).toBe(false);
    expect(appShortNameSchema.safeParse("x".repeat(15)).success).toBe(false);
  });
});
