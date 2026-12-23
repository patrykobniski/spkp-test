import { describe, expect, it } from "vitest";
import plan from "../../data/plan-spkp.json";
import type { Plan } from "../types";
import {
  applyExerciseOverride,
  buildWeek10ReturnOverrides,
  isPendingRunGoal,
  isRunningExercise,
} from "./overrides";

const typedPlan = plan as Plan;

describe("running detection", () => {
  it("marks Bieg I/II and 12 min test, not step runs or pull-ups", () => {
    expect(isRunningExercise("NA KOŃCU: Bieg I (spokojny)")).toBe(true);
    expect(isRunningExercise("NA KOŃCU: Bieg II (interwały)")).toBe(true);
    expect(isRunningExercise("NAJPIERW (po rozgrzewce): Bieg II — test 12 min")).toBe(
      true,
    );
    expect(isRunningExercise("3a. Wbiegi na step — jak najszybciej, na każdą nogę")).toBe(
      false,
    );
    expect(isRunningExercise("Po biegu: podciąganie")).toBe(false);
  });

  it("pending run goals only in weeks 10-12", () => {
    expect(isPendingRunGoal(9, "NA KOŃCU: Bieg I (spokojny)")).toBe(false);
    expect(isPendingRunGoal(10, "NA KOŃCU: Bieg I (spokojny)")).toBe(true);
  });
});

describe("week 10 return overrides", () => {
  const overrides = buildWeek10ReturnOverrides(typedPlan);

  it("copies Monday push-up goals from week 9 and keeps week 10 set count", () => {
    const pompki = overrides.find(
      (o) => o.day_index === 0 && o.exercise_order === 2,
    );
    expect(pompki?.planned_sets).toEqual(["5+2", "M−1", "M−7+3"]);
    expect(pompki?.badge).toBe("Powrót: lżej");
  });

  it("copies Monday pull-up goals from week 9 (M cycle)", () => {
    const pull = overrides.find(
      (o) => o.day_index === 0 && o.exercise_order === 9,
    );
    expect(pull?.planned_sets).toEqual(["2x+2x", "M+3", "M +5x"]);
  });

  it("adds Wednesday bench hint without changing 60 kg sets", () => {
    const bench = overrides.find(
      (o) => o.day_index === 2 && o.exercise_order === 2,
    );
    expect(bench?.planned_sets).toEqual(["3 × 60 kg", "3 × 60 kg", "3 × 60 kg"]);
    expect(bench?.hint).toContain("70–72,5 kg");
  });
});

describe("applyExerciseOverride", () => {
  it("uses override sets and keeps trainer plan for pending runs", () => {
    const exercise = {
      order: 8,
      name: "NA KOŃCU: Bieg I (spokojny)",
      videos: [],
      hasWeight: false,
      singleResult: true,
      plannedSets: ["40–45 min spokojnego biegu"],
      hints: [],
    };
    const display = applyExerciseOverride(
      exercise,
      {
        week: 10,
        day_index: 0,
        exercise_order: 8,
        planned_sets: ["40 min spokojnego biegu"],
        hint: "Zostaw 1–2 powtórzenia zapasu, bez dochodzenia do załamania",
        badge: "Powrót: lżej",
      },
      10,
    );
    expect(display.plannedSets).toEqual(["40 min spokojnego biegu"]);
    expect(display.pendingRun).toBe(true);
    expect(display.trainerPlan).toEqual(["40–45 min spokojnego biegu"]);
    expect(display.badge).toBe("Powrót: lżej · Cel do ustalenia");
  });
});
