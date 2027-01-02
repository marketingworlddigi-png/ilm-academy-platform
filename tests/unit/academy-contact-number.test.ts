import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactLines } from "@/components/academy-site/bits";

const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

describe("the WhatsApp number on the public pages", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is the link text on the contact page, so it can be read and copied, and it opens the chat", () => {
    vi.stubEnv("NEXT_PUBLIC_WHATSAPP", "+44 7700 900123");
    const html = renderToStaticMarkup(createElement(ContactLines));
    expect(html).toContain(">+44 7700 900123</a>");
    expect(html).toContain('href="https://wa.me/447700900123"');
    expect(html).not.toContain("message us");
  });

  it("is shown in the footer with the number itself, not only the words WhatsApp us", () => {
    const src = read("src/components/academy-site/footer.tsx");
    expect(src).toContain("WhatsApp {c.whatsapp.display}");
    expect(src).not.toContain("WhatsApp us");
  });
});
