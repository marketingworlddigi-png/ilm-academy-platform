import { describe, expect, it } from "vitest";
import { TERMS, TERM_PLAN, TERM_REFUND, price, termMonthly, termSaving, termTotal } from "@/content/academy/fees";

const six = TERMS[0];
const year = TERMS[1];

describe("term plans for children", () => {
  it("prices a six-month term at its discount, paid once", () => {
    expect(termTotal(55, six)).toBe(297);
    expect(termMonthly(55, six)).toBe(50);
    expect(termSaving(55, six)).toBe(33);
  });

  it("prices a yearly term at its discount, paid once", () => {
    expect(termTotal(55, year)).toBe(548);
    expect(termMonthly(55, year)).toBe(46);
    expect(termSaving(55, year)).toBe(112);
  });

  it("never costs more than paying month by month, for every plan on the fees page", () => {
    for (const format of ["one", "group"] as const) {
      for (const band of ["core", "advanced"] as const) {
        for (const days of [2, 3, 4, 5] as const) {
          const monthly = price(format, band, days, "USD");
          for (const t of TERMS) {
            expect(termTotal(monthly, t)).toBeLessThan(monthly * t.months);
            expect(termSaving(monthly, t) + termTotal(monthly, t)).toBe(monthly * t.months);
          }
        }
      }
    }
  });

  it("gives the longer term the bigger discount", () => {
    expect(year.percentOff).toBeGreaterThan(six.percentOff);
    expect(year.months).toBeGreaterThan(six.months);
  });

  it("says nothing renews and spells out the refund in the copy", () => {
    expect(TERM_PLAN.lines.join(" ")).toMatch(/nothing renews on its own/i);
    expect(TERM_REFUND).toMatch(/refunded/i);
  });
});
