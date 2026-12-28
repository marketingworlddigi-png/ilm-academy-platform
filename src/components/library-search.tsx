// Plain GET form to /search, so it works with no JavaScript and can be used from both the server header and the client phone menu.
export function LibrarySearch({ action, label, submit, className = "" }: { action: string; label: string; submit: string; className?: string }) {
  return (
    <form action={action} role="search" className={`relative ${className}`}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted">
        <circle cx="7" cy="7" r="4.75" /><path d="M10.6 10.6L14 14" />
      </svg>
      {/* 16px text keeps iOS from zooming the page on focus; the native clear button is hidden so it never sits under the submit button */}
      <input name="q" type="search" autoComplete="off" enterKeyHint="search" aria-label={label} placeholder={label}
        className="w-full rounded-[10px] border border-line bg-surface py-2.5 ps-10 pe-24 text-base text-ink placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 [&::-webkit-search-cancel-button]:appearance-none" />
      <button type="submit" className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-[7px] bg-primary px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-dark">{submit}</button>
    </form>
  );
}
