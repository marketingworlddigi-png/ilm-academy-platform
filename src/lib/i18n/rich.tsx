import type { ReactNode } from "react";

/** Renders a translated string in which *asterisks* mark the emphasised phrase, so word order can differ per language. */
export function rich(text: string, emClass = ""): ReactNode {
  return text.split("*").map((part, i) => (i % 2 === 1 ? <em key={i} className={emClass}>{part}</em> : part));
}

/** A directional arrow that mirrors in right-to-left languages. */
export function Arrow({ back = false }: { back?: boolean }) {
  return <span aria-hidden="true" className={`inline-block ${back ? "" : "rtl:-scale-x-100"}`}>{back ? "←" : "→"}</span>;
}
