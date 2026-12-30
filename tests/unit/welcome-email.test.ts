import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The academy website sends this email in its own look. Vitest starts in platform mode, so this file switches the academy on.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });

import { renderWelcome, type Welcome } from "@/modules/notifications/welcome";

const FROM = "Al Hikma Quran Academy <notices@mail.example>";

const base = (over: Partial<Welcome> = {}): Welcome => ({ kind: "joined", to: "aisha@example.com", name: "Aisha Rahman", course: "Quran reading with Tajweed", ...over });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://alhikmaquranacademy.com");
  vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", "info@alhikmaquranacademy.com");
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("the welcome email for someone who already has an account", () => {
  it("says they were added, names the course and links to sign in", () => {
    const { payload, text } = renderWelcome(base(), FROM);
    const html = String(payload.html);
    expect(payload.subject).toBe("Welcome to Al Hikma Quran Academy");
    expect(payload.to).toEqual(["aisha@example.com"]);
    expect(html).toContain("Assalamu alaikum Aisha Rahman,");
    expect(html).toContain("added as a student in Quran reading with Tajweed");
    expect(html).toContain('href="https://alhikmaquranacademy.com/login"');
    expect(html).toContain("nothing to install");
    expect(text).toContain("Quran reading with Tajweed");
  });

  it("replies to the academy's public address and uses its look", () => {
    const { payload } = renderWelcome(base(), FROM);
    expect(payload.reply_to).toBe("info@alhikmaquranacademy.com");
    expect(String(payload.html)).toContain("https://alhikmaquranacademy.com/logo.png");
  });

  it("still reads well when no course was chosen", () => {
    const html = String(renderWelcome(base({ course: null }), FROM).payload.html);
    expect(html).toContain("added as a student. Your account");
    expect(html).not.toContain("null");
  });
});

describe("the invite for someone on the waiting list", () => {
  it("tells them to sign up with this exact address and gives both links", () => {
    const { payload, text } = renderWelcome(base({ kind: "waiting" }), FROM);
    const html = String(payload.html);
    expect(payload.subject).toBe("Al Hikma Quran Academy: finish setting up your account");
    expect(html).toContain("create your account using this exact email address");
    expect(html).toContain("Use this address when you sign up: aisha@example.com");
    expect(html).toContain('href="https://alhikmaquranacademy.com/signup"');
    expect(html).toContain('href="https://alhikmaquranacademy.com/login"');
    expect(html).toContain("A different address will not be matched to your place");
    expect(text).toContain("aisha@example.com");
  });
});

describe("the email for a learner added under a family's address", () => {
  const family = (over: Partial<Welcome> = {}) => base({ kind: "family", to: "parent@example.com", name: "Sarah Rahman", ...over });

  it("puts the learner's name in the subject and says no account is needed", () => {
    const { payload } = renderWelcome(family(), FROM);
    const html = String(payload.html);
    expect(payload.subject).toBe("Sarah Rahman has been added to Al Hikma Quran Academy");
    expect(html).toContain("No account is needed for Sarah.");
    expect(html).toContain("with the name at the start of the subject");
    expect(payload.to).toEqual(["parent@example.com"]);
  });

  it("does not promise that the parent can sign in to see the child's classes", () => {
    const text = renderWelcome(family(), FROM).text;
    expect(text).not.toMatch(/sign in|log in|your account/i);
  });

  it("does not use a name that is not a plain name in the subject", () => {
    const { payload } = renderWelcome(family({ name: "<b>Sarah</b> 123" }), FROM);
    expect(payload.subject).toBe("A new learner has been added to Al Hikma Quran Academy");
    expect(String(payload.html)).not.toContain("<b>Sarah</b>");
  });
});

describe("what every welcome email is safe against", () => {
  it("escapes the course and the address, and never puts a raw name into a greeting", () => {
    const { payload } = renderWelcome(base({ kind: "waiting", name: "x\r\nBcc: evil@example.com", course: '<img src=x onerror=alert(1)>', to: "aisha@example.com" }), FROM);
    const html = String(payload.html);
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
    expect(html).toContain("Assalamu alaikum,");
    expect(String(payload.subject)).not.toMatch(/[\r\n]/);
  });

  it("has no dashes used as punctuation, no exclamation marks, no stock phrases and no country or currency", () => {
    for (const kind of ["joined", "waiting", "family"] as const) {
      const { payload, text } = renderWelcome(base({ kind }), FROM);
      const all = `${payload.subject}\n${text}`;
      expect(all).not.toMatch(/[\u2013\u2014]/);
      expect(all).not.toContain("!");
      expect(all).not.toMatch(/\b(embark|unlock|comprehensive|seamless|holistic|journey|empower|world-class)\b/i);
      expect(all).not.toMatch(/pakistan|karachi|\bPKR\b|\brupees?\b/i);
    }
  });
});
