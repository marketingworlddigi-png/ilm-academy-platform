import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The academy website sends this email in its own look. Vitest starts in platform mode, so this file switches the academy on.
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_MODE = "academy"; });

import { renderTeamEmail, roleSentence, sendTeamEmail, type TeamMail } from "@/modules/notifications/team-mail";

const FROM = "Al Hikma Quran Academy <notices@mail.example>";
const TOKEN = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const base = (over: Partial<TeamMail> = {}): TeamMail => ({ kind: "joined", to: "aisha@example.com", name: "Aisha Rahman", role: "teacher", ...over });
const link = (over: Partial<TeamMail> = {}) => base({ kind: "link", token: TOKEN, ...over });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://alhikmaquranacademy.com");
  vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", "info@alhikmaquranacademy.com");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("what the person is asked to be", () => {
  it("names a teacher, an administrator and a helper, with the job title when it is a plain one", () => {
    expect(roleSentence("teacher")).toBe("a teacher");
    expect(roleSentence("administrator")).toBe("an administrator");
    expect(roleSentence("helper")).toBe("a helper");
    expect(roleSentence("helper", "Accountant")).toBe("a helper (Accountant)");
    expect(roleSentence("helper", "Front desk & admissions")).toBe("a helper (Front desk & admissions)");
  });
  it("leaves out a title that is not plain text", () => {
    expect(roleSentence("helper", "<b>Boss</b>")).toBe("a helper");
    expect(roleSentence("helper", "x\r\nBcc: evil@example.com")).toBe("a helper");
  });
});

describe("the invitation link email", () => {
  it("carries the one-time link, says it works once and for 14 days, and asks the person not to forward it", () => {
    const { payload, text } = renderTeamEmail(link(), FROM);
    const html = String(payload.html);
    expect(payload.subject).toBe("Al Hikma Quran Academy: you are invited to join the team");
    expect(payload.to).toEqual(["aisha@example.com"]);
    expect(html).toContain(`href="https://alhikmaquranacademy.com/invite/${TOKEN}"`);
    expect(html).toContain("Accept the invitation");
    expect(html).toContain("works once and expires in 14 days");
    expect(html).toContain("Please do not forward it");
    expect(html).toContain("as a teacher");
    expect(text).toContain(`https://alhikmaquranacademy.com/invite/${TOKEN}`);
  });
  it("puts a helper's title in the sentence", () => {
    const html = String(renderTeamEmail(link({ role: "helper", title: "Accountant" }), FROM).payload.html);
    expect(html).toContain("as a helper (Accountant)");
  });
  it("refuses to render without a token, and never invents one", () => {
    expect(() => renderTeamEmail(link({ token: null }), FROM)).toThrow(/token/i);
  });
  it("encodes the token so it cannot break out of the address", () => {
    const html = String(renderTeamEmail(link({ token: 'a"b<c>d e' }), FROM).payload.html);
    expect(html).toContain("/invite/a%22b%3Cc%3Ed%20e");
    expect(html).not.toContain('a"b<c>');
  });
});

describe("the email for someone who already has an account", () => {
  it("says they were added and links to sign in; there is no invitation link in it", () => {
    const { payload, text } = renderTeamEmail(base(), FROM);
    const html = String(payload.html);
    expect(payload.subject).toBe("Al Hikma Quran Academy: you have been added to the team");
    expect(html).toContain("Assalamu alaikum Aisha Rahman,");
    expect(html).toContain("added you to its team as a teacher");
    expect(html).toContain('href="https://alhikmaquranacademy.com/login?for=team"');
    expect(html).toContain("My classes");
    expect(html).not.toContain("/invite/");
    expect(text).not.toContain("/invite/");
  });
  it("points an administrator or helper to the dashboard instead of My classes", () => {
    const html = String(renderTeamEmail(base({ role: "administrator" }), FROM).payload.html);
    expect(html).toContain("academy dashboard");
    expect(html).not.toContain("My classes");
  });
});

describe("the email for someone who has to create an account first", () => {
  it("tells them to sign up with this exact address and says the place is held for 30 days", () => {
    const { payload, text } = renderTeamEmail(base({ kind: "waiting" }), FROM);
    const html = String(payload.html);
    expect(payload.subject).toBe("Al Hikma Quran Academy: create your account to join the team");
    expect(html).toContain("create your account using this exact email address");
    expect(html).toContain("Use this address when you sign up: aisha@example.com");
    expect(html).toContain('href="https://alhikmaquranacademy.com/signup?for=team"');
    expect(html).toContain('href="https://alhikmaquranacademy.com/login?for=team"');
    expect(html).toContain("held for 30 days");
    expect(html).not.toContain("/invite/");
    expect(text).toContain("aisha@example.com");
  });
  it("sends them to the team's own sign-up and sign-in pages, never the plain student registration page", () => {
    for (const kind of ["waiting", "joined"] as const) {
      const { payload, text } = renderTeamEmail(base({ kind }), FROM);
      const html = String(payload.html);
      expect(html).not.toContain('href="https://alhikmaquranacademy.com/signup"');
      expect(html).not.toContain('href="https://alhikmaquranacademy.com/login"');
      expect(text).not.toMatch(/alhikmaquranacademy\.com\/(signup|login)(?!\?for=team)/);
    }
  });
});

describe("what every team email is safe against", () => {
  it("escapes a name and uses none that is not plain in the greeting", () => {
    const { payload } = renderTeamEmail(base({ kind: "waiting", name: "x\r\nBcc: evil@example.com" }), FROM);
    expect(String(payload.html)).toContain("Assalamu alaikum,");
    expect(String(payload.subject)).not.toMatch(/[\r\n]/);
    const html = String(renderTeamEmail(base({ name: "<img src=x onerror=alert(1)>" }), FROM).payload.html);
    expect(html).not.toContain("<img src=x");
  });
  it("uses the academy's own look and replies to its public address", () => {
    const { payload } = renderTeamEmail(base(), FROM);
    expect(payload.reply_to).toBe("info@alhikmaquranacademy.com");
    expect(String(payload.html)).toContain("https://alhikmaquranacademy.com/logo.png");
  });
  it("has no dashes used as punctuation, no exclamation marks, no stock phrases and no country or currency", () => {
    for (const m of [link(), base(), base({ kind: "waiting" }), link({ role: "helper", title: "Accountant" })]) {
      const { payload, text } = renderTeamEmail(m, FROM);
      const all = `${payload.subject}\n${text}`;
      expect(all).not.toMatch(/[\u2013\u2014]/);
      expect(all).not.toContain("!");
      expect(all).not.toMatch(/\b(embark|unlock|comprehensive|seamless|holistic|journey|empower|world-class)\b/i);
      expect(all).not.toMatch(/pakistan|karachi|\bPKR\b|\brupees?\b/i);
    }
  });
});

describe("sending", () => {
  const configure = () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("EMAIL_FROM", "Al Hikma Quran Academy <notices@mail.example>");
  };

  it("says why nothing was sent when the address is bad, the service is not set up or the link is gone", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    expect(await sendTeamEmail(base({ to: "not-an-email" }))).toEqual({ sent: false, reason: "the address is not a valid email address." });
    expect(await sendTeamEmail(base())).toEqual({ sent: false, reason: "the email service is not set up yet." });
    expect(await sendTeamEmail(link({ token: null }))).toEqual({ sent: false, reason: "the invitation link is no longer available here." });
  });

  it("sends one request to the email service with a key that is the same for the same link", async () => {
    configure();
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response("{}", { status: 200 }); }));
    expect(await sendTeamEmail(link())).toEqual({ sent: true, reason: null });
    expect(await sendTeamEmail(link())).toEqual({ sent: true, reason: null });
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe("https://api.resend.com/emails");
    const key = (c: { init: RequestInit }) => (c.init.headers as Record<string, string>)["Idempotency-Key"];
    expect(key(calls[0])).toBe(key(calls[1]));
    expect(key(calls[0])).toMatch(/^team-[0-9a-f]{32}$/);
    expect(key(calls[0])).not.toContain(TOKEN);
    const other = await sendTeamEmail(link({ token: "another-token" }));
    expect(other.sent).toBe(true);
    expect(key(calls[2])).not.toBe(key(calls[0]));
  });

  it("reports a refusal from the service as a plain sentence, without repeating what the service said", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(`bad request for ${TOKEN}`, { status: 422 })));
    const r = await sendTeamEmail(link());
    expect(r.sent).toBe(false);
    expect(r.reason).toBe("the email service did not accept it (error 422). Try again later.");
    expect(String(r.reason)).not.toContain(TOKEN);
  });

  it("says which kind of refusal it was, in its own words and never the service's", async () => {
    configure();
    const refuse = (status: number, name: string, message: string) =>
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ statusCode: status, name, message: `${message} ${TOKEN}` }), { status })));
    const why = async () => { const r = await sendTeamEmail(base()); expect(r.sent).toBe(false); expect(String(r.reason)).not.toContain(TOKEN); return r.reason; };
    refuse(403, "validation_error", "The mail.example domain is not verified. Please, add and verify your domain");
    expect(await why()).toBe("the domain these emails are sent from has not been verified in the email service.");
    refuse(403, "validation_error", "You can only send testing emails to your own email address (owner@example.com).");
    expect(await why()).toBe("the email service is still in test mode, so it only sends to its owner's own address.");
    refuse(429, "daily_quota_exceeded", "You have reached your daily email sending quota.");
    expect(await why()).toContain("sending limit has been reached");
    refuse(429, "rate_limit_exceeded", "Too many requests.");
    expect(await why()).toBe("the email service is busy. Try again in a minute.");
    refuse(401, "invalid_api_key", "API key is invalid");
    expect(await why()).toBe("the email service did not accept our sending key.");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await why()).toBe("the email service could not be reached. Try again in a minute.");
  });

  describe("the key that stops a double press from sending twice", () => {
    const keysFor = async (mails: TeamMail[], at?: Date) => {
      configure();
      const keys: string[] = [];
      vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { keys.push((init.headers as Record<string, string>)["Idempotency-Key"]); return new Response("{}", { status: 200 }); }));
      if (at) vi.setSystemTime(at);
      for (const m of mails) await sendTeamEmail(m);
      return keys;
    };
    beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-31T10:00:00Z")); });
    afterEach(() => { vi.useRealTimers(); });

    it("is the same for the same message to the same person, so a double press sends once", async () => {
      const [a, b] = await keysFor([base({ kind: "waiting" }), base({ kind: "waiting" })]);
      expect(a).toBe(b);
      expect(a).toMatch(/^team-[0-9a-f]{32}$/);
      expect(a).not.toContain("aisha");
    });

    it("changes when the message changes, so adding the same person again with a name or a title is never refused as a conflict", async () => {
      const [plain, named, titled] = await keysFor([base({ kind: "waiting", name: null }), base({ kind: "waiting", name: "Aisha Rahman" }), base({ kind: "waiting", role: "helper", title: "Accountant" })]);
      expect(new Set([plain, named, titled]).size).toBe(3);
    });

    it("changes after a few minutes, so adding someone again later sends again instead of being answered with the old send", async () => {
      const [first] = await keysFor([base({ kind: "waiting" })]);
      vi.setSystemTime(new Date("2026-12-31T10:06:00Z"));
      const [later] = await keysFor([base({ kind: "waiting" })]);
      expect(later).not.toBe(first);
    });
  });
});
