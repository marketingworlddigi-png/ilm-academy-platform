"use client";
import { Fragment, useActionState, useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { requestTrial, sendContact } from "@/app/[locale]/trial-actions";
import { COURSES, GROUPS, GROUP_ORDER, type Course } from "@/content/academy/courses";
import { NAME_MESSAGE, NAME_MIN_LETTERS, EMAIL_MESSAGE, ageHint, checkAges, checkEmail, checkLearnerName, checkName, cleanAge, cleanEmail, cleanLearnerName, cleanName } from "@/lib/form-checks";
import { field, hint, label } from "./form-styles";
import { PhoneField } from "./phone-field";

/** What the course drop-down needs from a course. */
export type CourseChoice = Pick<Course, "slug" | "group" | "name">;
import {
  DAY_OPTS, FORMATS, GENDERS, LEARNER_GENDERS, LEARNER_NAME_LABEL, LEVELS, TIME_OPTS, TRIAL_IDLE, WHO, ZONES, zoneFromBrowser,
  type Intent, type TrialState,
} from "@/content/academy/trial";

// The free-trial form and the contact form. Both are client components for the same reasons as the platform's question form: the page is
// cached for everyone, so the time the form was opened is noted in the browser (a robot sends it instantly), and the answer shows in place.
// The server action does the real checking and says what is wrong in plain words.

const noopSubscribe = () => () => {};
/** The visitor's own time zone, read in the browser. The server renders the first option and the browser corrects it after hydration. */
function useBrowserZone(): string {
  return useSyncExternalStore(noopSubscribe, () => zoneFromBrowser(Intl.DateTimeFormat().resolvedOptions().timeZone), () => "America/New_York");
}

function Trap() {
  // Invisible and unreachable for a person; a robot fills it. A value means a robot, and the server pretends it worked.
  return (
    <div aria-hidden="true" className="absolute h-0 w-0 overflow-hidden opacity-0" style={{ insetInlineStart: "-9999px" }}>
      <label>Leave this empty<input type="text" name="company_site" tabIndex={-1} autoComplete="off" /></label>
    </div>
  );
}

function Chip({ name, value, children }: { name: string; value: string; children: ReactNode }) {
  return (
    <label className="cursor-pointer">
      <input type="checkbox" name={name} value={value} className="peer sr-only" />
      <span className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line bg-white px-3 text-[0.92rem] font-semibold text-ink transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
        {children}
      </span>
    </label>
  );
}

function useOpenedAt() {
  // Noted after the page loads (so the server markup never differs from the browser's); 0 means "not opened yet" and the action refuses it.
  const t = useRef(0);
  useEffect(() => { t.current = Date.now(); }, []);
  return t;
}

// A form action makes React empty every field once it finishes, even when the answer is an error, which would wipe what a person typed.
// Sending the data from the submit event instead leaves the fields as they are, so only a successful send clears the form.
function useSend(run: (fd: FormData) => void, opened: { current: number }) {
  const [, startTransition] = useTransition();
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("opened_at", String(opened.current));
    startTransition(() => run(fd));
  };
}

function Done({ state, again }: { state: TrialState; again: () => void }) {
  return (
    <div role="status" className="space-y-4">
      <p className="rounded-xl border border-primary/20 bg-[#dff1f3] p-5 text-lg font-semibold leading-relaxed text-primary-dark">{state.message}</p>
      <button type="button" onClick={again} className="text-sm font-semibold text-primary underline underline-offset-4">Send another request</button>
    </div>
  );
}

function Failure({ state }: { state: TrialState }) {
  if (state.status !== "error") return null;
  return <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{state.message}</p>;
}

function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={pending} className="btn-shine relative inline-flex min-h-12 items-center justify-center rounded-[10px] bg-gold px-7 py-3 text-base font-bold text-ink transition-shadow hover:shadow-[0_0_0_4px_rgba(245,166,35,0.28)] disabled:cursor-not-allowed disabled:opacity-60">
      {pending ? "Sending..." : children}
    </button>
  );
}

// The plain fields. Each one stops a character it cannot take from being typed or pasted, and says in plain words what is wrong when
// what is left is still not usable. The server checks the same rules again with the same code (src/lib/form-checks.ts).

// The trial and enroll form already asks who the lesson is for. For "Myself" the one name is the learner's, so it is just "Name"; for anyone else
// it becomes "Your name" and a second box asks for the learner's own name. The contact form keeps "Your name".
function NameField({ text = "Your name" }: { text?: string }) {
  return (
    <label className={label}>{text}
      <input
        className={field} type="text" name="name" required minLength={NAME_MIN_LETTERS} maxLength={120} autoComplete="name" autoCapitalize="words"
        onInput={(e) => {
          const el = e.currentTarget;
          const v = cleanName(el.value);
          if (v !== el.value) el.value = v;
          el.setCustomValidity(v && !checkName(v).ok ? NAME_MESSAGE : "");
        }}
      />
    </label>
  );
}

/**
 * The learner's own name, asked when the lesson is not for the person filling in the form, so the academy can tell who asked from who will
 * learn. For more than one child it takes commas, so "Aisha, Omar" can be typed.
 */
function LearnerNameField({ who }: { who: string }) {
  const many = who === "children";
  const ref = useRef<HTMLInputElement>(null);
  // Switching between one child and several changes what is allowed, so what is already typed is checked again then.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = checkLearnerName(el.value, many);
    el.setCustomValidity(el.value.trim() && !r.ok ? r.message : "");
  }, [many]);
  return (
    <label className={label}>{LEARNER_NAME_LABEL[who] ?? "Learner's name"}
      <input
        ref={ref} className={field} type="text" name="learner_name" required minLength={NAME_MIN_LETTERS} maxLength={120} autoComplete="off" autoCapitalize="words"
        placeholder={many ? "For example Aisha, Omar" : undefined}
        onInput={(e) => {
          const el = e.currentTarget;
          const v = cleanLearnerName(el.value, many);
          if (v !== el.value) el.value = v;
          const r = checkLearnerName(v, many);
          el.setCustomValidity(v.trim() && !r.ok ? r.message : "");
        }}
      />
      {many && <span className={`block ${hint}`}>Separate the names with commas.</span>}
    </label>
  );
}

function EmailField() {
  return (
    <label className={label}>Email
      <input
        className={field} type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr" inputMode="email"
        autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="you@example.com"
        onInput={(e) => {
          const el = e.currentTarget;
          const v = cleanEmail(el.value);
          if (v !== el.value) el.value = v;
          el.setCustomValidity(v && !checkEmail(v).ok ? EMAIL_MESSAGE : "");
        }}
      />
    </label>
  );
}

function syncAge(el: HTMLInputElement, many: boolean) {
  const r = checkAges(el.value, many);
  el.setCustomValidity(r.ok ? "" : r.message);
}

/** Digits only. For more than one child it also takes commas and spaces, so "7, 9, 12" can be typed. */
function AgeField({ many }: { many: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  // The same words mean something different once the visitor switches between one child and several, so the box is checked again then.
  useEffect(() => { if (ref.current) syncAge(ref.current, many); }, [many]);
  return (
    <label className={label}>Age of the student <span className="font-normal text-muted">(optional)</span>
      <input
        ref={ref} className={field} type="text" name="age" inputMode={many ? "text" : "numeric"} autoComplete="off" dir="ltr"
        maxLength={many ? 40 : 2} placeholder={many ? "For example 7, 9, 12" : "For example 7"}
        onInput={(e) => {
          const el = e.currentTarget;
          const v = cleanAge(el.value, many);
          if (v !== el.value) el.value = v;
          syncAge(el, many);
        }}
      />
      <span className={`block ${hint}`}>{ageHint(many)}</span>
    </label>
  );
}

function TrialInner({ defaultCourse, intent, again, courses, referral, showReferral }: { defaultCourse?: string; intent: Intent; again: () => void; courses: CourseChoice[]; referral?: string; showReferral: boolean }) {
  const enrolling = intent === "enroll";
  const [state, run, pending] = useActionState(requestTrial, TRIAL_IDLE);
  const opened = useOpenedAt();
  const send = useSend(run, opened);
  const detected = useBrowserZone();
  const [picked, setPicked] = useState<string | null>(null);
  const zone = picked ?? detected;
  // "Both" (boys and girls) only makes sense when more than one child is named, so it is offered for that choice alone.
  const [who, setWho] = useState(WHO[0].v);

  if (state.status === "sent") return <Done state={state} again={again} />;

  // For "Myself" the one name is the learner's. For anyone else the name box is the person who asked, and the learner's own name is asked
  // in a box of its own, next to the age.
  // Each box has its own key, so a box keeps what was typed in it when the others around it change.
  const boxes: ReactNode[] = who === "me"
    ? [
        <Fragment key="name"><NameField text="Name" /></Fragment>,
        <Fragment key="email"><EmailField /></Fragment>,
        <Fragment key="phone"><PhoneField /></Fragment>,
        <Fragment key="age"><AgeField many={false} /></Fragment>,
      ]
    : [
        <Fragment key="learner"><LearnerNameField who={who} /></Fragment>,
        <Fragment key="age"><AgeField many={who === "children"} /></Fragment>,
        <Fragment key="name"><NameField text={who === "adult" ? "Your name" : "Your name (parent or guardian)"} /></Fragment>,
        <Fragment key="email"><EmailField /></Fragment>,
        <Fragment key="phone"><PhoneField /></Fragment>,
      ];

  return (
    <form onSubmit={send} className="space-y-7">
      <Trap />
      <input type="hidden" name="intent" value={intent} />

      <fieldset>
        <legend className={label}>{enrolling ? "Who is enrolling?" : "Who is the lesson for?"}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {WHO.map((o, i) => (
            <label key={o.v} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 text-[0.98rem] has-[:checked]:border-primary has-[:checked]:bg-[#e8f4f5]">
              <input type="radio" name="who" value={o.v} defaultChecked={i === 0} onChange={() => setWho(o.v)} className="h-4 w-4 accent-primary" />
              {o.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={label}>The learner is</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {LEARNER_GENDERS.filter((o) => o.v !== "both" || who === "children").map((o, i) => (
            <label key={o.v} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 text-[0.98rem] has-[:checked]:border-primary has-[:checked]:bg-[#e8f4f5]">
              <input type="radio" name="learner_gender" value={o.v} required={i === 0} className="h-4 w-4 accent-primary" />
              <span>{o.label}<span className="block text-[0.8rem] font-normal text-muted">{o.sub}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Each box keeps its own key, so choosing another answer above moves the boxes without clearing what was typed. */}
      <div className="grid gap-5 sm:grid-cols-2">
        {boxes}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className={label}>Current level
          <select className={field} name="level" defaultValue="unsure">
            {LEVELS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
        </label>
        <label className={label}>What would you like to learn?
          <select className={field} name="course" defaultValue={defaultCourse ?? ""}>
            <option value="">Not sure yet, help me choose</option>
            {GROUP_ORDER.map((g) => (
              <optgroup key={g} label={GROUPS[g].name}>
                {courses.filter((c) => c.group === g).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className={label}>Lesson format
          <select className={field} name="format" defaultValue="unsure">
            {FORMATS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
        </label>
        <label className={label}>Teacher
          <select className={field} name="gender" defaultValue="any">
            {GENDERS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
        </label>
      </div>

      <div className="space-y-5 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <label className={label}>Your time zone
          <select className={field} name="zone" value={zone} onChange={(e) => setPicked(e.target.value)}>
            {ZONES.map((g) => (
              <optgroup key={g.group} label={g.group}>
                {g.items.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
              </optgroup>
            ))}
          </select>
          <span className={`block ${hint}`}>We pick this from your device. Change it if it is wrong, so the time we offer is in your own clock.</span>
        </label>
        <fieldset>
          <legend className={label}>Days that could work <span className="font-normal text-muted">(pick any)</span></legend>
          <div className="mt-2 flex flex-wrap gap-2">{DAY_OPTS.map((o) => <Chip key={o.v} name="days" value={o.v}>{o.label}</Chip>)}</div>
        </fieldset>
        <fieldset>
          <legend className={label}>Times that could work <span className="font-normal text-muted">(pick any, in your own time zone)</span></legend>
          <div className="mt-2 flex flex-wrap gap-2">{TIME_OPTS.map((o) => <Chip key={o.v} name="times" value={o.v}>{o.label}</Chip>)}</div>
        </fieldset>
      </div>

      <label className={label}>Anything we should know <span className="font-normal text-muted">(optional)</span>
        <textarea className={`${field} min-h-24 resize-y`} name="note" maxLength={400} rows={3} placeholder="A learning difficulty, a sibling who will join, a goal such as finishing the Quran by Ramadan" />
      </label>

      {showReferral && (
        <details className="rounded-xl border border-line bg-white/60 px-4 py-3" open={Boolean(referral)}>
          <summary className="cursor-pointer text-[0.95rem] font-semibold text-primary-dark">Have a referral code?</summary>
          <label className={`${label} mt-3 block`}>Referral code <span className="font-normal text-muted">(optional)</span>
            <input className={`${field} uppercase tracking-widest`} dir="ltr" name="ref" maxLength={20} autoComplete="off" defaultValue={referral} placeholder="Given to you by a family who learns with us" />
          </label>
        </details>
      )}

      <label className="flex items-start gap-3 text-[0.95rem] leading-relaxed text-ink">
        <input type="checkbox" name="consent" value="yes" required className="mt-1 h-5 w-5 shrink-0 accent-primary" />
        <span>I am the parent or guardian of any child named here, or an adult learning for myself, and I have read the <a className="font-semibold text-primary underline underline-offset-4" href="/privacy" target="_blank" rel="noopener">privacy policy</a>.</span>
      </label>

      <Failure state={state} />
      <div className="flex flex-wrap items-center gap-4">
        <Submit pending={pending}>{enrolling ? "Send my enrollment request" : "Request my free trial class"}</Submit>
        <p className="text-sm text-muted">{enrolling ? "Sending this does not charge you." : "Free. No card needed."}</p>
      </div>
    </form>
  );
}

/** The free-trial request, or (intent "enroll") the request to enroll. Remounts when the visitor chooses to send another. */
export function TrialForm({ defaultCourse, intent = "trial", courses = COURSES, referral, showReferral = true }: { defaultCourse?: string; intent?: Intent; courses?: CourseChoice[]; referral?: string; showReferral?: boolean }) {
  const [round, setRound] = useState(0);
  return <TrialInner key={round} defaultCourse={defaultCourse} intent={intent} courses={courses} referral={referral} showReferral={showReferral} again={() => setRound((n) => n + 1)} />;
}

function ContactInner({ again }: { again: () => void }) {
  const [state, run, pending] = useActionState(sendContact, TRIAL_IDLE);
  const opened = useOpenedAt();
  const send = useSend(run, opened);
  if (state.status === "sent") return <Done state={state} again={again} />;
  return (
    <form onSubmit={send} className="space-y-5">
      <Trap />
      <div className="grid gap-5 sm:grid-cols-2">
        <NameField />
        <EmailField />
      </div>
      <PhoneField />
      <label className={label}>Your question
        <textarea className={`${field} min-h-32 resize-y`} name="message" required minLength={5} maxLength={600} rows={5} />
        <span className={`block ${hint}`}>Please do not include a child&rsquo;s full name or address here. Ask your question, and we will collect what we need when we reply.</span>
      </label>
      <Failure state={state} />
      <Submit pending={pending}>Send my question</Submit>
    </form>
  );
}

export function ContactForm() {
  const [round, setRound] = useState(0);
  return <ContactInner key={round} again={() => setRound((n) => n + 1)} />;
}
