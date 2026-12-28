"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { checkCode, sendCode, submitApplication } from "@/app/[locale]/apply-actions";
import { toE164 } from "@/modules/admission/countries";

type Opt = { value: string; label: string };
export type WizardCopy = Record<string, string>;
type Props = {
  locale: string; academyId: string; copy: WizardCopy;
  countries: Opt[]; dialLabels: Opt[]; courses: Opt[]; languages: Opt[]; days: Opt[]; times: Opt[]; fees: Opt[]; genders: Opt[];
  initial: { courseId: string; firstName: string; lastName: string; gender: string; country: string; phoneCountry: string; phoneNational: string };
  verifiedPhones: string[]; verifyRequired: boolean; today: string;
};

const STEP_FIELDS: Record<string, number> = {
  phone_country: 0, phone_national: 0, code: 0,
  first_name: 1, last_name: 1, father_name: 1, gender: 1, date_of_birth: 1, country: 1, city: 1,
  course_id: 2, language: 2, class_days: 2, preferred_time: 2, profession: 2, fee_choice: 2, message: 2,
};

const ring = "focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.18)]";

export function ApplyWizard(p: Props) {
  const c = p.copy;
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const [phoneCountry, setPhoneCountry] = useState(p.initial.phoneCountry);
  const [national, setNational] = useState(p.initial.phoneNational);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [skipped, setSkipped] = useState(!p.verifyRequired);
  const [verifiedNow, setVerifiedNow] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [summary, setSummary] = useState<Array<[string, string]>>([]);

  const e164 = toE164(phoneCountry, national);
  const verified = e164 !== null && (p.verifiedPhones.includes(e164) || verifiedNow === e164);
  const canContinueFromPhone = e164 !== null && (verified || skipped);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const phoneForm = () => {
    const fd = new FormData();
    fd.set("locale", p.locale); fd.set("phone_country", phoneCountry); fd.set("phone_national", national);
    return fd;
  };

  const doSend = () => {
    setMessage(null);
    start(async () => {
      const r = await sendCode(phoneForm());
      if (!r.ok) return setMessage({ kind: "error", text: r.message });
      if (r.skipped) { setSkipped(true); return setMessage({ kind: "ok", text: c.notConfigured }); }
      if (r.verified) { setVerifiedNow(e164); return setMessage({ kind: "ok", text: c.verified }); }
      setCodeSent(true); setCode(""); setCooldown(45);
      setMessage({ kind: "ok", text: r.message ?? "" });
    });
  };

  const doCheck = () => {
    setMessage(null);
    start(async () => {
      const fd = phoneForm(); fd.set("code", code);
      const r = await checkCode(fd);
      if (!r.ok) return setMessage({ kind: "error", text: r.message });
      if (r.skipped) { setSkipped(true); return; }
      setVerifiedNow(e164); setMessage({ kind: "ok", text: c.verified });
    });
  };

  const section = (i: number) => form.current?.querySelector<HTMLElement>(`[data-step="${i}"]`) ?? null;

  /** Browser validation for the fields on one step, plus the class-day rule the browser cannot express. */
  const stepIsValid = (i: number) => {
    const root = section(i);
    if (!root) return true;
    for (const el of root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")) {
      if (!el.checkValidity()) { el.reportValidity(); return false; }
    }
    if (i === 2 && root.querySelectorAll('input[name="class_days"]:checked').length === 0) {
      setMessage({ kind: "error", text: c.dayRequired }); return false;
    }
    return true;
  };

  const readSummary = (): Array<[string, string]> => {
    const fd = new FormData(form.current!);
    const pick = (name: string, list?: Opt[]) => { const v = String(fd.get(name) ?? ""); return list ? list.find((o) => o.value === v)?.label ?? v : v; };
    const days = fd.getAll("class_days").map((d) => p.days.find((o) => o.value === d)?.label ?? String(d)).join(", ");
    const rows: Array<[string, string]> = [
      [c.whatsapp, e164 ?? ""],
      [c.student, `${fd.get("first_name") ?? ""} ${fd.get("last_name") ?? ""}`.trim()],
      [c.fatherName, String(fd.get("father_name") ?? "")],
      [c.gender, pick("gender", p.genders)],
      [c.dob, String(fd.get("date_of_birth") ?? "")],
      [c.cityCountry, [fd.get("city"), pick("country", p.countries)].filter(Boolean).join(", ")],
      [c.course, pick("course_id", p.courses) || c.noCourse],
      [c.language, pick("language", p.languages)],
      [c.days, days],
      [c.time, pick("preferred_time", p.times)],
      [c.profession, String(fd.get("profession") ?? "")],
      [c.fee, pick("fee_choice", p.fees)],
      [c.message, String(fd.get("message") ?? "")],
    ];
    return rows.filter((r) => r[1]);
  };

  const go = (to: number) => {
    setMessage(null);
    if (to > step && step === 0 && !canContinueFromPhone) return setMessage({ kind: "error", text: c.verifyFirst });
    if (to > step && step > 0 && !stepIsValid(step)) return;
    if (to === 3) setSummary(readSummary());
    setStep(to);
    requestAnimationFrame(() => document.getElementById("apply-top")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await submitApplication(fd);
      if (r.ok && r.next) return router.push(`/${p.locale}${r.next}`);
      if (!r.ok) {
        setMessage({ kind: "error", text: r.message });
        if (r.field && r.field in STEP_FIELDS) setStep(STEP_FIELDS[r.field]);
      }
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="min-w-0" id="apply-top">
      <input type="hidden" name="locale" value={p.locale} />
      <input type="hidden" name="academy_id" value={p.academyId} />

      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label={c.progress}>
        {c.steps.split("|").map((name, i) => (
          <li key={name} aria-current={i === step ? "step" : undefined} className="min-w-0">
            <span className={`block h-1.5 rounded-full ${i <= step ? "bg-[var(--ac,#0c6a7a)]" : "bg-line"}`} />
            <span className={`mt-2 block break-words text-xs font-semibold leading-snug ${i === step ? "text-ink" : "text-muted"}`}>
              <span className="me-1 tabular-nums">{i + 1}.</span>{name}
            </span>
          </li>
        ))}
      </ol>

      <div aria-live="polite" className="min-h-0">
        {message && (
          <p role={message.kind === "error" ? "alert" : "status"}
            className={`mb-5 rounded-lg border p-3 text-sm ${message.kind === "error" ? "border-danger/40 text-danger" : "border-primary/30 bg-primary/5 text-primary-dark"}`}>{message.text}</p>
        )}
      </div>

      {/* 1. WhatsApp */}
      <section data-step="0" hidden={step !== 0} className="space-y-5">
        <header><h2 className="font-display text-2xl font-semibold">{c.step1Title}</h2><p className="mt-1 text-sm leading-relaxed text-muted">{c.step1Lead}</p></header>
        <div className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-3 max-[420px]:grid-cols-1">
          <div><label className="label" htmlFor="phone_country">{c.countryCode}</label>
            <select className="field" id="phone_country" name="phone_country" value={phoneCountry} disabled={codeSent && !verified}
              onChange={(e) => { setPhoneCountry(e.target.value); setCodeSent(false); }}>
              {p.dialLabels.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select></div>
          <div><label className="label" htmlFor="phone_national">{c.whatsapp}</label>
            <input className="field" id="phone_national" name="phone_national" type="tel" inputMode="tel" autoComplete="tel-national" dir="ltr" required maxLength={24}
              placeholder="300 1234567" value={national} readOnly={codeSent && !verified} onChange={(e) => { setNational(e.target.value); setCodeSent(false); }} /></div>
        </div>
        <p className="-mt-2 text-xs leading-relaxed text-muted">{c.whatsappHint}</p>

        {verified ? (
          <p className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-primary/30 bg-primary/5 px-4 py-3 text-sm font-semibold text-primary-dark">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>
            <span dir="ltr">{e164}</span><span className="font-normal">{c.verified}</span>
          </p>
        ) : skipped ? (
          <p className="rounded-[var(--radius-sm)] border border-line bg-paper-2/50 px-4 py-3 text-sm leading-relaxed text-ink-soft">{c.notConfigured}</p>
        ) : codeSent ? (
          <div className="space-y-3">
            <div><label className="label" htmlFor="code">{c.codeLabel}</label>
              <input className={`field text-center text-xl tracking-[0.4em] ${ring}`} id="code" name="code" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} pattern="[0-9]{6}"
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" /></div>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" disabled={pending || code.length !== 6} onClick={doCheck}>{pending ? c.working : c.verify}</button>
              <button type="button" className="btn btn-ghost" disabled={pending || cooldown > 0} onClick={doSend}>{c.resend}</button>
              <button type="button" className="btn btn-ghost" onClick={() => { setCodeSent(false); setCode(""); setMessage(null); }}>{c.changeNumber}</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" disabled={pending || e164 === null} onClick={doSend}>{pending ? c.working : c.sendCode}</button>
        )}

        <div className="flex justify-end border-t border-line pt-5">
          <button type="button" className="btn btn-primary" disabled={!canContinueFromPhone} onClick={() => go(1)}>{c.next}</button>
        </div>
      </section>

      {/* 2. The student */}
      <section data-step="1" hidden={step !== 1} className="space-y-5">
        <header><h2 className="font-display text-2xl font-semibold">{c.step2Title}</h2><p className="mt-1 text-sm leading-relaxed text-muted">{c.step2Lead}</p></header>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="first_name">{c.firstName}</label>
            <input className="field" id="first_name" name="first_name" autoComplete="given-name" required maxLength={60} defaultValue={p.initial.firstName} /></div>
          <div><label className="label" htmlFor="last_name">{c.lastName}</label>
            <input className="field" id="last_name" name="last_name" autoComplete="family-name" required maxLength={60} defaultValue={p.initial.lastName} /></div>
        </div>
        <div><label className="label" htmlFor="father_name">{c.fatherName}</label>
          <input className="field" id="father_name" name="father_name" maxLength={120} /></div>
        <fieldset>
          <legend className="label">{c.gender}</legend>
          <div className="grid grid-cols-2 gap-3">
            {p.genders.map((g, i) => (
              <label key={g.value} className="cursor-pointer">
                <input className="peer sr-only" type="radio" name="gender" value={g.value} required={i === 0} defaultChecked={p.initial.gender === g.value} />
                <span className="flex items-center justify-center rounded-[var(--radius-sm)] border border-line bg-paper px-3 py-[.65rem] text-base font-medium transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:font-semibold peer-checked:text-white peer-focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.16)]">{g.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="date_of_birth">{c.dob}</label>
            <input className="field" id="date_of_birth" name="date_of_birth" type="date" required min="1900-01-01" max={p.today} autoComplete="bday" /></div>
          <div><label className="label" htmlFor="country">{c.country}</label>
            <select className="field" id="country" name="country" required defaultValue={p.initial.country}>
              {p.countries.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select></div>
        </div>
        <div><label className="label" htmlFor="city">{c.city}</label>
          <input className="field" id="city" name="city" required minLength={2} maxLength={80} autoComplete="address-level2" /></div>
        <div className="flex justify-between gap-3 border-t border-line pt-5">
          <button type="button" className="btn btn-ghost" onClick={() => go(0)}>{c.back}</button>
          <button type="button" className="btn btn-primary" onClick={() => go(2)}>{c.next}</button>
        </div>
      </section>

      {/* 3. Course and timing */}
      <section data-step="2" hidden={step !== 2} className="space-y-5">
        <header><h2 className="font-display text-2xl font-semibold">{c.step3Title}</h2><p className="mt-1 text-sm leading-relaxed text-muted">{c.step3Lead}</p></header>
        <div><label className="label" htmlFor="course_id">{c.course}</label>
          <select className="field" id="course_id" name="course_id" defaultValue={p.initial.courseId}>
            <option value="">{c.noCourse}</option>
            {p.courses.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></div>
        <div><label className="label" htmlFor="language">{c.language}</label>
          <select className="field" id="language" name="language" required defaultValue="urdu">
            {p.languages.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select></div>
        <fieldset>
          <legend className="label">{c.days}</legend>
          <div className="flex flex-wrap gap-2">
            {p.days.map((d) => (
              <label key={d.value} className="cursor-pointer">
                <input className="peer sr-only" type="checkbox" name="class_days" value={d.value} />
                <span className="inline-flex rounded-full border border-line bg-paper px-4 py-2 text-sm font-medium transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.16)]">{d.label}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{c.daysHint}</p>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="preferred_time">{c.time}</label>
            <select className="field" id="preferred_time" name="preferred_time" required defaultValue="">
              <option value="" disabled>{c.chooseTime}</option>
              {p.times.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select></div>
          <div><label className="label" htmlFor="profession">{c.profession}</label>
            <input className="field" id="profession" name="profession" maxLength={80} /></div>
        </div>
        <fieldset>
          <legend className="label">{c.fee}</legend>
          <div className="space-y-2">
            {p.fees.map((f, i) => (
              <label key={f.value} className="block cursor-pointer">
                <input className="peer sr-only" type="radio" name="fee_choice" value={f.value} required={i === 0} defaultChecked={i === 0} />
                <span className="block rounded-[var(--radius-sm)] border border-line bg-paper px-4 py-3 text-sm font-medium transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary/5 peer-checked:text-primary-dark peer-focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.16)]">{f.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div><label className="label" htmlFor="message">{c.message}</label>
          <textarea className="field min-h-24" id="message" name="message" maxLength={1000} rows={3} /></div>
        <div className="flex justify-between gap-3 border-t border-line pt-5">
          <button type="button" className="btn btn-ghost" onClick={() => go(1)}>{c.back}</button>
          <button type="button" className="btn btn-primary" onClick={() => go(3)}>{c.review}</button>
        </div>
      </section>

      {/* 4. Review */}
      <section data-step="3" hidden={step !== 3} className="space-y-5">
        <header><h2 className="font-display text-2xl font-semibold">{c.step4Title}</h2><p className="mt-1 text-sm leading-relaxed text-muted">{c.step4Lead}</p></header>
        <dl className="divide-y divide-line overflow-hidden rounded-[var(--radius-md)] border border-line bg-sheet">
          {summary.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
              <dt className="font-semibold text-muted">{k}</dt><dd className="min-w-0 break-words text-ink"><bdi>{v}</bdi></dd>
            </div>
          ))}
        </dl>
        <p className="rounded-[var(--radius-sm)] border-s-2 border-gold bg-paper-2/40 px-4 py-3 text-sm leading-relaxed text-ink-soft">{c.noCharge}</p>
        <div className="flex justify-between gap-3 border-t border-line pt-5">
          <button type="button" className="btn btn-ghost" onClick={() => go(2)}>{c.back}</button>
          <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? c.working : c.send}</button>
        </div>
      </section>
    </form>
  );
}
