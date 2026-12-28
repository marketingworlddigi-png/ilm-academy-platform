"use client";
import { useSyncExternalStore, type ReactNode } from "react";

/** Id of the main header row (logo and navigation). The bar below measures it to know when it has scrolled out of sight. */
export const MAIN_BAR_ID = "site-main-bar";

function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange);
  return () => { window.removeEventListener("scroll", onChange); window.removeEventListener("resize", onChange); };
}
// True once the main header row has scrolled (all but a sliver) out of view. A boolean, so React re-renders only when it flips.
const scrolledPast = () => window.scrollY >= (document.getElementById(MAIN_BAR_ID)?.offsetHeight ?? 64) - 8;

/**
 * The slim bar above the page, and the one part of the header that stays. The main header row sits below it in normal flow and
 * scrolls away with the page, passing under this bar. Once it has gone, the bar changes from the greeting and language links
 * into a compact header (logo, navigation, language, sign-in and sign-up), so the way in is always on screen.
 *
 * Phones have no greeting bar: there the compact bar is out of flow and slides down from the top once the main row has scrolled away.
 * The bar never changes height, so nothing below it moves when it switches.
 */
export function TopBar({ idle, scrolled }: { idle: ReactNode; scrolled: ReactNode }) {
  const past = useSyncExternalStore(subscribe, scrolledPast, () => false);
  return (
    <div data-state={past ? "compact" : "top"}
      className={`fixed inset-x-0 top-0 z-50 bg-primary-dark text-white transition-[box-shadow,transform,visibility] duration-300 md:sticky md:shrink-0 md:translate-y-0 ${past ? "translate-y-0 shadow-[0_1px_0_rgba(245,166,35,.3),0_12px_24px_-16px_rgba(0,0,0,.7)]" : "-translate-y-full max-md:invisible"}`}>
      <div className="mx-auto grid h-12 max-w-6xl px-5 text-xs md:h-10 [&>*]:col-start-1 [&>*]:row-start-1">
        {/* The two layers share one cell and cross-fade. Whichever is hidden is also removed from tab order and screen readers. */}
        <div className={`hidden items-center transition-[opacity,visibility] duration-200 md:flex ${past ? "invisible opacity-0" : ""}`}>{idle}</div>
        <div className={`flex items-center transition-[opacity,visibility] duration-200 ${past ? "" : "invisible opacity-0"}`}>{scrolled}</div>
      </div>
    </div>
  );
}
