"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/i18n/config";
import type { AskState } from "@/modules/academy-platform/engagement-labels";

// The question form on an academy's public page. The page is cached for everyone, so this is a client component: it records when it was
// opened (a robot sends the form instantly), and shows the answer in place instead of leaving the page. The server action does the checking.

export type EnquiryLabels = {
  name: string; phone: string; phoneHelp: string; email: string; course: string; anyCourse: string;
  message: string; messageHelp: string; send: string; sending: string; again: string; trap: string;
};

const initial: AskState = { status: "idle", message: "" };
const field = "mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-[0.95rem] text-ink placeholder:text-ink-soft/60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ac-text)]";

function Form({ slug, locale, courses, labels, action, onAgain }: {
  slug: string; locale: Locale; courses: { id: string; title: string }[]; labels: EnquiryLabels;
  action: (prev: AskState, fd: FormData) => Promise<AskState>; onAgain: () => void;
}) {
  const [state, run, pending] = useActionState(action, initial);
  // Noted after the page loads (so the server markup never differs from the browser's) and added to the form when it is sent; 0 means "not opened yet" and is refused by the action.
  const opened = useRef(0);
  useEffect(() => { opened.current = Date.now(); }, []);

  if (state.status === "sent") {
    return (
      <div role="status" className="space-y-4">
        <p className="rounded-xl bg-[var(--ac-tint)] p-4 font-semibold text-[var(--ac-text)]">{state.message}</p>
        <button type="button" onClick={onAgain} className="text-sm font-semibold text-[var(--ac-text)] underline underline-offset-4">{labels.again}</button>
      </div>
    );
  }

  return (
    <form action={(fd) => { fd.set("opened_at", String(opened.current)); run(fd); }} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="slug" value={slug} />
      {/* The trap: invisible and unreachable for a person, a robot fills it. */}
      <div aria-hidden="true" className="absolute h-0 w-0 overflow-hidden opacity-0" style={{ insetInlineStart: "-9999px" }}>
        <label>{labels.trap}<input type="text" name="company_site" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <label className="block text-sm font-semibold">
        {labels.name}
        <input className={field} type="text" name="name" required minLength={2} maxLength={120} autoComplete="name" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          {labels.phone}
          <input className={field} type="tel" inputMode="tel" name="phone" maxLength={20} autoComplete="tel" dir="ltr" placeholder="0300 1234567" />
        </label>
        <label className="block text-sm font-semibold">
          {labels.email}
          <input className={field} type="email" name="email" maxLength={254} autoComplete="email" dir="ltr" placeholder="name@example.com" />
        </label>
      </div>
      <p className="-mt-2 text-[0.82rem] font-normal text-ink-soft">{labels.phoneHelp}</p>
      {courses.length > 0 && (
        <label className="block text-sm font-semibold">
          {labels.course}
          <select className={field} name="course" defaultValue="">
            <option value="">{labels.anyCourse}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
      )}
      <label className="block text-sm font-semibold">
        {labels.message}
        <textarea className={`${field} min-h-28 resize-y`} name="message" required minLength={5} maxLength={1000} rows={4} />
      </label>
      <p className="-mt-2 text-[0.82rem] font-normal text-ink-soft">{labels.messageHelp}</p>

      {state.status === "error" && <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{state.message}</p>}
      <button type="submit" disabled={pending} className="inline-flex items-center justify-center rounded-xl bg-[var(--ac)] px-6 py-3 font-bold text-[var(--ac-ink)] transition-colors hover:bg-[var(--ac-deep)] disabled:cursor-not-allowed disabled:opacity-60">
        {pending ? labels.sending : labels.send}
      </button>
    </form>
  );
}

export function EnquiryForm(props: Omit<Parameters<typeof Form>[0], "onAgain">) {
  // A new key starts a fresh form (and a fresh "opened" time) after the visitor chooses to ask another question.
  const [round, setRound] = useState(0);
  return <Form key={round} {...props} onAgain={() => setRound((n) => n + 1)} />;
}
