import { afterEach, describe, expect, it, vi } from "vitest";
import { alertRecipients, renderRequestAlert, sendRequestAlert, type RequestAlert } from "@/modules/notifications/request-alert";

const TRIAL = [
  "FREE TRIAL REQUEST",
  "Learner: Child, age 7",
  "Learner gender: Girl",
  "Level: Beginner",
  "Wants: Noorani Qaida, One-to-one",
  "Teacher: Female teacher",
  "Time zone: United States, New York",
  "Days: Mon, Wed",
  "Times: Evening (6 to 9 pm)",
  "Note: She is shy at first.",
].join("\n");

const alert = (over: Partial<RequestAlert> = {}): RequestAlert => ({
  name: "Aisha Khan", email: "aisha@example.com", phone: "+1 2125550123", message: TRIAL, academySlug: "al-hikma", ...over,
});

describe("who is told about a new request", () => {
  it("is the public contact address plus anyone listed, without repeats or junk", () => {
    expect(alertRecipients({ NEXT_PUBLIC_CONTACT_EMAIL: "info@example.com", ENQUIRY_ALERT_EMAILS: "Owner@Example.com, info@example.com; not-an-address  admissions@example.com" }))
      .toEqual(["info@example.com", "owner@example.com", "admissions@example.com"]);
  });

  it("works with only the list, only the contact address, or neither", () => {
    expect(alertRecipients({ ENQUIRY_ALERT_EMAILS: "a@example.com" })).toEqual(["a@example.com"]);
    expect(alertRecipients({ NEXT_PUBLIC_CONTACT_EMAIL: "info@example.com" })).toEqual(["info@example.com"]);
    expect(alertRecipients({})).toEqual([]);
  });

  it("never writes to more than five people", () => {
    const many = Array.from({ length: 9 }, (_, i) => `staff${i}@example.com`).join(",");
    expect(alertRecipients({ ENQUIRY_ALERT_EMAILS: many })).toHaveLength(5);
  });
});

describe("the staff alert for a request", () => {
  const from = "Al Hikma Quran Academy <noreply@example.com>";
  const to = ["info@example.com"];

  it("says what kind of request it is, who sent it and what they asked for", () => {
    const { payload, text } = renderRequestAlert(alert(), from, to);
    const html = String(payload.html);
    expect(payload.subject).toBe("New free trial request from Aisha Khan");
    expect(payload.to).toEqual(to);
    expect(payload.from).toBe(from);
    for (const part of ["Aisha Khan", "aisha@example.com", "+1 2125550123", "Noorani Qaida, One-to-one", "United States, New York", "She is shy at first."]) {
      expect(html).toContain(part);
      expect(text).toContain(part);
    }
    // The heading line only names the kind; it is not repeated as a detail.
    expect(html).not.toContain("FREE TRIAL REQUEST");
  });

  it("lets staff reply straight to the person who asked", () => {
    expect(renderRequestAlert(alert(), from, to).payload.reply_to).toBe("aisha@example.com");
  });

  it("links to that academy's requests page", () => {
    const prev = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_SITE_URL = "https://academy.example";
    try {
      const { payload, text } = renderRequestAlert(alert(), from, to);
      expect(String(payload.html)).toMatch(/href="https:\/\/academy\.example(\/en-pk)?\/academy\/al-hikma\/enquiries"/);
      expect(text).toMatch(/Open the request: https:\/\/academy\.example(\/en-pk)?\/academy\/al-hikma\/enquiries/);
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_SITE_URL; else process.env.NEXT_PUBLIC_SITE_URL = prev;
    }
  });

  it("names an enrollment request as one", () => {
    const { payload } = renderRequestAlert(alert({ message: TRIAL.replace("FREE TRIAL REQUEST", "ENROLLMENT REQUEST") }), from, to);
    expect(payload.subject).toBe("New enrollment request from Aisha Khan");
  });

  it("shows a question as written, without the marker line", () => {
    const { payload, text } = renderRequestAlert(alert({ message: "QUESTION\nDo you teach tajweed on weekends?" }), from, to);
    expect(payload.subject).toBe("New question from Aisha Khan");
    expect(String(payload.html)).toContain("Do you teach tajweed on weekends?");
    expect(text).toContain("Do you teach tajweed on weekends?");
    expect(text).not.toContain("QUESTION");
  });

  it("leaves out the phone line when no number was given", () => {
    const { text } = renderRequestAlert(alert({ phone: null }), from, to);
    expect(text).not.toMatch(/Phone/);
    expect(text).toContain("Email: aisha@example.com");
  });

  it("says who asked and who the lesson is for when the learner is someone else", () => {
    const message = TRIAL.replace("Learner: Child, age 7", "Learner: My child, age 7\nLearner name: Maryam");
    const { payload, text } = renderRequestAlert(alert({ message }), from, to);
    const html = String(payload.html);
    expect(text).toContain("Requested by: Aisha Khan");
    expect(text).toContain("Learner name: Maryam");
    expect(text).not.toMatch(/^Name: /m);
    expect(html).toContain("Requested by");
    expect(html).toContain("Maryam");
    // The subject still names the person who sent it, since that is who staff reply to.
    expect(payload.subject).toBe("New free trial request from Aisha Khan");
  });

  it("keeps the plain Name row when the learner is the person who asked", () => {
    const { text } = renderRequestAlert(alert(), from, to);
    expect(text).toContain("Name: Aisha Khan");
    expect(text).not.toContain("Requested by");
  });

  it("does not call a contact-form message \"requested by\", even if it mentions a learner name", () => {
    const { text } = renderRequestAlert(alert({ message: "QUESTION\nLearner name: is a box on your form, how do I fill it?" }), from, to);
    expect(text).not.toContain("Requested by");
  });

  it("cannot be used to inject markup or a second line into the subject", () => {
    const { payload } = renderRequestAlert(alert({ name: "<img src=x onerror=alert(1)>\nBcc: x@evil.example", message: TRIAL.replace("She is shy at first.", "<script>alert(1)</script>") }), from, to);
    const html = String(payload.html);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;script&gt;");
    expect(String(payload.subject)).not.toMatch(/[\r\n]/);
  });
});

describe("sending the staff alert", () => {
  const saved = { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM, to: process.env.NEXT_PUBLIC_CONTACT_EMAIL, more: process.env.ENQUIRY_ALERT_EMAILS };
  const restore = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  afterEach(() => {
    vi.restoreAllMocks();
    restore("RESEND_API_KEY", saved.key); restore("EMAIL_FROM", saved.from);
    restore("NEXT_PUBLIC_CONTACT_EMAIL", saved.to); restore("ENQUIRY_ALERT_EMAILS", saved.more);
  });

  it("does nothing, and says why, until the email keys are set", async () => {
    delete process.env.RESEND_API_KEY;
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const r = await sendRequestAlert(alert(), "id-1");
    expect(r.sent).toBe(false);
    expect(r.reason).toMatch(/not set up/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does nothing when there is no address to write to", async () => {
    process.env.RESEND_API_KEY = "re_test_key_value"; process.env.EMAIL_FROM = "noreply@example.com";
    delete process.env.NEXT_PUBLIC_CONTACT_EMAIL; delete process.env.ENQUIRY_ALERT_EMAILS;
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const r = await sendRequestAlert(alert(), "id-1");
    expect(r).toEqual({ sent: false, reason: "There is no address to send the alert to." });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("posts one email to the provider, keyed by the request so a repeat cannot send twice", async () => {
    process.env.RESEND_API_KEY = "re_test_key_value"; process.env.EMAIL_FROM = "Al Hikma <noreply@example.com>";
    process.env.NEXT_PUBLIC_CONTACT_EMAIL = "info@example.com"; process.env.ENQUIRY_ALERT_EMAILS = "owner@example.com";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    const r = await sendRequestAlert(alert(), "enq-42");
    expect(r).toEqual({ sent: true, reason: null });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test_key_value");
    expect(headers["Idempotency-Key"]).toBe("request-alert-enq-42");
    const body = JSON.parse(String(init.body));
    expect(body.to).toEqual(["info@example.com", "owner@example.com"]);
    expect(body.from).toMatch(/<noreply@example\.com>$/);
    expect(body.reply_to).toBe("aisha@example.com");
  });

  it("reports a provider failure instead of throwing, without leaking the key", async () => {
    process.env.RESEND_API_KEY = "re_test_key_value"; process.env.EMAIL_FROM = "noreply@example.com"; process.env.NEXT_PUBLIC_CONTACT_EMAIL = "info@example.com";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("domain not verified", { status: 403 }));
    const r = await sendRequestAlert(alert(), null);
    expect(r.sent).toBe(false);
    expect(r.reason).toContain("403");
    expect(r.reason).not.toContain("re_test_key_value");
  });
});
