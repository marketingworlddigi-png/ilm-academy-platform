"use client";
import dynamic from "next/dynamic";

// ssr:false keeps PDF.js (and its server-side copy) out of the Worker bundle; it is fetched only when a reader opens a book.
export const PdfReader = dynamic(() => import("./pdf-reader").then((m) => m.PdfReader), {
  ssr: false,
  loading: () => <div role="status" aria-busy="true" className="mx-auto my-6 h-64 w-full max-w-3xl animate-pulse rounded-md border border-line bg-surface" />,
});
