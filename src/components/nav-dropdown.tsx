"use client";
import { useState, type ReactNode } from "react";

/**
 * Wrapper for the header's hover/focus dropdowns. The panel is opened by CSS alone, so after a link is chosen it would stay open
 * (the pointer still hovers it, or the clicked link still holds focus). Choosing a link marks the group dismissed, which globals.css
 * uses to hide the panel. It reopens when the pointer leaves and returns, or when keyboard focus enters the group again.
 */
export function NavDropdown({ children }: { children: ReactNode }) {
  const [dismissed, setDismissed] = useState(false);
  return (
    <div className="nav-dd group relative" data-dismissed={dismissed ? "" : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // opening in a new tab: leave the menu open for the next pick
        if ((e.target as HTMLElement).closest("a[href]")) setDismissed(true);
      }}
      onMouseLeave={() => setDismissed(false)}
      onFocus={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDismissed(false); }}>
      {children}
    </div>
  );
}
