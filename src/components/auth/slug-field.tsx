"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { slugAvailability } from "@/app/[locale]/actions";

const toSlug = (name: string) =>
  name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");

type Status = "idle" | "checking" | "free" | "taken";

/**
 * The academy's name and its web address. The address follows the name as the person types, until they edit it themselves, and sits
 * inside a box that shows the whole link they will be sharing. After a short pause it asks the server whether the address is free, and
 * blocks "Continue" if it is not, so nobody finds out only after confirming their email. Without JavaScript both are plain required
 * fields and the check happens when the form is sent. Both inputs are uncontrolled so the wizard can restore them after an error.
 */
export function SlugField({ nameLabel, slugLabel, hint, prefix, checkingLabel, freeLabel, takenLabel, defaultName = "", defaultSlug = "" }: {
  nameLabel: string; slugLabel: string; hint: string; prefix: string; checkingLabel: string; freeLabel: string; takenLabel: string;
  defaultName?: string; defaultSlug?: string;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const slugRef = useRef<HTMLInputElement>(null);
  const touched = useRef(!!defaultSlug);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ticket = useRef(0);
  const [status, setStatus] = useState<Status>("idle");

  const check = useCallback(() => {
    const el = slugRef.current;
    if (!el) return;
    clearTimeout(timer.current);
    const mine = ++ticket.current;
    el.setCustomValidity("");
    const value = el.value.trim();
    if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(value)) { setStatus("idle"); return; }
    setStatus("checking");
    timer.current = setTimeout(async () => {
      const result = await slugAvailability(value).catch(() => "unknown" as const);
      if (mine !== ticket.current) return; // the person kept typing: this answer is for an older address
      if (result === "taken") { el.setCustomValidity(takenLabel); setStatus("taken"); }
      else setStatus(result === "free" ? "free" : "idle");
    }, 450);
  }, [takenLabel]);

  useEffect(() => {
    const name = nameRef.current, slug = slugRef.current;
    if (!name || !slug) return;
    const onName = () => { if (!touched.current) { slug.value = toSlug(name.value); check(); } };
    const onSlug = () => {
      touched.current = slug.value !== "";
      const clean = slug.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
      if (clean !== slug.value) slug.value = clean;
      check();
    };
    name.addEventListener("input", onName);
    slug.addEventListener("input", onSlug);
    if (slug.value) check();
    return () => { name.removeEventListener("input", onName); slug.removeEventListener("input", onSlug); clearTimeout(timer.current); };
  }, [check]);

  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="academy_name">{nameLabel}</label>
        <input ref={nameRef} className="field" id="academy_name" name="academy_name" required minLength={2} maxLength={120} autoComplete="organization" defaultValue={defaultName} />
      </div>
      <div>
        <label className="label" htmlFor="slug">{slugLabel}</label>
        <div dir="ltr" className={`flex min-w-0 flex-col items-stretch overflow-hidden rounded-[var(--radius-sm)] border bg-paper focus-within:shadow-[0_0_0_3px_rgba(12,106,122,.16)] sm:flex-row ${status === "taken" ? "border-danger" : "border-line focus-within:border-primary"}`}>
          <span className="flex shrink-0 items-center border-b border-line bg-paper-2 px-3 py-1.5 text-[0.8rem] text-ink-soft sm:border-b-0 sm:border-e sm:py-0 sm:text-[0.82rem]">{prefix}</span>
          <input ref={slugRef} className="field min-w-0 flex-1 !rounded-none !border-0 !bg-transparent focus:!shadow-none" id="slug" name="slug" required minLength={3} maxLength={40}
            pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" placeholder="noor-academy" autoCapitalize="none" autoCorrect="off" spellCheck={false} defaultValue={defaultSlug}
            aria-describedby="slug-hint slug-status" />
        </div>
        <p id="slug-status" aria-live="polite" className={`mt-1.5 min-h-[1.1rem] text-[0.82rem] font-medium ${status === "taken" ? "text-danger" : status === "free" ? "text-[#14623a]" : "text-ink-soft"}`}>
          {status === "checking" ? checkingLabel : status === "free" ? freeLabel : status === "taken" ? takenLabel : ""}
        </p>
        <p id="slug-hint" className="text-xs text-ink-soft">{hint}</p>
      </div>
    </div>
  );
}
