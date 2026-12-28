"use client";

/** Opens the browser's print dialog, where the visitor can print or choose "Save as PDF". Hidden when printing. */
export function PrintButton({ label, className = "btn btn-primary" }: { label: string; className?: string }) {
  return <button type="button" className={`${className} print:hidden`} onClick={() => window.print()}>{label}</button>;
}
