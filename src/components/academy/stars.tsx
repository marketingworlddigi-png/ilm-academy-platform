// A row of five stars for a rating from 1 to 5. The caller supplies the spoken label ("4 out of 5 stars"); the stars themselves are decoration,
// and the number is always written next to them wherever they appear, so colour never carries the meaning alone.

const STAR = "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z";

export function Stars({ value, label, className = "size-4" }: { value: number; label: string; className?: string }) {
  const full = Math.round(Math.min(5, Math.max(0, value)));
  return (
    <span role="img" aria-label={label} className="inline-flex items-center gap-0.5 text-[var(--ac-text,#8a5a00)]" dir="ltr">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 ${className}`} strokeWidth="1.6" strokeLinejoin="round"
          fill={n <= full ? "currentColor" : "none"} stroke="currentColor" opacity={n <= full ? 1 : 0.4}>
          <path d={STAR} />
        </svg>
      ))}
    </span>
  );
}
