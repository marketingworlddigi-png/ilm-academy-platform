import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { BatchRow } from "@/modules/academy-platform/classroom";

// The server action pulls in server-only code; the form only needs to hand it to the <form>.
vi.mock("@/app/[locale]/academy-classroom-actions", () => ({ saveBatch: async () => {} }));

import { BatchForm } from "@/app/[locale]/academy/[slug]/classes/batch-form";

// A saved batch opens locked; a new batch is an ordinary form.

const saved: BatchRow = {
  id: "11111111-1111-4111-8111-111111111111", academy_id: "22222222-2222-4222-8222-222222222222", course_id: null, name: "Evening Batch", description: null,
  teacher_id: null, join_url: "https://meet.example.com/abc", starts_on: null, ends_on: null, capacity: 6, status: "running", created_at: "2027-01-01T00:00:00Z",
  students: 2, next_class: null, course_title: null, teacher_name: null, auto_fill: false, kind: "group",
};
const render = (batch?: BatchRow) =>
  renderToStaticMarkup(createElement(BatchForm, { locale: "en-pk", academyId: "22222222-2222-4222-8222-222222222222", courses: [], teachers: [], batch }));
const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

describe("the Edit batch form", () => {
  it("starts locked, with an Edit button and no Save button", () => {
    const html = render(saved);
    expect(html).toContain("<fieldset disabled");
    expect(html).toContain(">Edit</button>");
    expect(html).not.toContain("Save batch");
    expect(html).toContain("Press Edit to change them");
  });

  it("keeps the ids the action needs outside the locked area", () => {
    const html = render(saved);
    const beforeFieldset = html.slice(0, html.indexOf("<fieldset"));
    expect(beforeFieldset).toContain('name="batch_id"');
    expect(beforeFieldset).toContain('name="academy_id"');
    expect(beforeFieldset).toContain('name="locale"');
  });

  it("shows the saved values", () => {
    const html = render(saved);
    expect(html).toContain('value="Evening Batch"');
    expect(html).toContain('value="https://meet.example.com/abc"');
  });
});

describe("the Create batch form", () => {
  it("is an ordinary form: nothing locked, a Create button", () => {
    const html = render();
    expect(html).not.toContain("<fieldset");
    expect(html).toContain("Create batch");
    expect(html).not.toContain(">Edit</button>");
  });
});

describe("the academy's top role is shown as Super admin", () => {
  it("names the role that way on the team page and the academy list", () => {
    expect(read("src/app/[locale]/academy/[slug]/teachers/page.tsx")).toContain('label: "Super admin"');
    expect(read("src/app/[locale]/academy/page.tsx")).toContain("Super admin");
    expect(read("src/app/[locale]/account/page.tsx")).toContain('academy_owner: msg("Super admin")');
  });

  it("no longer shows a visible Owner badge for the role", () => {
    expect(read("src/app/[locale]/academy/[slug]/teachers/page.tsx")).not.toContain('label: "Owner"');
    expect(read("src/app/[locale]/academy/page.tsx")).not.toContain('"Owner"');
  });
});
