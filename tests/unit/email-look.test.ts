import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The single academy website sends every email in its own look. Vitest starts in platform mode, so this file switches the academy on.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });

import { getT } from "@/lib/i18n/t";
import { fallbackZone, isZone, noticeText, whenText, zoneLabel } from "@/modules/notifications/copy";
import { HOUSE } from "@/modules/notifications/email-shell";
import { GUEST_KIND, houseBrand, renderEmail, type QueuedEmail } from "@/modules/notifications/mailer";
import { renderRequestAlert } from "@/modules/notifications/request-alert";

const en = getT("en-pk");
const FROM = "Al Hikma Quran Academy <notices@mail.example>";

const row = (over: Partial<QueuedEmail> = {}): QueuedEmail => ({
  id: "00000000-0000-4000-8000-000000000001", academy_id: "00000000-0000-4000-8000-000000000002", academy_name: "Some Other School", academy_slug: "other",
  academy_logo: "https://cdn.example.com/other-logo.png", academy_color: "#aa0000", academy_contact: "office@other.example",
  user_id: "00000000-0000-4000-8000-000000000003", locale: "en-pk", to_email: "aisha@example.com", kind: "fee_due", subject: "Due soon: Monthly tuition ($45)",
  body: "Due 5 Jan 2027", params: {}, link: "/learn/fees", attempts: 1, ...over,
});

const guest = (asked: string, over: Partial<QueuedEmail> = {}) => row({
  user_id: null, kind: GUEST_KIND, subject: "We have your request", link: null,
  body: "Assalamu alaikum Aisha,\n\nThank you for asking.\n\nWhat you told us:\nWants: Noorani Qaida\nTime zone: Eastern (New York)",
  params: { enquiry: "x", asked, expires_at: new Date(Date.now() + 86_400_000).toISOString() }, ...over,
});

const soon = () => new Date(Date.now() + 26 * 3600_000).toISOString();

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://alhikmaquranacademy.com");
  vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", "info@alhikmaquranacademy.com");
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("the look of every email from the academy website", () => {
  it("uses the academy's own name, colours and logo whatever the database row says", () => {
    const html = String(renderEmail(row(), FROM).payload.html);
    expect(html).toContain(HOUSE.color);
    expect(html).toContain(HOUSE.accent);
    expect(html).toContain("Al Hikma Quran Academy");
    expect(html).toContain("https://alhikmaquranacademy.com/logo.png");
    expect(html).not.toContain("Some Other School");
    expect(html).not.toContain("#aa0000");
    expect(html).not.toContain("other-logo.png");
  });

  it("leaves the logo out when the website address is not https, rather than send a broken picture", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
    expect(houseBrand().logo).toBeNull();
    expect(String(renderEmail(row(), FROM).payload.html)).not.toContain("<img");
  });

  it("puts the logo and the name in separate cells, so a long name wraps beside the logo", () => {
    const html = String(renderEmail(row(), FROM).payload.html);
    expect(html).toMatch(/<td width="52"[^>]*><img src="https:\/\/alhikmaquranacademy\.com\/logo\.png"/);
  });

  it("gives the staff alert the same look", () => {
    const { payload } = renderRequestAlert({ name: "Aisha", email: "aisha@example.com", phone: null, academySlug: "al-hikma", message: "FREE TRIAL REQUEST\nLearner: Child, age 7" }, FROM, ["info@alhikmaquranacademy.com"]);
    const html = String(payload.html);
    expect(html).toContain(HOUSE.color);
    expect(html).toContain(HOUSE.accent);
    expect(html).toContain("https://alhikmaquranacademy.com/logo.png");
  });
});

describe("the confirmation sent to someone who filled in a form", () => {
  it("tells a trial request what happens next, in order, without promising a reply time", () => {
    const { payload, text } = renderEmail(guest("trial"), FROM);
    const html = String(payload.html);
    expect(html).toContain("What happens next");
    expect(html).toContain("free trial lesson, in your own time zone");
    expect(html).toContain("nothing to install");
    expect(html).toContain("Warm regards,");
    expect(html).toContain("The Al Hikma Quran Academy team");
    expect(text).toMatch(/1\. We write back/);
    expect(`${html}\n${text}`).not.toMatch(/within \d+|24 hours|48 hours|same day|shortly/i);
  });

  it("tells an enrollment request what happens next, and that there is no setup fee or contract", () => {
    const html = String(renderEmail(guest("enroll"), FROM).payload.html);
    expect(html).toContain("What happens next");
    expect(html).toContain("no setup fee and no contract");
  });

  it("adds no list of steps to a plain question, only the reply line", () => {
    const html = String(renderEmail(guest("question"), FROM).payload.html);
    expect(html).not.toContain("What happens next");
    expect(html).toContain("reply to this email");
  });

  it("shows what the person typed back to them, escaped", () => {
    const html = String(renderEmail(guest("trial", { body: "Assalamu alaikum Aisha,\n\nThank you.\n\nWhat you told us:\nNote: <script>alert(1)</script>" }), FROM).payload.html);
    expect(html).toContain("What you told us");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("has no account footer, because the visitor has no account", () => {
    const html = String(renderEmail(guest("trial"), FROM).payload.html);
    expect(html).not.toContain("Turn off emails");
    expect(html).toContain("This is not a mailing list");
  });
});

describe("class times in the reader's own time zone", () => {
  const reminder = (over: Partial<QueuedEmail> = {}) => row({ kind: "class_reminder", subject: "Lesson 12", body: null, link: "/my-classes", params: { title: "Lesson 12", starts_at: "2026-11-24T21:00:00Z", batch: "Group B" }, ...over });

  it("writes a time in the zone it is given, with the zone named", () => {
    expect(whenText(en, "2026-11-24T21:00:00Z", "America/New_York")).toMatch(/4:00\s?pm EST/i);
    expect(whenText(en, "2026-11-24T21:00:00Z", "Europe/London")).toMatch(/9:00\s?pm GMT/i);
    expect(whenText(en, "2026-11-24T21:00:00Z", "UTC")).toMatch(/9:00\s?pm UTC/i);
  });

  it("falls back to UTC, not Pakistan time, on the academy website", () => {
    expect(fallbackZone()).toBe("UTC");
    expect(String(noticeText(en, { kind: "class_reminder", title: "x", body: null, params: { title: "Lesson 12", starts_at: "2026-11-24T21:00:00Z" } }, fallbackZone()).title)).toMatch(/UTC/);
  });

  it("names a zone the way the website's own forms do", () => {
    expect(zoneLabel("America/New_York")).toBe("Eastern (New York)");
    expect(zoneLabel("UTC")).toBe("UTC");
    expect(zoneLabel("Africa/Nairobi")).toBe("Africa/Nairobi");
  });

  it("accepts real zone names and refuses anything else", () => {
    expect(isZone("America/New_York")).toBe(true);
    expect(isZone("Europe/London")).toBe(true);
    for (const bad of ["", "ab", "Not/AZone", "<script>", "America/New York", "x".repeat(80), null, 12]) expect(isZone(bad)).toBe(false);
  });

  it("adds the join button, the zone line and the change-zone link to a class reminder", () => {
    const html = String(renderEmail(reminder({ params: { title: "Lesson 12", starts_at: soon(), join_url: "https://meet.example.org/abc" } }), FROM, "America/New_York").payload.html);
    expect(html).toContain('href="https://meet.example.org/abc"');
    expect(html).toContain("Join the class");
    expect(html).toContain("Times are shown in Eastern (New York).");
    expect(html).toContain("Change time zone");
    expect(html).toMatch(/\/learn\/notifications#time-zone/);
  });

  const SESSION = "00000000-0000-4000-8000-0000000000aa";

  it("sends the join button through the platform when the reminder names its class, and never shows the raw link", () => {
    const { payload, text } = renderEmail(reminder({ params: { title: "Lesson 12", starts_at: soon(), session_id: SESSION, join_url: "https://meet.example.org/abc" } }), FROM, "America/New_York");
    const html = String(payload.html);
    expect(html).toContain("Join the class");
    expect(html).toMatch(new RegExp(`href="[^"]*/join/${SESSION}"`));
    expect(html).not.toContain("meet.example.org");
    expect(text).toMatch(new RegExp(`Join the class: \\S*/join/${SESSION}`));
    expect(text).not.toContain("meet.example.org");
  });

  it("does that even when the reminder carries no raw link at all (new reminders do not)", () => {
    const html = String(renderEmail(reminder({ params: { title: "Lesson 12", starts_at: soon(), session_id: SESSION } }), FROM).payload.html);
    expect(html).toContain("Join the class");
    expect(html).toContain(`/join/${SESSION}`);
  });

  it("keeps an old queued reminder working: no class id means the old raw link is used", () => {
    const html = String(renderEmail(reminder({ params: { title: "Lesson 12", starts_at: soon(), join_url: "https://meet.example.org/abc" } }), FROM).payload.html);
    expect(html).toContain('href="https://meet.example.org/abc"');
    expect(html).not.toContain("/join/");
  });

  it("ignores a class id that is not an id, and a fee notice or a guest email never gets a join button", () => {
    for (const bad of ["not-a-uuid", "../../admin", "", 5, null]) {
      const html = String(renderEmail(reminder({ params: { title: "Lesson 12", starts_at: soon(), session_id: bad } }), FROM).payload.html);
      expect(html, String(bad)).not.toContain("Join the class");
      expect(html, String(bad)).not.toContain("/join/");
    }
    expect(String(renderEmail(row({ params: { session_id: SESSION } }), FROM).payload.html)).not.toContain("/join/");
    expect(String(renderEmail(guest("trial", { params: { enquiry: "x", asked: "trial", session_id: SESSION, expires_at: new Date(Date.now() + 86_400_000).toISOString() } }), FROM).payload.html)).not.toContain("/join/");
  });

  it("shows a join button only for a plain https address", () => {
    for (const bad of ["javascript:alert(1)", "http://meet.example.org/abc", "//meet.example.org/abc", "meet.example.org"]) {
      const html = String(renderEmail(reminder({ params: { title: "Lesson 12", starts_at: soon(), join_url: bad } }), FROM).payload.html);
      expect(html).not.toContain("Join the class");
      expect(html).not.toContain(bad.startsWith("javascript") ? "javascript:" : `href="${bad}"`);
    }
  });

  it("puts no zone line or join button on a fee notice", () => {
    const html = String(renderEmail(row({ params: { join_url: "https://meet.example.org/abc" } }), FROM).payload.html);
    expect(html).not.toContain("Times are shown in");
    expect(html).not.toContain("Join the class");
    expect(html).not.toContain("Change time zone");
  });

  it("shows a cancelled class in the reader's zone, with the zone line", () => {
    const html = String(renderEmail(row({ kind: "class_cancelled", subject: "Lesson 12", body: null, link: null, params: { title: "Lesson 12", starts_at: "2026-11-24T21:00:00Z" } }), FROM, "Europe/London").payload.html);
    expect(html).toMatch(/9:00\s?pm GMT/i);
    expect(html).toContain("Times are shown in UK time (London).");
  });

  it("keeps the plain-text version in step with the HTML", () => {
    const { text } = renderEmail(reminder({ params: { title: "Lesson 12", starts_at: soon(), join_url: "https://meet.example.org/abc" } }), FROM, "America/New_York");
    expect(text).toContain("Join the class: https://meet.example.org/abc");
    expect(text).toContain("Times are shown in Eastern (New York).");
  });
});

describe("an approved admission", () => {
  const decision = (status: string) => row({ kind: "admission_decision", subject: "x", body: null, link: "/learn", params: { status, course: "Quran reading with Tajweed" } });

  it("says what comes next", () => {
    const { payload, text } = renderEmail(decision("approved"), FROM);
    const html = String(payload.html);
    expect(html).toContain("Your admission was approved");
    expect(html).toContain("What happens next");
    expect(html).toContain("nothing to install");
    expect(text).toMatch(/1\. Sign in with this email address/);
  });

  it("adds no steps to a decision that was not an approval", () => {
    expect(String(renderEmail(decision("rejected"), FROM).payload.html)).not.toContain("What happens next");
    expect(String(renderEmail(decision("contacted"), FROM).payload.html)).not.toContain("What happens next");
  });
});

describe("what the website's emails never say", () => {
  const all = (): string[] => [
    renderEmail(guest("trial"), FROM), renderEmail(guest("enroll"), FROM), renderEmail(guest("question"), FROM), renderEmail(row(), FROM),
    renderEmail(row({ kind: "admission_decision", subject: "x", body: null, params: { status: "approved", course: "Quran reading with Tajweed" } }), FROM),
  ].map((r) => `${r.payload.subject}\n${r.text}`);

  it("has no dashes used as punctuation, no exclamation marks and no stock phrases", () => {
    for (const s of all()) {
      expect(s).not.toMatch(/[\u2013\u2014]/);
      expect(s).not.toContain("!");
      expect(s).not.toMatch(/\b(embark|unlock|unleash|comprehensive|seamless|holistic|journey|empower|world-class)\b/i);
    }
  });

  it("never names the teachers' country or currency", () => {
    for (const s of all()) expect(s).not.toMatch(/pakistan|karachi|lahore|islamabad|\bPKR\b|\brupees?\b/i);
  });
});
