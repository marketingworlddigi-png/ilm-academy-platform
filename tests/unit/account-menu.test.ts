import { readFileSync } from "node:fs";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountMenu } from "@/components/dash/account-menu";

const links = [
  { href: "/admin", label: "Switch dashboard", icon: "layers" as const, gold: true },
  { href: "/admin/security", label: "Sign-in security", icon: "lock" as const },
];
const render = (who?: string | null) =>
  renderToStaticMarkup(createElement(AccountMenu, { who, links } as ComponentProps<typeof AccountMenu>, createElement("button", null, "Sign out")));

describe("dashboard account menu", () => {
  it("starts closed: one row, the links and Sign out stay hidden", () => {
    const html = render("aisha@example.com");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("aisha@example.com");
    expect(html).not.toContain("Switch dashboard");
    expect(html).not.toContain("Sign-in security");
    expect(html).not.toContain("Sign out");
  });

  it("shows the first letter of the address on the badge", () => {
    expect(render("aisha@example.com")).toContain(">A<");
  });

  it("takes the badge letter from the address when a student line starts with a roll number", () => {
    const html = render("Roll no. 12 · bilal@example.com");
    expect(html).toContain(">B<");
    expect(html).not.toContain(">R<");
  });

  it("falls back to an icon when nobody is named", () => {
    const html = render(null);
    expect(html).toContain("Account");
    expect(html).toContain("<svg");
  });
});

describe("dashboard shell footer", () => {
  const shell = readFileSync("src/components/dash/shell.tsx", "utf8").replace(/\r\n/g, "\n");
  it("uses the account menu instead of listing the links under the side menu", () => {
    expect(shell).toContain("<AccountMenu");
    expect(shell).not.toContain("Sign-in security\n            </Link>");
  });
  it("still offers every link it did before, inside the menu", () => {
    expect(shell).toContain('label: switchLabel ?? "Switch dashboard"');
    expect(shell).toContain('label: viewLabel ?? "View public page"');
    expect(shell).toContain('label: "Sign-in security"');
    expect(shell).toContain("{signOutForm}");
  });
});
