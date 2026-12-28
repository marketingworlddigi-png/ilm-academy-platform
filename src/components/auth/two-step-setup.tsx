"use client";
import { useActionState } from "react";
import type { TwoStepState } from "@/lib/auth/staff";

type Act = (prev: TwoStepState, fd: FormData) => Promise<TwoStepState>;

/** Switching two-step sign-in on: make the secret, scan it, then prove it works by typing the first code. */
export function TwoStepSetup({ locale, start, finish }: { locale: string; start: Act; finish: Act }) {
  const [started, startAction, starting] = useActionState(start, { stage: "idle" } as TwoStepState);
  const [confirmed, finishAction, finishing] = useActionState(finish, { stage: "idle" } as TwoStepState);

  if (started.stage !== "scan") {
    return (
      <form action={startAction} className="mt-5">
        <input type="hidden" name="locale" value={locale} />
        {started.error && <p role="alert" className="mb-3 rounded-lg border border-danger/40 p-3 text-sm text-danger">{started.error}</p>}
        <button type="submit" className="btn btn-primary" disabled={starting}>{starting ? "Preparing..." : "Set up two-step sign-in"}</button>
      </form>
    );
  }
  return (
    <div className="mt-5">
      <ol className="space-y-2 text-[0.95rem] leading-relaxed text-ink-soft">
        <li><span className="font-semibold text-ink">1.</span> Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, Authy or similar).</li>
        <li><span className="font-semibold text-ink">2.</span> In the app, add an account and scan this picture. If you cannot scan, type the setup key instead.</li>
        <li><span className="font-semibold text-ink">3.</span> Type the six-digit code the app shows, then press Turn on.</li>
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture made for this person a moment ago, not a stored image */}
        <img src={started.qr} alt="Picture to scan with your authenticator app" width={176} height={176} className="h-44 w-44 rounded-xl border border-line bg-white p-2" />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Setup key</p>
          <p className="mt-1 break-all font-mono text-sm text-ink">{started.secret}</p>
        </div>
      </div>
      <form action={finishAction} className="mt-5 max-w-xs space-y-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="factorId" value={started.factorId} />
        {confirmed.error && <p role="alert" className="rounded-lg border border-danger/40 p-3 text-sm text-danger">{confirmed.error}</p>}
        <div>
          <label className="label" htmlFor="setup-code">Six-digit code</label>
          <input className="field text-center font-mono text-2xl tracking-[0.35em]" id="setup-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required />
        </div>
        <button type="submit" className="btn btn-primary w-full" disabled={finishing}>{finishing ? "Checking..." : "Turn on"}</button>
      </form>
    </div>
  );
}
