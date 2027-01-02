import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactLines } from "@/components/academy-site/bits";
import { WhatsAppIcon } from "@/components/academy-site/icons";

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

  it("is shown in the footer with the number itself, behind a WhatsApp icon, and the word WhatsApp is kept for screen readers only", () => {
    const src = read("src/components/academy-site/footer.tsx");
    expect(src).toContain("<WhatsAppIcon");
    expect(src).toContain('<span className="sr-only">WhatsApp </span>');
    expect(src).toContain("{c.whatsapp.display}");
    expect(src).not.toContain("WhatsApp us");
  });

  it("shows the email in the footer the same way, behind an envelope icon with the word Email for screen readers only", () => {
    const src = read("src/components/academy-site/footer.tsx");
    expect(src).toContain("<MailIcon");
    expect(src).toContain('<span className="sr-only">Email </span>');
    expect(src).toContain("mailto:${c.email}");
    expect(src).toContain("{c.email}");
  });

  it("draws the icon as decoration, hidden from screen readers, in the text colour", () => {
    const html = renderToStaticMarkup(createElement(WhatsAppIcon, { className: "h-5 w-5" }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('class="h-5 w-5"');
  });
});
