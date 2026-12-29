"use server";
import { z } from "zod";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { emailConfigured, sendEnquiryConfirmation, sendQueuedEmails } from "@/modules/notifications/mailer";
import { sendRequestAlert } from "@/modules/notifications/request-alert";
import { isMissingMigration } from "@/modules/academy-platform/errors";
import { ENQUIRY_HEADING, ENQUIRY_MIN_FILL_MS } from "@/modules/academy-platform/engagement-labels";
import { isAcademyMode } from "@/lib/site-mode";
import { siteCoursesForRoute } from "@/lib/site-courses-live";
import { EMAIL_MESSAGE, NAME_MESSAGE, checkAges, checkEmail, checkLearnerName, checkName } from "@/lib/form-checks";
import { PHONE_MESSAGE, checkPhone } from "@/lib/phone-countries";
import { cleanReferralCode } from "@/modules/academy-platform/referral-code";
import {
  DAY_OPTS, FORMATS, GENDERS, INTENTS, LEARNER_GENDERS, LEARNER_NAME_MISSING, LEVELS, TIME_OPTS, TRIAL_NOT_READY, WHO, ZONE_VALUES, ZONES, labelOf,
  type Intent, type TrialState,
} from "@/content/academy/trial";

// The free-trial form and the contact form on the academy site. Both save a question into the inbox of the house academy (the academy in
// the platform named by HOUSE_ACADEMY_SLUG on the server) through the same database function the platform's own question form uses, so
// the database's own limits on how many one person can send still apply. This file writes plain English: the academy site is English only,
// and these strings do not go through the platform's translation dictionary.

const TOO_FAST = "Please read the form once more, then send it again.";
const FAILED = "The request was not sent. Please check your connection and try again.";
const LIMIT = "Too many requests have been sent from here. Please try again later.";
const SENT_ENROLL = "Thank you. We have your enrollment request and will reply by email, or by phone if you gave a number, with the plan, the fee in your currency and the first class times.";
const SENT_TRIAL = "Thank you. We have your request and will reply by email, or by phone if you gave a number, to arrange a time that suits you.";
const SENT_CONTACT = "Thank you. We have your message and will reply by email, or by phone if you gave a number.";

const text = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const one = (opts: { v: string }[]) => z.enum(opts.map((o) => o.v) as [string, ...string[]]);

// The name, email and phone rules live in src/lib (form-checks.ts and phone-countries.ts), the same code the browser uses to stop a wrong
// character being typed, so the two can never disagree. The browser can be bypassed, which is why the server checks again.
const contactFields = {
  name: z.string().trim().min(1, "Enter your name").refine((v) => checkName(v).ok, NAME_MESSAGE)
    .transform((v) => { const r = checkName(v); return r.ok ? r.value : v; }),
  email: z.string().trim().min(1, "Enter your email address").refine((v) => checkEmail(v).ok, EMAIL_MESSAGE),
  phone: z.string().max(40, PHONE_MESSAGE).refine((v) => checkPhone(v).ok, PHONE_MESSAGE)
    .transform((v) => { const r = checkPhone(v); return r.ok ? r.value : null; }),
};

const trialSchema = z.object({
  ...contactFields,
  intent: z.enum(INTENTS as [Intent, ...Intent[]]),
  zone: z.enum(ZONE_VALUES as [string, ...string[]]),
  who: one(WHO),
  learner_name: z.string().max(300),
  learner_gender: z.enum(["male", "female", "both"], { error: "Choose whether the learner is male or female" }),
  age: text(40),
  level: one(LEVELS),
  format: one(FORMATS),
  course: z.string().trim().max(60).transform((v) => v || null),
  days: z.array(one(DAY_OPTS)).max(7),
  times: z.array(one(TIME_OPTS)).max(5),
  gender: one(GENDERS),
  note: text(400),
  consent: z.literal("yes", { error: "Please confirm you are the parent or guardian, or an adult learner" }),
}).refine((d) => d.learner_gender !== "both" || d.who === "children", {
  message: "Choose male or female. Both is only for more than one child.", path: ["learner_gender"],
});

const contactSchema = z.object({
  ...contactFields,
  message: z.string().trim().min(5, "Write your question (5 to 600 characters)").max(600, "Write your question (5 to 600 characters)"),
});

type Parsed<T> = { ok: true; data: T } | { ok: false; message: string };

/** The checks every public form shares: the robot trap, the minimum fill time and the switch for booking. */
async function gate(fd: FormData): Promise<TrialState | null> {
  if (!isAcademyMode()) return { status: "error", message: TRIAL_NOT_READY };
  // A robot fills every field it finds. A person never sees this one, so a value means a robot: pretend it worked and store nothing.
  if (String(fd.get("company_site") ?? "").trim() !== "") return { status: "sent", message: SENT_TRIAL };
  const opened = Number(fd.get("opened_at"));
  if (!Number.isFinite(opened) || Date.now() - opened < ENQUIRY_MIN_FILL_MS) return { status: "error", message: TOO_FAST };
  return null;
}

function parse<T>(schema: z.ZodType<T>, raw: unknown): Parsed<T> {
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, message: r.error.issues[0]?.message ?? FAILED };
}

async function save(d: { name: string; email: string; phone: string | null; message: string; ref?: string }, sent: string): Promise<TrialState> {
  const slug = process.env.HOUSE_ACADEMY_SLUG?.trim();
  if (!slug || !/^[a-z0-9-]{2,60}$/.test(slug)) return { status: "error", message: TRIAL_NOT_READY };
  const supabase = await createClient();
  const args = { p_slug: slug, p_name: d.name, p_phone: d.phone, p_email: d.email, p_message: d.message, p_course: null };
  // A referral code never stops a request: the database ignores a code it cannot use and still saves the request. Until migration 58
  // is run the referral version does not exist, so the ordinary one is used and the code is simply not recorded.
  let { data: saved, error } = await supabase.rpc("submit_enquiry_with_referral", { ...args, p_ref: d.ref ?? null });
  if (error && isMissingMigration(error)) ({ data: saved, error } = await supabase.rpc("submit_enquiry", args));
  const enquiryId = saved && typeof saved === "object" && "id" in saved ? (saved as { id: unknown }).id : saved;
  if (!error) {
    // Two emails go out after the answer is sent back, so the visitor does not wait for the email provider: one to the academy's staff
    // and the visitor's own confirmation (queued by the database, migration 55). Both are sent from here, straight away: the
    // confirmation is claimed by its own request id (migration 56), so no older email in the queue can get in front of it. If that
    // does not deliver it (migration 56 not run yet, or the provider refused), the ordinary queue is drained instead and the hourly
    // notifications job keeps retrying. Each step has its own try, so one failing never stops the next, and none can change the
    // visitor's result. With no email key set this does nothing at all.
    if (emailConfigured()) {
      const id = typeof enquiryId === "string" ? enquiryId : null;
      after(async () => {
        try {
          const r = await sendRequestAlert({ name: d.name, email: d.email, phone: d.phone, message: d.message, academySlug: slug }, id);
          if (!r.sent) console.error("Could not send the staff alert.", r.reason);
        } catch (err) { console.error("Could not send the staff alert.", err instanceof Error ? err.message : err); }
        let delivered = false;
        try { if (id) delivered = (await sendEnquiryConfirmation(id)).sent > 0; } catch (err) { console.error("Could not send the confirmation email.", err instanceof Error ? err.message : err); }
        if (!delivered) {
          try { await sendQueuedEmails(5); } catch (err) { console.error("Could not send the confirmation email.", err instanceof Error ? err.message : err); }
        }
      });
    }
    return { status: "sent", message: sent };
  }
  if (isMissingMigration(error)) return { status: "error", message: TRIAL_NOT_READY };
  if (error.code === "53400") return { status: "error", message: LIMIT };
  if (error.code === "55000") return { status: "error", message: TRIAL_NOT_READY };
  return { status: "error", message: FAILED };
}

export async function requestTrial(_prev: TrialState, fd: FormData): Promise<TrialState> {
  const blocked = await gate(fd);
  if (blocked) return blocked;
  const p = parse(trialSchema, {
    intent: String(fd.get("intent") ?? "trial"),
    name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), phone: String(fd.get("phone") ?? ""),
    zone: String(fd.get("zone") ?? ""), who: String(fd.get("who") ?? ""), learner_name: String(fd.get("learner_name") ?? ""), learner_gender: String(fd.get("learner_gender") ?? ""),
    age: String(fd.get("age") ?? ""), level: String(fd.get("level") ?? ""), format: String(fd.get("format") ?? ""),
    course: String(fd.get("course") ?? ""), days: fd.getAll("days").map(String), times: fd.getAll("times").map(String),
    gender: String(fd.get("gender") ?? ""), note: String(fd.get("note") ?? ""), consent: String(fd.get("consent") ?? ""),
  });
  if (!p.ok) return { status: "error", message: p.message };
  const d = p.data;
  // The age depends on who the lessons are for (one age, or several for more than one child), so it is checked after the rest.
  const age = checkAges(d.age, d.who === "children");
  if (!age.ok) return { status: "error", message: age.message };
  // "Myself" asks for one name only, the learner's own. For anyone else the name box is the person who asked, so the learner's own name
  // is asked separately and kept on its own line, and a name typed for "Myself" in a stale form is never saved.
  let learnerName: string | null = null;
  if (d.who !== "me") {
    if (!d.learner_name.trim()) return { status: "error", message: LEARNER_NAME_MISSING[d.who] ?? "Enter the learner's name" };
    const ln = checkLearnerName(d.learner_name, d.who === "children");
    if (!ln.ok) return { status: "error", message: ln.message };
    learnerName = ln.value;
  }

  const zoneGroup = ZONES.find((g) => g.items.some((i) => i.v === d.zone));
  const zoneLabel = zoneGroup ? `${zoneGroup.group}, ${zoneGroup.items.find((i) => i.v === d.zone)?.label}` : d.zone;
  const course = d.course ? (await siteCoursesForRoute()).find((c) => c.slug === d.course)?.name ?? null : null;
  // The database keeps one message of up to 1000 characters, so the answers are packed into short labelled lines. The note is
  // already capped at 400, and the rest of the lines come from fixed choices, so the total stays inside the limit.
  const lines = [
    d.intent === "enroll" ? ENQUIRY_HEADING.enroll : ENQUIRY_HEADING.trial,
    `Learner: ${labelOf(WHO, d.who)}${age.value ? `, age ${age.value}` : ""}`,
    ...(learnerName ? [`Learner name: ${learnerName}`] : []),
    `Learner gender: ${labelOf(LEARNER_GENDERS, d.learner_gender)}`,
    `Level: ${labelOf(LEVELS, d.level)}`,
    `Wants: ${course ?? "Not sure yet"}, ${labelOf(FORMATS, d.format)}`,
    `Teacher: ${labelOf(GENDERS, d.gender)}`,
    `Time zone: ${zoneLabel}`,
    `Days: ${d.days.length ? d.days.join(", ") : "Any"}`,
    `Times: ${d.times.length ? d.times.map((t) => labelOf(TIME_OPTS, t)).join("; ") : "Any"}`,
    ...(d.note ? [`Note: ${d.note}`] : []),
  ];
  const ref = cleanReferralCode(String(fd.get("ref") ?? ""));
  return save({ name: d.name, email: d.email, phone: d.phone, message: lines.join("\n").slice(0, 1000), ref }, d.intent === "enroll" ? SENT_ENROLL : SENT_TRIAL);
}

export async function sendContact(_prev: TrialState, fd: FormData): Promise<TrialState> {
  const blocked = await gate(fd);
  if (blocked) return blocked;
  const p = parse(contactSchema, {
    name: String(fd.get("name") ?? ""), email: String(fd.get("email") ?? ""), phone: String(fd.get("phone") ?? ""),
    message: String(fd.get("message") ?? ""),
  });
  if (!p.ok) return { status: "error", message: p.message };
  const d = p.data;
  return save({ name: d.name, email: d.email, phone: d.phone, message: `QUESTION\n${d.message}` }, SENT_CONTACT);
}
