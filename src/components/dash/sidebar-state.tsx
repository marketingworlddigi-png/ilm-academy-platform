"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { SIDEBAR_COLLAPSED, SIDEBAR_COOKIE, SIDEBAR_OPEN } from "./sidebar-cookie";

type SidebarState = { collapsed: boolean; toggle: () => void };

const SidebarContext = createContext<SidebarState>({ collapsed: false, toggle: () => {} });

/** Whether the side menu is folded to icons, and the switch for it. Outside a dashboard it reads as "open". */
export const useSidebar = () => useContext(SidebarContext);

/**
 * The outer frame of every dashboard: the page grid with the side menu in its first column. The menu is 15rem wide, or a 4.5rem
 * icon rail once folded. The choice is kept in a cookie, so the server draws the right width on the next visit with no jump.
 * Phones never fold: their menu is the row under the header.
 */
export function DashFrame({ initialCollapsed, children }: { initialCollapsed: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = useCallback(() => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? SIDEBAR_COLLAPSED : SIDEBAR_OPEN}; path=/; max-age=31536000; samesite=lax`;
  }, [collapsed]);
  const value = useMemo(() => ({ collapsed, toggle }), [collapsed, toggle]);
  return (
    <SidebarContext.Provider value={value}>
      <div
        data-collapsed={collapsed ? "true" : "false"}
        className={`dash-root group/dash min-h-screen bg-surface text-ink lg:grid ${collapsed ? "lg:grid-cols-[4.5rem_minmax(0,1fr)]" : "lg:grid-cols-[15rem_minmax(0,1fr)]"}`}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

/** The small button in the side menu's header that folds it to icons and opens it again. Large screens only. */
export function SidebarToggle() {
  const { collapsed, toggle } = useSidebar();
  const label = collapsed ? "Show menu" : "Hide menu";
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} aria-expanded={!collapsed}
      className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-white/55 transition-colors hover:bg-white/10 hover:text-white lg:grid">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-[1.1rem] w-[1.1rem]">
        <rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9 4v16" />
      </svg>
    </button>
  );
}
