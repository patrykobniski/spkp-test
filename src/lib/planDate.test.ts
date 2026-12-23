import { describe, expect, it } from "vitest";
import {
  DEFAULT_BREAKS,
  planEndDate,
  resolveToday,
  weekStartDate,
} from "./planDate";
import type { Plan } from "../types";

const plan: Plan = {
  startDate: "2026-10-19",
  weeks: Array.from({ length: 12 }, (_, i) => ({
    week: i + 1,
    flags: [],
    days: [0, 1, 2, 3, 4].map((dayIndex) => ({
      dayIndex,
      dayName: "Dzień",
      title: `W${i + 1}D${dayIndex}`,
      notes: [],
      exercises: [],
    })),
  })),
};

describe("resolveToday without breaks", () => {
  it("before start", () => {
    const r = resolveToday(plan, new Date(2026, 9, 18, 12), []);
    expect(r.kind).toBe("before");
  });

  it("first Monday is week 1 day 0", () => {
    const r = resolveToday(plan, new Date(2026, 9, 19, 12), []);
    expect(r).toMatchObject({ kind: "training", week: 1, dayIndex: 0 });
  });

  it("Friday week 1", () => {
    const r = resolveToday(plan, new Date(2026, 9, 23, 12), []);
    expect(r).toMatchObject({ kind: "training", week: 1, dayIndex: 4 });
  });

  it("weekend points to next Monday", () => {
    const r = resolveToday(plan, new Date(2026, 9, 24, 12), []); // Sat
    expect(r.kind).toBe("weekend");
    if (r.kind === "weekend") {
      expect(r.nextMonday).toBe("2026-10-26");
      expect(r.nextWeek).toBe(2);
    }
  });

  it("week 5 Monday (day 9 / MAX M pompki)", () => {
    const r = resolveToday(plan, new Date(2026, 10, 16, 12), []);
    expect(r).toMatchObject({ kind: "training", week: 5, dayIndex: 0 });
  });

  it("after plan end", () => {
    const end = planEndDate(plan, []);
    expect(end).toBe("2027-01-10");
    const r = resolveToday(plan, new Date(2027, 0, 11, 12), []);
    expect(r.kind).toBe("after");
  });
});

describe("week dates with holiday break", () => {
  it("week 9 starts 14.12, week 10 starts 28.12, week 12 starts 11.01", () => {
    expect(weekStartDate(plan, 9, DEFAULT_BREAKS)).toBe("2026-12-14");
    expect(weekStartDate(plan, 10, DEFAULT_BREAKS)).toBe("2026-12-28");
    expect(weekStartDate(plan, 12, DEFAULT_BREAKS)).toBe("2027-01-11");
  });

  it("plan ends Sunday 17.01.2027 after the 7-day break", () => {
    expect(planEndDate(plan, DEFAULT_BREAKS)).toBe("2027-01-17");
  });

  it("week 13 starts 18.01 when the plan has 24 weeks", () => {
    const base = plan.weeks[0];
    const longPlan: Plan = {
      ...plan,
      weeks: Array.from({ length: 24 }, (_, i) => ({
        ...base,
        week: i + 1,
      })),
    };
    expect(weekStartDate(longPlan, 13, DEFAULT_BREAKS)).toBe("2027-01-18");
    expect(planEndDate(longPlan, DEFAULT_BREAKS)).toBe("2027-04-11");
  });

  it("shows holiday break on 23.12 and returns Monday week 10", () => {
    const r = resolveToday(plan, new Date(2026, 11, 23, 12), DEFAULT_BREAKS);
    expect(r).toMatchObject({
      kind: "break",
      label: "Przerwa świąteczna",
      returnDate: "2026-12-28",
      returnWeek: 10,
    });
  });

  it("weekend before the break points to 28.12", () => {
    const r = resolveToday(plan, new Date(2026, 11, 19, 12), DEFAULT_BREAKS);
    expect(r.kind).toBe("weekend");
    if (r.kind === "weekend") {
      expect(r.nextMonday).toBe("2026-12-28");
      expect(r.nextWeek).toBe(10);
    }
  });

  it("week 10 Monday is training after the break", () => {
    const r = resolveToday(plan, new Date(2026, 11, 28, 12), DEFAULT_BREAKS);
    expect(r).toMatchObject({ kind: "training", week: 10, dayIndex: 0 });
  });
});
