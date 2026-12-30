import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeTermPlans } from "@/components/academy-site/home-term-plans";
import { TRIAL_HREF } from "@/content/academy/brand";
import { TERMS, money, price, termMonthly, termSaving, termTotal } from "@/content/academy/fees";

const out = renderToStaticMarkup(createElement(HomeTermPlans));
const eg = price("one", "core", 3, "USD");
const [six, year] = TERMS;

describe("the six-month and yearly plans section on the home page", () => {
  it("shows the same sums as the fees page, worked from the same functions", () => {
    for (const n of [
      money(eg, "USD"),
      money(termMonthly(eg, six), "USD"), money(termTotal(eg, six), "USD"), money(termSaving(eg, six), "USD"),
      money(termMonthly(eg, year), "USD"), money(termTotal(eg, year), "USD"), money(termSaving(eg, year), "USD"),
    ]) {
      expect(out).toContain(n);
    }
    expect(out).toContain(`${six.percentOff}% off`);
    expect(out).toContain(`${year.percentOff}% off`);
  });

  it("draws one lane per plan on a twelve-month ruler, with twelve separate payments on the monthly lane", () => {
    expect(out).toContain(">Monthly<");
    expect(out).toContain(`>${six.months} months<`);
    expect(out).toContain(`>${year.months} months<`);
    expect((out.match(/class="m-row /g) ?? []).length).toBe(12);
    for (let m = 1; m <= 12; m++) expect(out).toContain(`<li>${m}</li>`);
  });

  it("makes the striped end of the yearly bar as long as the saving really is", () => {
    const kept = Math.round(termSaving(eg, year) / eg);
    expect(kept).toBeGreaterThan(0);
    expect(out).toContain(`about ${kept} months of lessons`);
    expect(out).toContain(`width:${(kept / 12) * 100}%`);
  });

  it("keeps the pictures out of the reading order, because the prices beside them say everything", () => {
    // The ruler and the three bars are decoration.
    expect((out.match(/aria-hidden="true"/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it("says nothing renews, that Eid and travel can be put on hold, and how a stopped term is refunded", () => {
    expect(out).toMatch(/Nothing renews on its own/);
    expect(out).toContain(`Up to ${six.pauseWeeks} weeks on hold on a six-month plan and ${year.pauseWeeks} on a yearly plan`);
    expect(out).toMatch(/Refunded at the term price/);
    expect(out).toMatch(/come back at the price you paid, not the monthly one/);
    expect(out).toMatch(/Best value/);
  });

  it("leads to the free trial first and to the full terms on the fees page", () => {
    expect(out).toContain(`href="${TRIAL_HREF}"`);
    expect(out).toContain('href="/fees#term-plans"');
  });

  it("sits on the home page between the fees and the teachers", () => {
    const home = readFileSync("src/components/academy-site/pages/home.tsx", "utf8");
    const fees = home.indexOf("<Fees />");
    const plans = home.indexOf("<HomeTermPlans />");
    const teachers = home.indexOf("<Teachers />");
    expect(fees).toBeGreaterThan(-1);
    expect(plans).toBeGreaterThan(fees);
    expect(teachers).toBeGreaterThan(plans);
  });
});
