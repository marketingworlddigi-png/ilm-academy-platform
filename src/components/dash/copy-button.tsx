"use client";
import { useState } from "react";
import { Icon } from "./icons";

/** Copies text to the clipboard and says so. Falls back to selecting the text when the clipboard is not available (older browsers, http). */
export function CopyButton({ text, label = "Copy", doneLabel = "Copied", className = "" }: { text: string; label?: string; doneLabel?: string; className?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text; el.setAttribute("readonly", ""); el.style.position = "fixed"; el.style.opacity = "0";
      document.body.appendChild(el); el.select();
      try { document.execCommand("copy"); } catch { /* the link is still shown on the page to copy by hand */ }
      document.body.removeChild(el);
    }
    setDone(true);
    window.setTimeout(() => setDone(false), 2000);
  }
  return (
    <button type="button" onClick={copy} className={`btn btn-ghost inline-flex items-center gap-2 ${className}`}>
      <Icon name={done ? "check" : "copy"} className="h-4 w-4" />
      <span aria-live="polite">{done ? doneLabel : label}</span>
    </button>
  );
}
