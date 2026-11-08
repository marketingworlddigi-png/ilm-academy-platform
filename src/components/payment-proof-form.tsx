"use client";
import { useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { isOwnPaymentCode } from "@/modules/payments/schemas";
import { PROOF_BUCKET, PROOF_MAX_BYTES, PROOF_MIMES, proofObjectName } from "@/modules/payments/proofs";

export type ProofLabels = {
  transactionId: string; transactionHelp: string; notOurCode: string; screenshot: string; screenshotHelp: string; note: string;
  submit: string; submitting: string; ownCode: string; chooseFile: string; tooLarge: string; badType: string; uploadFailed: string;
};
type Props = { paymentId: string; paymentCode: string; userId: string; locale: string; action: (fd: FormData) => Promise<void>; labels: ProofLabels };

/** Uploads the proof straight to the private bucket from the browser (Workers have little memory), then submits the form. */
export function PaymentProofForm({ paymentId, paymentCode, userId, locale, action, labels }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = file.current?.files?.[0];
    setMsg(null);
    if (isOwnPaymentCode(String(new FormData(form).get("reference") ?? ""), paymentCode)) return setMsg(labels.ownCode);
    if (!f) return setMsg(labels.chooseFile);
    if (f.size > PROOF_MAX_BYTES) return setMsg(labels.tooLarge);
    const name = proofObjectName(userId, paymentId, f.type);
    if (!name) return setMsg(labels.badType);
    const fd = new FormData(form);
    fd.set("locale", locale); fd.set("id", paymentId); fd.set("path", name);
    fd.delete("proof"); // the file itself goes to Storage, not through the server action
    start(async () => {
      const { error } = await createClient().storage.from(PROOF_BUCKET).upload(name, f, { upsert: true, contentType: f.type });
      if (error) return setMsg(labels.uploadFailed);
      await action(fd);
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <div>
        <label className="label" htmlFor="reference">{labels.transactionId}</label>
        <input className="field" id="reference" name="reference" required minLength={6} maxLength={64} autoComplete="off" />
        <p className="mt-1 text-xs text-ink-soft">
          {labels.transactionHelp} {labels.notOurCode.replace("{code}", paymentCode)}
        </p>
      </div>
      <div>
        <label className="label" htmlFor="proof">{labels.screenshot}</label>
        <input ref={file} className="field" id="proof" name="proof" type="file" accept={Object.keys(PROOF_MIMES).join(",")} required />
        <p className="mt-1 text-xs text-ink-soft">{labels.screenshotHelp}</p>
      </div>
      <div>
        <label className="label" htmlFor="note">{labels.note}</label>
        <input className="field" id="note" name="note" maxLength={500} />
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? labels.submitting : labels.submit}</button>
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
    </form>
  );
}
