import { readFileSync } from "node:fs";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountMenu, type AccountLink } from "@/components/dash/account-menu";
import { DashNav, type NavItem } from "@/components/dash/dash-nav";
import { DashFrame, SidebarToggle } from "@/components/dash/sidebar-state";

const items: NavItem[] = [
  { href: "/a", label: "Overview", icon: "home", group: "Today" },
  { href: "/b", label: "Requests", icon: "inbox", badge: 3, group: "Today" },
  { href: "/c", label: "Students", icon: "users", group: "People" },
];
const framed = (collapsed: boolean, child: ReactElement) =>
  renderToStaticMarkup(createElement(DashFrame, { initialCollapsed: collapsed } as ComponentProps<typeof DashFrame>, child));
const nav = () => createElement(DashNav, { items, label: "Menu" });

describe("dashboard side menu: folding to icons", () => {
  it("draws the wide menu by default", () => {
    const html = framed(false, nav());
    expect(html).toContain('data-collapsed="false"');
    expect(html).toContain("lg:grid-cols-[15rem_");
  });

  it("draws a narrow icon rail when folded", () => {
    const html = framed(true, nav());
    expect(html).toContain('data-collapsed="true"');
    expect(html).toContain("lg:grid-cols-[4.5rem_");
    expect(html).not.toContain("lg:grid-cols-[15rem_");
  });

  it("keeps every label for screen readers and shows a tooltip when folded", () => {
    const html = framed(true, nav());
    for (const label of ["Overview", "Requests", "Students"]) {
      expect(html).toContain(`title="${label}"`);
      expect(html).toContain(`lg:sr-only">${label}<`);
    }
  });

  it("shows plain labels and no tooltips when open", () => {
    const html = framed(false, nav());
    expect(html).not.toContain('title="Overview"');
    expect(html).not.toContain("lg:sr-only");
  });

  it("swaps the section captions for thin dividers when folded, and none above the first group", () => {
    const open = framed(false, nav());
    expect(open).toContain(">Today<");
    expect(open).toContain(">People<");
    const folded = framed(true, nav());
    expect(folded).not.toContain(">Today<");
    expect(folded).not.toContain(">People<");
    expect(folded.match(/h-px bg-white\/15/g)?.length).toBe(1);
  });

  it("moves the count badge onto the icon when folded", () => {
    expect(framed(true, nav())).toContain("lg:absolute");
    expect(framed(false, nav())).not.toContain("lg:absolute");
  });

  it("labels the toggle for what it will do", () => {
    const toggle = () => createElement(SidebarToggle);
    expect(framed(false, toggle())).toContain('aria-label="Hide menu"');
    expect(framed(true, toggle())).toContain('aria-label="Show menu"');
  });

  it("shrinks the account row to its badge when folded", () => {
    const menu = () => createElement(AccountMenu, { who: "aisha@example.com", links: [] as AccountLink[] } as ComponentProps<typeof AccountMenu>, createElement("button", null, "Sign out"));
    const open = framed(false, menu());
    expect(open).not.toContain('title="Account"');
    const folded = framed(true, menu());
    expect(folded).toContain('title="Account"');
    expect(folded).toContain("min-w-0 flex-1 hidden");
  });
});

describe("dashboard shell wiring", () => {
  const shell = readFileSync("src/components/dash/shell.tsx", "utf8").replace(/\r\n/g, "\n");
  it("reads the saved choice on the server so the right width is drawn first", () => {
    expect(shell).toContain("export async function DashShell(");
    expect(shell).toContain("(await cookies()).get(SIDEBAR_COOKIE)");
    expect(shell).toContain("<DashFrame initialCollapsed={collapsed}>");
    expect(shell).toContain("<SidebarToggle />");
  });
  it("lets the account panel spill past the folded rail", () => {
    const aside = shell.split("\n").find((l) => l.includes("<aside")) ?? "";
    expect(aside).not.toContain("overflow-hidden");
  });
  it("keeps the cookie name in a file the server may import", () => {
    expect(readFileSync("src/components/dash/sidebar-cookie.ts", "utf8")).not.toContain("use client");
  });
});
