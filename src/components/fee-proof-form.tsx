"use client";
import { useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { FEE_PROOF_BUCKET, FEE_PROOF_MAX_BYTES, FEE_PROOF_MIMES, feeProofName } from "@/modules/academy-platform/fee-proof";

export type FeeProofLabels = {
  amount: string; amountHelp: string; method: string; reference: string; referenceHelp: string; paidOn: string; paidOnHelp: string; screenshot: string; screenshotHelp: string;
  note: string; submit: string; submitting: string; chooseFile: string; tooLarge: string; badType: string; uploadFailed: string; summary: string;
};
type Props = {
  feeId: string; academyId: string; userId: string; locale: string; balanceRupees: number; today: string; minDate: string;
  methods: { value: string; label: string }[]; action: (fd: FormData) => Promise<void>; labels: FeeProofLabels;
};

/** Uploads the screenshot straight to the private bucket from the browser (Workers have little memory), then sends the form. */
export function FeeProofForm({ feeId, academyId, userId, locale, balanceRupees, today, minDate, methods, action, labels }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = (n: string) => `${n}-${feeId}`;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const f = file.current?.files?.[0];
    setMsg(null);
    if (!f) return setMsg(labels.chooseFile);
    if (f.size > FEE_PROOF_MAX_BYTES) return setMsg(labels.tooLarge);
    const name = feeProofName(academyId, userId, feeId, f.type);
    if (!name) return setMsg(labels.badType);
    fd.set("locale", locale); fd.set("fee_id", feeId); fd.set("path", name);
    fd.delete("proof"); // the file itself goes to Storage, not through the server action
    start(async () => {
      const { error } = await createClient().storage.from(FEE_PROOF_BUCKET).upload(name, f, { upsert: false, contentType: f.type });
      if (error) return setMsg(labels.uploadFailed);
      await action(fd);
    });
  }

  return (
    <details className="mt-3 rounded-xl border border-line bg-paper-2/50">
      <summary className="cursor-pointer select-none px-4 py-2.5 text-[0.9rem] font-semibold text-primary [&::-webkit-details-marker]:hidden">{labels.summary}</summary>
      <form onSubmit={onSubmit} className="space-y-4 border-t border-line p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={id("amount")}>{labels.amount}</label>
            <input className="field" id={id("amount")} name="amount" inputMode="decimal" required defaultValue={balanceRupees} dir="ltr" autoComplete="off" />
            <p className="mt-1 text-xs text-ink-soft">{labels.amountHelp}</p>
          </div>
          <div>
            <label className="label" htmlFor={id("method")}>{labels.method}</label>
            <select className="field" id={id("method")} name="method" required defaultValue={methods[0]?.value}>
              {methods.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={id("reference")}>{labels.reference}</label>
            <input className="field" id={id("reference")} name="reference" required minLength={4} maxLength={64} autoComplete="off" dir="ltr" />
            <p className="mt-1 text-xs text-ink-soft">{labels.referenceHelp}</p>
          </div>
          <div>
            <label className="label" htmlFor={id("paid_on")}>{labels.paidOn}</label>
            <input className="field" id={id("paid_on")} name="paid_on" type="date" defaultValue={today} max={today} min={minDate} />
            <p className="mt-1 text-xs text-ink-soft">{labels.paidOnHelp}</p>
          </div>
        </div>
        <div>
          <label className="label" htmlFor={id("proof")}>{labels.screenshot}</label>
          <input ref={file} className="field" id={id("proof")} name="proof" type="file" accept={Object.keys(FEE_PROOF_MIMES).join(",")} required />
          <p className="mt-1 text-xs text-ink-soft">{labels.screenshotHelp}</p>
        </div>
        <div>
          <label className="label" htmlFor={id("note")}>{labels.note}</label>
          <input className="field" id={id("note")} name="note" maxLength={300} />
        </div>
        <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? labels.submitting : labels.submit}</button>
        {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      </form>
    </details>
  );
}
