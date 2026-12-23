import { describe, expect, it } from "vitest";
import plan from "../../data/plan-spkp.json";
import type { Plan } from "../types";
import {
  applyExerciseOverride,
  buildWeek10ReturnOverrides,
  isReturnRunGoal,
  isRunningExercise,
} from "./overrides";

const typedPlan = plan as Plan;

describe("running detection", () => {
  it("marks Bieg I/II and 12 min test, not step runs or pull-ups", () => {
    expect(isRunningExercise("NA KOŃCU: Bieg I (spokojny)")).toBe(true);
    expect(isRunningExercise("Bieg I (spokojny)")).toBe(true);
    expect(isRunningExercise("NA KOŃCU: Bieg II (interwały)")).toBe(true);
    expect(isRunningExercise("NAJPIERW (po rozgrzewce): Bieg II — test 12 min")).toBe(
      true,
    );
    expect(isRunningExercise("3a. Wbiegi na step — jak najszybciej, na każdą nogę")).toBe(
      false,
    );
    expect(isRunningExercise("Po biegu: podciąganie")).toBe(false);
  });

  it("return run goals only in weeks 10-12", () => {
    expect(isReturnRunGoal(9, "NA KOŃCU: Bieg I (spokojny)")).toBe(false);
    expect(isReturnRunGoal(10, "Bieg I (spokojny)")).toBe(true);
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

  it("does not keep the old Monday run override", () => {
    expect(
      overrides.find((o) => o.week === 10 && o.day_index === 0 && o.exercise_order === 8),
    ).toBeUndefined();
  });

  it("puts week 9 pull-up goals on Tuesday after the move", () => {
    const pull = overrides.find(
      (o) => o.week === 10 && o.day_index === 1 && o.exercise_order === 9,
    );
    expect(pull?.planned_sets).toEqual(["2x+2x", "M+3", "M +5x"]);
    expect(pull?.badge).toBe("Powrót: lżej");
  });

  it("keeps Tuesday pool goals from week 9 without return badge", () => {
    const pool = overrides.find(
      (o) => o.week === 10 && o.day_index === 1 && o.exercise_order === 1,
    );
    expect(pool?.planned_sets).toEqual(["4 x 50 m + 5 x 100 m"]);
    expect(pool?.badge).toBeNull();
  });

  it("adds Wednesday bench hint without changing 60 kg sets", () => {
    const bench = overrides.find(
      (o) => o.day_index === 2 && o.exercise_order === 2,
    );
    expect(bench?.planned_sets).toEqual(["3 × 60 kg", "3 × 60 kg", "3 × 60 kg"]);
    expect(bench?.hint).toContain("70–72,5 kg");
  });

  it("renames Wednesday jump in weeks 10-12 and drops the leg-curl goals", () => {
    for (const week of [10, 11, 12]) {
      const jump = overrides.find(
        (o) => o.week === week && o.day_index === 2 && o.exercise_order === 72,
      );
      expect(jump?.name).toBe("7. Wyskok jednonóż z boxa / ławki");
      expect(jump?.planned_sets.length).toBe(week === 10 ? 4 : 5);
      expect(jump?.planned_sets.every((s) => !s.includes("7a"))).toBe(true);
    }
    expect(
      overrides.find((o) => o.week === 10 && o.day_index === 2 && o.exercise_order === 72)
        ?.planned_sets[0],
    ).toBe("18 powt. na nogę");
  });

  it("sets return run goals for weeks 10-12", () => {
    expect(
      overrides.find((o) => o.week === 10 && o.day_index === 1 && o.exercise_order === 8)
        ?.planned_sets,
    ).toEqual(["35–40 min spokojnego biegu"]);
    expect(
      overrides.find((o) => o.week === 12 && o.day_index === 3 && o.exercise_order === 1)
        ?.planned_sets,
    ).toEqual(["Test 12-minutowy"]);
  });
});

describe("applyExerciseOverride", () => {
  it("uses override sets and Po przerwie badge for return runs", () => {
    const exercise = {
      order: 8,
      name: "Bieg I (spokojny)",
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
        day_index: 1,
        exercise_order: 8,
        planned_sets: ["35–40 min spokojnego biegu"],
        hint: "Pierwszy bieg po przerwie zacznij od 30 min i wydłużaj, jeśli idzie lekko",
        badge: "Po przerwie",
      },
      10,
    );
    expect(display.plannedSets).toEqual(["35–40 min spokojnego biegu"]);
    expect(display.badge).toBe("Po przerwie");
    expect(display.pendingRun).toBe(false);
  });
});
