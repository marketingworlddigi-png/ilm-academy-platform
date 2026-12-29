"use client";

import { useEffect, useRef, useState } from "react";

const BUTTON = "inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-line bg-sheet px-4 py-2.5 text-[0.95rem] font-semibold text-ink transition-[border-color,color] duration-200 hover:border-primary hover:text-primary";

type Labels = { whatsapp: string; email: string; copy: string; copied: string; subject: string };

/** Three ways to pass a personal referral link on: WhatsApp, e-mail, or copy it. The words come from the page so they follow the reader's language. */
export function ReferralShare({ link, message, labels }: { link: string; message: string; labels: Labels }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const text = `${message} ${link}`;
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const email = `mailto:?subject=${encodeURIComponent(labels.subject)}&body=${encodeURIComponent(text)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers and some in-app browsers refuse the clipboard; fall back to selecting a hidden field.
      const field = document.createElement("textarea");
      field.value = link;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try { document.execCommand("copy"); } finally { document.body.removeChild(field); }
    }
    setDone(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(false), 2500);
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={BUTTON}>{labels.whatsapp}</a>
      <a href={email} className={BUTTON}>{labels.email}</a>
      <button type="button" onClick={copy} className={BUTTON}>{done ? labels.copied : labels.copy}</button>
      <span role="status" aria-live="polite" className="sr-only">{done ? labels.copied : ""}</span>
    </div>
  );
}
