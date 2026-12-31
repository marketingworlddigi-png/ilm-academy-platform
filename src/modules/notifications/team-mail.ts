import "server-only";
import { absoluteUrl } from "@/lib/site";
import { defaultLocale, href } from "@/lib/i18n/config";
import { teamLoginUrl, teamSignupUrl } from "@/lib/auth/return-path";
import { contact } from "@/content/academy/brand";
import { esc, frame, HOUSE, isEmail, kit } from "./email-shell";
import { brandFor, fromLine, emailConfigured, post, refusalReason, senderAddress } from "./mailer";

// The emails a person gets when they are asked to join an academy's team. They are sent straight from the Team page, after the
// database has accepted the invitation or the add, so an email can never describe something that did not happen. Three cases:
//   link     an invitation link was made and the academy chose to email it. The link is the only way in, so it must reach one person.
//   joined   the address already has an account and was put on the team at once: sign in.
//   waiting  the address has no confirmed account yet: create one with exactly this address, and the place is applied at first sign-in.
// The link email is sent directly and never through the email queue. The queue keeps what it sends in a readable column, and the link is
// shown only once because the database stores only a scrambled copy of it. A failure to send never undoes the add or the invitation:
// the caller shows it as a plain sentence.

export type TeamRole = "teacher" | "administrator" | "helper";
export type TeamMail = {
  kind: "link" | "joined" | "waiting";
  /** The address the email goes to. */
  to: string;
  /** Their name when the academy typed it. Used in the greeting only when it is a plain name. */
  name?: string | null;
  role: TeamRole;
  /** A helper's job title, when the academy gave one. */
  title?: string | null;
  /** The single-use invitation token. Needed for kind "link", used nowhere else. */
  token?: string | null;
  /** The school's name on the platform edition. The academy website always uses its own name. */
  academyName?: string | null;
};

const PLAIN_NAME = /^\p{L}[\p{L} .'’-]{1,59}$/u;
const PLAIN_TITLE = /^\p{L}[\p{L}\p{N} .&'’/-]{1,39}$/u;
const plain = (v: string | null | undefined): string | null => (v && PLAIN_NAME.test(v.trim()) ? v.trim().replace(/\s{2,}/g, " ") : null);
const plainTitle = (v: string | null | undefined): string | null => (v && PLAIN_TITLE.test(v.trim()) ? v.trim().replace(/\s{2,}/g, " ") : null);

/** "a teacher", "an administrator", "a helper (Accountant)": what the person has been asked to be. */
export function roleSentence(role: TeamRole, title?: string | null): string {
  if (role === "teacher") return "a teacher";
  if (role === "administrator") return "an administrator";
  const t = plainTitle(title);
  return t ? `a helper (${t})` : "a helper";
}

const inviteUrl = (token: string) => absoluteUrl(href(defaultLocale, `/invite/${encodeURIComponent(token)}`));

export function renderTeamEmail(m: TeamMail, from: string): { payload: Record<string, unknown>; text: string } {
  const brand = brandFor({ academy_name: m.academyName ?? null, academy_logo: null, academy_color: null });
  const academy = brand.name;
  const k = kit(brand);
  const name = plain(m.name);
  const greeting = name ? `Assalamu alaikum ${name},` : "Assalamu alaikum,";
  const as = roleSentence(m.role, m.title);
  // Someone added straight to the team has no invitation link, so these open the team's own sign-up and sign-in pages (name, email and
  // password only), not the student registration page.
  const signIn = absoluteUrl(teamLoginUrl(defaultLocale));
  const signUp = absoluteUrl(teamSignupUrl(defaultLocale));

  let subject: string, title: string, intro: string[], stepsLabel: string, steps: string[], buttons: string[], note: string | null, why: string;
  const links: string[] = [];

  if (m.kind === "link") {
    if (!m.token) throw new Error("A link email needs the invitation token.");
    const url = inviteUrl(m.token);
    subject = `${academy}: you are invited to join the team`;
    title = "You are invited to join the team";
    intro = [`${academy} has invited you to join its team as ${as}. Open the invitation, and once you are signed in you are on the team.`];
    stepsLabel = "How to accept";
    steps = [
      "Select the button below. If you are not signed in, you are asked to sign in first.",
      "If you do not have an account yet, create one, then open the invitation again.",
      "Once you accept, the academy appears in your account.",
    ];
    buttons = [k.button(url, "Accept the invitation")];
    note = "This link works once and expires in 14 days. Please do not forward it, because whoever opens it first joins the team.";
    why = `You are getting this email because ${academy} invited this address to join its team. If you were not expecting it, you can ignore it. The link does nothing until someone opens it.`;
    links.push(`Accept the invitation: ${url}`);
  } else if (m.kind === "joined") {
    subject = `${academy}: you have been added to the team`;
    title = "You have been added to the team";
    intro = [`${academy} has added you to its team as ${as}. Your account is already set up, so you can sign in now with this email address.`];
    stepsLabel = "Where to start";
    steps = [
      "Sign in with this email address.",
      m.role === "teacher" ? "Your classes are under My classes. Each class has a link that opens in your browser." : "Open the academy dashboard to see the areas you can use.",
      "If something looks missing, reply to this email and we will look into it.",
    ];
    buttons = [k.button(signIn, "Sign in")];
    note = null;
    why = `You are getting this email because ${academy} added this address to its team. If that is a mistake, reply to this email and we will put it right.`;
    links.push(`Sign in: ${signIn}`);
  } else {
    subject = `${academy}: create your account to join the team`;
    title = "One step to join the team";
    intro = [`${academy} has added you to its team as ${as}. To start, create your account using this exact email address. You join the team automatically the first time you sign in.`];
    stepsLabel = "How to join";
    steps = [
      "Open the sign-up page and create your account with the email address this message was sent to. A different address will not be matched to your place.",
      "Confirm your email if you are asked to.",
      "Sign in. You are on the team straight away. The place is held for 30 days.",
    ];
    buttons = [k.button(signUp, "Create your account"), k.button(signIn, "Sign in", true)];
    note = `Use this address when you sign up: ${m.to}`;
    why = `You are getting this email because ${academy} added this address to its team. If that is a mistake, reply to this email and we will put it right.`;
    links.push(`Create your account: ${signUp}`, `Sign in: ${signIn}`);
  }

  const replyTo = contact().email;
  const inner = k.h1(title) + k.p(greeting) + intro.map((x) => k.p(x)).join("") + k.actions(...buttons) + (note ? k.callout(note) : "")
    + k.label(stepsLabel) + k.steps(steps)
    + (isEmail(replyTo)
      ? k.pHtml(`Questions? Reply to this email, or write to <a href="mailto:${esc(replyTo)}" style="color:${brand.color};font-weight:bold;">${esc(replyTo)}</a>.`)
      : k.p("Questions? Reply to this email."))
    + k.signoff("Warm regards,", `The ${academy} team`);
  const html = frame({ lang: "en", title, preheader: intro[0], brand, body: inner, footer: `<span style="color:${HOUSE.muted};">${esc(why)}</span>` });
  const text = [title, "", greeting, "", ...intro.flatMap((x) => [x, ""]), ...links, "", note, note ? "" : null, stepsLabel, ...steps.map((x, i) => `${i + 1}. ${x}`), "", "Warm regards,", `The ${academy} team`]
    .filter((x) => x !== null).join("\n");
  const payload: Record<string, unknown> = { from, to: [m.to], subject, html, text };
  if (isEmail(replyTo)) payload.reply_to = replyTo;
  return { payload, text };
}

/** How long the same message to the same person counts as one press of the button. */
const SAME_PRESS_MS = 5 * 60_000;

/**
 * The same key for the same message to the same person within a few minutes, or for the same link, so pressing the button twice
 * cannot send two emails. The message itself is part of the key: the email service refuses a key it has seen before with different
 * content, so a key made only from the address and the day would turn away a second add that carried a new name or a new link.
 */
async function keyFor(m: TeamMail, payload: Record<string, unknown>): Promise<string> {
  const raw = m.kind === "link"
    ? `team-link|${m.token ?? ""}|${JSON.stringify(payload)}`
    : `team-${m.kind}|${m.to.toLowerCase()}|${JSON.stringify(payload)}|${Math.floor(Date.now() / SAME_PRESS_MS)}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return `team-${Array.from(new Uint8Array(digest)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Sends one team email. Returns why nothing was sent instead of throwing, so the page can say so and carry on. */
export async function sendTeamEmail(m: TeamMail): Promise<{ sent: boolean; reason: string | null }> {
  if (!isEmail(m.to)) return { sent: false, reason: "the address is not a valid email address." };
  if (m.kind === "link" && !m.token) return { sent: false, reason: "the invitation link is no longer available here." };
  const apiKey = process.env.RESEND_API_KEY;
  const address = senderAddress(process.env.EMAIL_FROM);
  if (!emailConfigured() || !apiKey || !address) return { sent: false, reason: "the email service is not set up yet." };
  const { payload } = renderTeamEmail(m, fromLine(brandFor({ academy_name: m.academyName ?? null, academy_logo: null, academy_color: null }).name, address));
  const r = await post(apiKey, await keyFor(m, payload), payload);
  return r.ok ? { sent: true, reason: null } : { sent: false, reason: refusalReason(r) };
}
