import { describe, expect, it } from "vitest";
import plan from "../../data/plan-spkp.json";
import type { Plan } from "../types";
import { applyPlanLayout, findRunDays } from "./planLayout";
import { isRunningExercise } from "./overrides";

const raw = plan as Plan;
const laidOut = applyPlanLayout(raw);

describe("plan layout run days", () => {
  it("keeps runs on Monday and Friday in weeks 1-9", () => {
    for (let week = 1; week <= 9; week++) {
      const days = findRunDays(laidOut, week).map((r) => r.dayIndex);
      expect(days.every((d) => d === 0 || d === 4)).toBe(true);
      expect(days).toContain(0);
      expect(findRunDays(raw, week)).toEqual(findRunDays(laidOut, week));
    }
  });

  it("moves runs to Tuesday and Thursday in weeks 10-12", () => {
    for (let week = 10; week <= 12; week++) {
      const runs = findRunDays(laidOut, week);
      expect(runs.map((r) => r.dayIndex).sort()).toEqual([1, 3]);
      expect(runs.some((r) => r.dayIndex === 0 || r.dayIndex === 4)).toBe(false);
    }
  });

  it("orders Tuesday as pool, run, pull-ups, then abs in week 10", () => {
    const tue = laidOut.weeks
      .find((w) => w.week === 10)
      ?.days.find((d) => d.dayIndex === 1);
    expect(tue?.exercises.map((e) => e.order)).toEqual([1, 8, 9, 2]);
    expect(tue?.exercises[1].name).toBe("Bieg I (spokojny)");
    expect(tue?.exercises[1].sessionNote).toBe("wieczorem, osobno od basenu");
  });

  it("puts week 12 test on Thursday without pool, 200 m trial on Tuesday", () => {
    const tue = laidOut.weeks
      .find((w) => w.week === 12)
      ?.days.find((d) => d.dayIndex === 1);
    const thu = laidOut.weeks
      .find((w) => w.week === 12)
      ?.days.find((d) => d.dayIndex === 3);
    const fri = laidOut.weeks
      .find((w) => w.week === 12)
      ?.days.find((d) => d.dayIndex === 4);
    expect(tue?.exercises[0].plannedSets).toEqual(["próba 200 m na czas"]);
    expect(thu?.exercises.some((e) => e.name.toLowerCase().includes("basen"))).toBe(
      false,
    );
    expect(thu?.exercises.some((e) => isRunningExercise(e.name))).toBe(true);
    expect(fri?.exercises.some((e) => isRunningExercise(e.name))).toBe(false);
    expect(fri?.exercises.find((e) => e.order === 2)?.plannedSets).toContain(
      "MAX (O)",
    );
  });

  it("keeps Wednesday 7a and 7b in weeks 1-9", () => {
    for (let week = 1; week <= 9; week++) {
      const wed = laidOut.weeks
        .find((w) => w.week === week)
        ?.days.find((d) => d.dayIndex === 2);
      expect(wed?.exercises.some((e) => e.order === 7)).toBe(true);
      expect(wed?.exercises.some((e) => e.order === 72)).toBe(true);
    }
  });

  it("hides Nordic curl and keeps the single-leg jump in weeks 10-12", () => {
    for (let week = 10; week <= 12; week++) {
      const wed = laidOut.weeks
        .find((w) => w.week === week)
        ?.days.find((d) => d.dayIndex === 2);
      expect(wed?.exercises.some((e) => e.order === 7)).toBe(false);
      expect(wed?.exercises.find((e) => e.order === 72)?.name).toContain(
        "Wyskok jednonóż",
      );
    }
  });

  it("keeps option A runs on Tuesday and Thursday in weeks 13-24", () => {
    expect(laidOut.weeks).toHaveLength(24);
    for (let week = 13; week <= 24; week++) {
      const runs = findRunDays(laidOut, week);
      expect(runs.map((r) => r.dayIndex).sort()).toEqual([1, 3]);
      expect(runs.every((r) => r.name.toLowerCase().includes("wieczorem") || r.name.toLowerCase().includes("test 12"))).toBe(true);
    }
    const jump = laidOut.weeks
      .find((w) => w.week === 13)
      ?.days.find((d) => d.dayIndex === 2)
      ?.exercises.find((e) => e.order === 7);
    expect(jump?.name).toBe("7. Wyskok jednonóż z boxa / ławki");
  });

  it("loads updated option A goals for weeks 16 and 24", () => {
    const w16Mon = laidOut.weeks
      .find((w) => w.week === 16)
      ?.days.find((d) => d.dayIndex === 0)
      ?.exercises.find((e) => e.order === 2);
    expect(w16Mon?.plannedSets).toContain("MAX pompek na poręczach (cel 33+)");
    const w24Wed = laidOut.weeks
      .find((w) => w.week === 24)
      ?.days.find((d) => d.dayIndex === 2)
      ?.exercises.find((e) => e.order === 2);
    expect(w24Wed?.name).toContain("80 kg");
  });
});
