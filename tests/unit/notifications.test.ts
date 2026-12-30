import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getT } from "@/lib/i18n/t";
import { noticeText, whenText } from "@/modules/notifications/copy";
import { GUEST_KIND, isExpired, renderEmail, senderAddress, type QueuedEmail } from "@/modules/notifications/mailer";

// The marketplace sends every academy's mail in that academy's own name and colour. The single-academy site always uses its own look
// (see email-look.test.ts), so the tests of the marketplace behaviour run in platform mode and put the setting back afterwards.
const inPlatformMode = () => {
  let before: string | undefined;
  beforeEach(() => { before = process.env.NEXT_PUBLIC_SITE_MODE; process.env.NEXT_PUBLIC_SITE_MODE = "platform"; });
  afterEach(() => { if (before === undefined) delete process.env.NEXT_PUBLIC_SITE_MODE; else process.env.NEXT_PUBLIC_SITE_MODE = before; });
};

const email = (over: Partial<QueuedEmail> = {}): QueuedEmail => ({
  id: "8f1c0a52-0000-4000-8000-000000000001", academy_id: "8f1c0a52-0000-4000-8000-000000000002", academy_name: "Al-Noor Academy", academy_slug: "al-noor",
  academy_logo: "https://cdn.example.com/logo.png", academy_color: "#0e5a43", academy_contact: "office@alnoor.example", user_id: "8f1c0a52-0000-4000-8000-000000000003",
  locale: "en-pk", to_email: "student@example.com", kind: "fee_due", subject: "Due soon: Tuition (Rs 1,500)", body: "Due 5 Dec 2026", params: {},
  link: "/learn/fees", attempts: 1, ...over,
});

describe("noticeText", () => {
  const en = getT("en-pk");
  const ur = getT("ur-pk");

  it("builds a fee reminder from its facts, in the reader's language", () => {
    const facts = { kind: "fee_due", title: "stored english", body: null, params: { title: "Tuition", balance_paisa: 150000, due_on: "2026-12-05", installment_no: 2, installment_of: 3 } };
    const a = noticeText(en, facts);
    expect(a.title).toBe("Due soon: Tuition (Rs 1,500)");
    expect(a.body).toBe("Due 5 Dec 2026, instalment 2 of 3");
    const b = noticeText(ur, facts);
    expect(b.title).toContain("Tuition");
    expect(b.title).toMatch(/[؀-ۿ]/);
    expect(b.body).toMatch(/[؀-ۿ]/);
  });

  it("falls back to the stored English text when a fact is missing", () => {
    const n = noticeText(ur, { kind: "fee_due", title: "Due soon: Tuition", body: "Due tomorrow", params: {} });
    expect(n).toEqual({ title: "Due soon: Tuition", body: "Due tomorrow" });
  });

  it("shows an announcement exactly as the academy wrote it", () => {
    const n = noticeText(ur, { kind: "announcement", title: "Friday off", body: "No classes on Friday.", params: { academy: "Al-Noor" } });
    expect(n).toEqual({ title: "Friday off", body: "No classes on Friday." });
  });

  it("shows class times in Pakistan time", () => {
    // 13:00 UTC is 18:00 in Karachi.
    expect(whenText(en, "2026-11-24T13:00:00Z")).toMatch(/6:00\s?pm/i);
  });

  it("tells the academy about a visitor's question and a student's review in the reader's language", () => {
    const question = { kind: "enquiry_new", title: "stored english", body: "stored body", params: { name: "Ayesha", course: "Tajweed Basics" } };
    expect(noticeText(en, question)).toEqual({ title: "New question from Ayesha", body: "About: Tajweed Basics" });
    expect(noticeText(ur, question).title).toMatch(/[؀-ۿ]/);
    // A question that is not about one course keeps the stored text (the start of the question).
    expect(noticeText(en, { ...question, params: { name: "Ayesha", course: null } }).body).toBe("stored body");

    const review = { kind: "review_new", title: "stored english", body: null, params: { name: "Bilal", rating: 5 } };
    expect(noticeText(en, review)).toEqual({ title: "Bilal left a review", body: "5 out of 5 stars" });
    expect(noticeText(ur, review).title).toContain("Bilal");
    // Facts missing: fall back to the stored text.
    expect(noticeText(ur, { ...review, params: {} })).toEqual({ title: "stored english", body: null });
  });
});

describe("senderAddress", () => {
  it("accepts a bare address or one with a name, and rejects the rest", () => {
    expect(senderAddress("notices@example.com")).toBe("notices@example.com");
    expect(senderAddress("Ilm Academy <notices@example.com>")).toBe("notices@example.com");
    expect(senderAddress("not an address")).toBeNull();
    expect(senderAddress(undefined)).toBeNull();
  });
});

describe("renderEmail", () => {
  inPlatformMode();
  it("carries the academy's own name, colour and logo, and replies to the academy", () => {
    const { payload } = renderEmail(email(), "Al-Noor Academy <notices@example.com>");
    const html = String(payload.html);
    expect(payload.from).toBe("Al-Noor Academy <notices@example.com>");
    expect(payload.reply_to).toBe("office@alnoor.example");
    expect(payload.subject).toBe("Due soon: Tuition (Rs 1,500)");
    expect(html).toContain("#0e5a43");
    expect(html).toContain("https://cdn.example.com/logo.png");
    expect(html).toContain("Al-Noor Academy");
    expect(html).toContain('dir="ltr"');
    expect(html).toMatch(/href="https?:\/\/[^"]+\/en-pk\/learn\/fees"/);
    expect(html).toMatch(/\/en-pk\/learn\/notifications/);
  });

  it("escapes anything an academy or student typed", () => {
    const { payload } = renderEmail(email({ kind: "announcement", subject: '<script>alert(1)</script> & "x"', body: "<img src=x onerror=alert(1)>", academy_name: "A<b>cademy" }), "x <a@b.co>");
    const html = String(payload.html);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("A<b>cademy");
    expect(html).toContain("&lt;script&gt;");
  });

  it("ignores a colour, logo or link that could do harm", () => {
    const { payload } = renderEmail(email({ academy_color: "red;background:url(//evil)", academy_logo: "javascript:alert(1)", link: "https://evil.example/phish", academy_contact: "not an address" }), "x <a@b.co>");
    const html = String(payload.html);
    expect(html).not.toContain("evil");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("#0e5a43");
    expect(payload).not.toHaveProperty("reply_to");
  });

  it("writes right to left in Urdu and Arabic, in that language", () => {
    for (const locale of ["ur-pk", "ar"]) {
      const { payload } = renderEmail(email({ locale, kind: "admission_decision", subject: "Your admission was approved", body: "Tajweed", params: { status: "approved", course: "Tajweed" } }), "x <a@b.co>");
      const html = String(payload.html);
      expect(html).toContain('dir="rtl"');
      expect(String(payload.subject)).toMatch(/[؀-ۿ]/);
      expect(html).toContain(`/${locale}/learn/notifications`);
    }
  });
});

describe("the confirmation email to someone who sent a request", () => {
  inPlatformMode();
  const guest = (over: Partial<QueuedEmail> = {}) => email({
    user_id: null, locale: "ur-pk", kind: GUEST_KIND, subject: "We have your free trial request", link: null,
    body: "Assalamu alaikum Aisha Khan,\n\nThank you for asking about a free trial lesson with Al-Noor Academy. We have your request.\n\nWhat you told us:\nWants: Tajweed, One-to-one",
    params: { enquiry: "x", asked: "trial", expires_at: new Date(Date.now() + 86_400_000).toISOString() }, ...over,
  });

  it("is English and has no account footer, opt-out link or Open button, because the visitor has no account", () => {
    const { payload, text } = renderEmail(guest({ link: "/academy/al-noor/enquiries" }), "Al-Noor Academy <noreply@example.com>");
    const html = String(payload.html);
    expect(html).toContain('lang="en" dir="ltr"');
    expect(payload.subject).toBe("We have your free trial request");
    expect(html).toContain("Wants: Tajweed, One-to-one");
    expect(html).toContain("this address was entered in a request form on Al-Noor Academy");
    expect(html).toContain("you can ignore it");
    expect(html).not.toMatch(/Turn off emails|learn\/notifications|You get this email because you have an account|>Open</);
    expect(text).toContain("you can ignore it");
    expect(text).not.toMatch(/Turn off|notifications|Open:/);
    expect(payload.to).toEqual(["student@example.com"]);
  });

  it("writes back to the academy's contact address, else to the website's public one, else nowhere", () => {
    expect(renderEmail(guest(), "A <noreply@example.com>").payload.reply_to).toBe("office@alnoor.example");
    const before = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
    try {
      process.env.NEXT_PUBLIC_CONTACT_EMAIL = "info@site.example";
      expect(renderEmail(guest({ academy_contact: null }), "A <noreply@example.com>").payload.reply_to).toBe("info@site.example");
      delete process.env.NEXT_PUBLIC_CONTACT_EMAIL;
      expect(renderEmail(guest({ academy_contact: null }), "A <noreply@example.com>").payload.reply_to).toBeUndefined();
    } finally {
      if (before === undefined) delete process.env.NEXT_PUBLIC_CONTACT_EMAIL; else process.env.NEXT_PUBLIC_CONTACT_EMAIL = before;
    }
  });

  it("keeps the account footer for ordinary notices", () => {
    const { payload } = renderEmail(email(), "A <noreply@example.com>");
    expect(String(payload.html)).toMatch(/Turn off emails/);
    expect(payload.reply_to).toBe("office@alnoor.example");
  });

  it("escapes anything a visitor could have put in the text", () => {
    const { payload } = renderEmail(guest({ body: "Hello <script>alert(1)</script> & goodbye" }), "A <noreply@example.com>");
    expect(String(payload.html)).not.toContain("<script>");
    expect(String(payload.html)).toContain("&lt;script&gt;");
  });

  it("is dropped once its two days are over, and only then", () => {
    const now = Date.parse("2026-12-26T12:00:00Z");
    expect(isExpired({ params: { expires_at: "2026-12-26T11:59:59Z" } }, now)).toBe(true);
    expect(isExpired({ params: { expires_at: "2026-12-26T12:00:01Z" } }, now)).toBe(false);
    expect(isExpired({ params: {} }, now)).toBe(false);
    expect(isExpired({ params: { expires_at: "not a date" } }, now)).toBe(false);
  });
});
