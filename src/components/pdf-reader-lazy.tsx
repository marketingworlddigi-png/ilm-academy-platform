"use client";
import dynamic from "next/dynamic";

// ssr:false keeps PDF.js (and its server-side copy) out of the Worker bundle; it is fetched only when a reader opens a book.
export const PdfReader = dynamic(() => import("./pdf-reader").then((m) => m.PdfReader), {
  ssr: false,
  loading: () => (
    <div role="status" aria-busy="true" className="rd fixed inset-0 z-[60] flex items-center justify-center" data-theme="light">
      <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="animate-spin" style={{ color: "var(--rd-accent)" }}><path d="M12 3a9 9 0 1 0 9 9" /></svg>
    </div>
  ),
});
