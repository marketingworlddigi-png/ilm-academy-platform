"use client";
import { useEffect, useState, useTransition } from "react";
import { checkQuickCode, sendQuickCode } from "@/app/[locale]/quick-verify-actions";

type Props = {
  locale: string;
  /** Where to go once the number has passed its code: the route that places the person in their course. */
  finishHref: string;
  copy: { sendCode: string; codeLabel: string; verify: string; resend: string; haveCode: string; working: string; verified: string };
};

const ring = "focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.18)]";

/** Ask for the code, type it, go on. The number itself is not in this form: the server reads it from the person's own account. */
export function QuickVerify({ locale, finishHref, copy: c }: Props) {
  const [pending, start] = useTransition();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const body = () => { const fd = new FormData(); fd.set("locale", locale); return fd; };
  // A plain navigation, so the address bar ends on the page the person lands on.
  const goOn = () => window.location.assign(finishHref);

  const doSend = () => {
    setMessage(null);
    start(async () => {
      const r = await sendQuickCode(body());
      if (!r.ok) return setMessage({ kind: "error", text: r.message });
      if (r.skipped || r.verified) { setDone(true); return goOn(); }
      setCodeSent(true); setCode(""); setCooldown(45);
      setMessage({ kind: "ok", text: r.message ?? "" });
    });
  };

  const doCheck = () => {
    setMessage(null);
    start(async () => {
      const fd = body(); fd.set("code", code);
      const r = await checkQuickCode(fd);
      if (!r.ok) return setMessage({ kind: "error", text: r.message });
      setDone(true); setMessage({ kind: "ok", text: c.verified });
      goOn();
    });
  };

  return (
    <div className="space-y-4">
      {codeSent && (
        <div className="space-y-3">
          <div><label className="label" htmlFor="code">{c.codeLabel}</label>
            <input className={`field text-center text-xl tracking-[0.4em] ${ring}`} id="code" name="code" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} pattern="[0-9]{6}"
              autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" /></div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary" disabled={pending || done || code.length !== 6} onClick={doCheck}>{pending || done ? c.working : c.verify}</button>
            <button type="button" className="btn btn-ghost" disabled={pending || done || cooldown > 0} onClick={doSend}>{c.resend}</button>
          </div>
        </div>
      )}
      {!codeSent && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button type="button" className="btn btn-primary" disabled={pending || done} onClick={doSend}>{pending || done ? c.working : c.sendCode}</button>
          {/* For someone who asked for a code and then reloaded the page: the code is still good for ten minutes. */}
          <button type="button" className="text-sm font-semibold text-brand underline" onClick={() => { setCodeSent(true); setMessage(null); }}>{c.haveCode}</button>
        </div>
      )}
      <p role={message?.kind === "error" ? "alert" : "status"} aria-live="polite" className={message ? `rounded-lg border p-3 text-sm ${message.kind === "error" ? "border-danger/40 text-danger" : "border-primary/30 bg-primary/5 text-primary-dark"}` : "sr-only"}>{message?.text}</p>
    </div>
  );
}
