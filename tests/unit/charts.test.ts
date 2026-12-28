import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ColumnChart, RateBar, SplitBar, TableView } from "@/components/dash/charts";

const points = (values: (number | null)[]) => values.map((value, i) => ({ label: `W${i + 1}`, value, tip: `Week ${i + 1}: ${value ?? "none"}` }));

describe("ColumnChart", () => {
  it("draws a column for each week with a value and labels the highest and the latest", () => {
    const html = renderToStaticMarkup(h(ColumnChart, { points: points([2, 0, 5, 3]), ariaLabel: "Enrolments" }));
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Enrolments"');
    expect(html.match(/rounded-t-\[4px\]/g)).toHaveLength(3);
    // The peak (5) and the last column (3) carry a figure; the first (2) does not.
    expect(html.match(/font-semibold leading-none text-ink/g)).toHaveLength(2);
  });

  it("says so instead of drawing an empty frame", () => {
    const html = renderToStaticMarkup(h(ColumnChart, { points: points([0, 0, null]), ariaLabel: "x", empty: "Nothing enrolled." }));
    expect(html).toContain("Nothing enrolled.");
    expect(html).not.toContain('role="img"');
  });

  it("marks a partial last week", () => {
    expect(renderToStaticMarkup(h(ColumnChart, { points: points([1, 2]), ariaLabel: "x", partialLast: true }))).toContain("(so far)");
  });

  it("uses the given top for percentages", () => {
    const html = renderToStaticMarkup(h(ColumnChart, { points: points([50, 100]), ariaLabel: "x", max: 100, format: (n) => `${n}%` }));
    expect(html).toContain("100%");
    expect(html).toContain("height:50%");
  });
});

describe("TableView", () => {
  it("lists every row with a caption for screen readers", () => {
    const html = renderToStaticMarkup(h(TableView, { caption: "Weekly", head: ["Week", "Count"], rows: [["W1", 2], ["W2", 5]] }));
    expect(html).toContain("<caption");
    expect(html.match(/<tr/g)).toHaveLength(3);
    expect(html).toContain("Show the numbers");
  });
});

describe("SplitBar", () => {
  it("names every part with its figure, including parts at zero", () => {
    const html = renderToStaticMarkup(h(SplitBar, { ariaLabel: "Applications", parts: [{ label: "Approved", value: 3, color: "bg-primary" }, { label: "Waiting", value: 0, color: "bg-gold" }] }));
    expect(html).toContain("Approved");
    expect(html).toContain("Waiting");
    expect(html).toContain("3 approved");
    expect(html.match(/flex-grow:/g)).toHaveLength(1);
  });

  it("draws nothing when there is nothing to split", () => {
    expect(renderToStaticMarkup(h(SplitBar, { ariaLabel: "x", parts: [{ label: "A", value: 0, color: "bg-primary" }] }))).toBe("");
  });
});

describe("RateBar", () => {
  it("is green from 80, gold from 60 and red below", () => {
    expect(renderToStaticMarkup(h(RateBar, { rate: 85, label: "a" }))).toContain("bg-primary");
    expect(renderToStaticMarkup(h(RateBar, { rate: 70, label: "a" }))).toContain("bg-gold-deep");
    expect(renderToStaticMarkup(h(RateBar, { rate: 40, label: "a" }))).toContain("bg-danger");
  });

  it("reports its value to assistive technology", () => {
    expect(renderToStaticMarkup(h(RateBar, { rate: 72, label: "Batch A attendance" }))).toContain('aria-valuenow="72"');
  });
});
