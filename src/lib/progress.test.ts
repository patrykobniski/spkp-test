import { describe, expect, it } from "vitest";
import { dayDoneCount, exerciseDoneCount, getPreviousWeekHistory } from "./progress";
import type { Exercise, PlanDay, SetLog } from "../types";

const exercise: Exercise = {
  order: 1,
  name: "Test",
  videos: [],
  hasWeight: false,
  singleResult: false,
  plannedSets: ["10", "10", "10"],
  hints: [],
};

const day: PlanDay = {
  dayIndex: 0,
  dayName: "Poniedziałek",
  title: "T",
  notes: [],
  exercises: [exercise],
};

describe("progress", () => {
  it("counts done sets vs planned", () => {
    const logs: SetLog[] = [
      {
        week: 1,
        day_index: 0,
        exercise_order: 1,
        set_index: 0,
        is_extra: 0,
        done: 1,
        reps: "10",
        weight_kg: null,
        result_text: null,
      },
      {
        week: 1,
        day_index: 0,
        exercise_order: 1,
        set_index: 1,
        is_extra: 0,
        done: 1,
        reps: "8",
        weight_kg: null,
        result_text: null,
      },
    ];
    expect(exerciseDoneCount(logs, 1, 0, exercise)).toEqual({ done: 2, total: 3 });
    expect(dayDoneCount(logs, 1, day)).toEqual({ done: 2, total: 3 });
  });
});

describe("getPreviousWeekHistory", () => {
  it("returns previous week sets for same exercise name", () => {
    const orderIndex = new Map([["1:0:Test", 1]]);
    const logs: SetLog[] = [
      {
        week: 1,
        day_index: 0,
        exercise_order: 1,
        set_index: 0,
        is_extra: 0,
        done: 1,
        reps: "12",
        weight_kg: 40,
        result_text: null,
      },
      {
        week: 1,
        day_index: 0,
        exercise_order: 1,
        set_index: 1,
        is_extra: 0,
        done: 0,
        reps: "10",
        weight_kg: 40,
        result_text: null,
      },
    ];
    const h = getPreviousWeekHistory("Test", 2, 0, logs, orderIndex);
    expect(h?.week).toBe(1);
    expect(h?.sets).toHaveLength(2);
    expect(h?.summary).toContain("12 × 40 kg");
  });
});
