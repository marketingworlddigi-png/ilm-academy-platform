import "server-only";
import { absoluteUrl } from "@/lib/site";
import { defaultLocale, href } from "@/lib/i18n/config";
import { contact } from "@/content/academy/brand";
import { esc, frame, HOUSE, isEmail, kit } from "./email-shell";
import { brandFor, fromLine, emailConfigured, post, senderAddress } from "./mailer";

// The email that tells a person they have been added as a student. It is sent from the "Add a student" page, straight after the database
// has accepted the student, so it can never say something that did not happen. Three cases, because what a person has to do next differs:
//   joined   the address already has an account: sign in.
//   waiting  the address has no account yet: create one with exactly this address, and the place is ready at first sign-in.
//   family   a child, spouse or parent added under someone's address: the notices come to that address, and the learner needs no account.
// Nothing here reads or writes the database, and a failure to send never undoes the student: the caller shows it as a plain sentence.

export type WelcomeKind = "joined" | "waiting" | "family";
export type Welcome = {
  kind: WelcomeKind;
  /** The address the email goes to: the student's own, or the family's. */
  to: string;
  /** The student's name as typed. Used in the greeting (joined, waiting) or the subject (family) only when it is a plain name. */
  name: string;
  /** The course they were placed in, when one was chosen. */
  course: string | null;
  /** The school's name on the platform edition. The academy website always uses its own name. */
  academyName?: string | null;
};

const PLAIN_NAME = /^\p{L}[\p{L} .'’-]{1,59}$/u;
const plain = (v: string | null | undefined): string | null => (v && PLAIN_NAME.test(v.trim()) ? v.trim().replace(/\s{2,}/g, " ") : null);
const firstWord = (v: string) => v.split(" ")[0];

export function renderWelcome(w: Welcome, from: string): { payload: Record<string, unknown>; text: string } {
  const brand = brandFor({ academy_name: w.academyName ?? null, academy_logo: null, academy_color: null });
  const academy = brand.name;
  const k = kit(brand);
  const name = plain(w.name);
  const course = w.course?.trim() ? w.course.trim().slice(0, 120) : null;
  const signIn = absoluteUrl(href(defaultLocale, "/login"));
  const signUp = absoluteUrl(href(defaultLocale, "/signup"));
  const greeting = name ? `Assalamu alaikum ${name},` : "Assalamu alaikum,";
  const inCourse = course ? ` in ${course}` : "";

  let subject: string, title: string, intro: string[], steps: string[], stepsLabel: string, buttons: string[], note: string | null, why: string;

  if (w.kind === "joined") {
    subject = `Welcome to ${academy}`;
    title = `Welcome to ${academy}`;
    intro = [`You have been added as a student${inCourse}. Your account is already set up, so you can sign in now with this email address.`];
    stepsLabel = "Before your first class";
    steps = [
      "Sign in with this email address. Your classes, and the link to join each one, are in your account.",
      "A class link opens in your browser. There is nothing to install.",
      "After each lesson you get a short written note on how it went.",
    ];
    buttons = [k.button(signIn, "Sign in")];
    note = null;
    why = `You are getting this email because ${academy} added this address as a student. If that is a mistake, reply to this email and we will put it right.`;
  } else if (w.kind === "waiting") {
    subject = `${academy}: finish setting up your account`;
    title = "One step to finish";
    intro = [`You have been added as a student${inCourse}. Your place is ready. To see your classes, create your account using this exact email address.`];
    stepsLabel = "How to join";
    steps = [
      "Open the sign-up page and create your account with the email address this message was sent to. A different address will not be matched to your place.",
      "Confirm your email if you are asked to.",
      "Sign in. Your place and your classes appear straight away.",
    ];
    buttons = [k.button(signUp, "Create your account"), k.button(signIn, "Sign in", true)];
    note = `Use this address when you sign up: ${w.to}`;
    why = `You are getting this email because ${academy} added this address as a student. If that is a mistake, reply to this email and we will put it right.`;
  } else {
    const child = plain(w.name);
    subject = child ? `${child} has been added to ${academy}` : `A new learner has been added to ${academy}`;
    title = child ? `${child} has been added` : "A new learner has been added";
    const who = child ? firstWord(child) : "the learner";
    intro = [
      `${child ?? "The learner"} is now a student${inCourse}, under this email address. No account is needed for ${who}.`,
      `Class reminders, the link to join each class and fee notices for ${who} will come to this address, with the name at the start of the subject so you can tell the emails apart.`,
    ];
    stepsLabel = "What to expect";
    steps = [
      "Before each class an email arrives here with the time and a link. The link opens in a browser, so there is nothing to install.",
      "After each lesson the teacher writes a short note on how it went.",
      "A parent is welcome to sit in on any lesson.",
    ];
    buttons = [];
    note = null;
    why = `You are getting this email because ${academy} added a learner under this address. If that is a mistake, reply to this email and we will put it right.`;
  }

  const replyTo = contact().email;
  const inner = k.h1(title) + k.p(greeting) + intro.map((x) => k.p(x)).join("") + k.actions(...buttons) + (note ? k.callout(note) : "")
    + k.label(stepsLabel) + k.steps(steps)
    + (isEmail(replyTo) ? k.pHtml(`Questions? Reply to this email, or write to <a href="mailto:${esc(replyTo)}" style="color:${brand.color};font-weight:bold;">${esc(replyTo)}</a>.`) : k.p("Questions? Reply to this email."))
    + k.signoff("Warm regards,", `The ${academy} team`);
  const html = frame({ lang: "en", title, preheader: intro[0], brand, body: inner, footer: `<span style="color:${HOUSE.muted};">${esc(why)}</span>` });
  const links = w.kind === "waiting" ? [`Create your account: ${signUp}`, `Sign in: ${signIn}`] : w.kind === "joined" ? [`Sign in: ${signIn}`] : [];
  const text = [title, "", greeting, "", ...intro.flatMap((x) => [x, ""]), ...links, links.length ? "" : null, note, note ? "" : null, stepsLabel, ...steps.map((x, i) => `${i + 1}. ${x}`), "", "Warm regards,", `The ${academy} team`, "", why]
    .filter((x) => x !== null).join("\n");
  const payload: Record<string, unknown> = { from, to: [w.to], subject, html, text };
  if (isEmail(replyTo)) payload.reply_to = replyTo;
  return { payload, text };
}

/** A short key that is the same for the same person, case and day, so pressing the button twice cannot send two welcomes. */
async function keyFor(w: Welcome): Promise<string> {
  const raw = `${w.kind}|${w.to.toLowerCase()}|${w.name.trim().toLowerCase()}|${w.course ?? ""}|${new Date().toISOString().slice(0, 10)}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return `welcome-${Array.from(new Uint8Array(digest)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Sends the welcome. Returns why nothing was sent instead of throwing, so the page can say so and carry on. */
export async function sendWelcome(w: Welcome): Promise<{ sent: boolean; reason: string | null }> {
  if (!isEmail(w.to)) return { sent: false, reason: "the address is not a valid email address." };
  const apiKey = process.env.RESEND_API_KEY;
  const address = senderAddress(process.env.EMAIL_FROM);
  if (!emailConfigured() || !apiKey || !address) return { sent: false, reason: "the email service is not set up yet." };
  const { payload } = renderWelcome(w, fromLine(brandFor({ academy_name: w.academyName ?? null, academy_logo: null, academy_color: null }).name, address));
  const r = await post(apiKey, await keyFor(w), payload);
  return r.ok ? { sent: true, reason: null } : { sent: false, reason: "the email service did not accept it. Try again later." };
}
