import type {
  DisplayExercise,
  Exercise,
  Plan,
  PlanDay,
  PlanOverride,
} from "../types";

export function overrideKey(
  week: number,
  dayIndex: number,
  exerciseOrder: number,
): string {
  return `${week}:${dayIndex}:${exerciseOrder}`;
}

export function findOverride(
  overrides: PlanOverride[],
  week: number,
  dayIndex: number,
  exerciseOrder: number,
): PlanOverride | undefined {
  return overrides.find(
    (o) =>
      o.week === week &&
      o.day_index === dayIndex &&
      o.exercise_order === exerciseOrder,
  );
}

/** Bieg I, Bieg II, test 12 min — bez wbiegania na step i podciągania po biegu. */
export function isRunningExercise(name: string): boolean {
  const n = name.toLowerCase();
  return (
    n.includes("bieg i") ||
    n.includes("bieg ii") ||
    n.includes("test 12")
  );
}

export function isReturnRunGoal(week: number, exerciseName: string): boolean {
  return week >= 10 && week <= 12 && isRunningExercise(exerciseName);
}

/** @deprecated użyj isReturnRunGoal */
export function isPendingRunGoal(week: number, exerciseName: string): boolean {
  return isReturnRunGoal(week, exerciseName);
}

export function applyExerciseOverride(
  exercise: Exercise,
  override: PlanOverride | undefined,
  week: number,
): DisplayExercise {
  const returnRun = isReturnRunGoal(week, exercise.name);
  const plannedSets =
    override?.planned_sets && override.planned_sets.length > 0
      ? override.planned_sets
      : exercise.plannedSets;

  const badges = [
    override?.badge ?? null,
    returnRun && !override?.badge ? "Po przerwie" : null,
  ].filter(Boolean);

  return {
    ...exercise,
    name: override?.name?.trim() ? override.name : exercise.name,
    plannedSets,
    badge: badges.length > 0 ? badges.join(" · ") : null,
    extraHint: override?.hint ?? null,
    pendingRun: false,
    trainerPlan: undefined,
    hasOverride: Boolean(override),
  };
}

export function applyDayOverrides(
  day: PlanDay,
  week: number,
  overrides: PlanOverride[],
): PlanDay & { exercises: DisplayExercise[] } {
  return {
    ...day,
    exercises: day.exercises.map((ex) =>
      applyExerciseOverride(
        ex,
        findOverride(overrides, week, day.dayIndex, ex.order),
        week,
      ),
    ),
  };
}

export function alignPlannedSets(
  source: string[],
  targetLen: number,
): string[] {
  if (source.length === targetLen) return [...source];
  if (source.length > targetLen) return source.slice(0, targetLen);
  const out = [...source];
  const pad = source[source.length - 1] ?? "";
  while (out.length < targetLen) out.push(pad);
  return out;
}

export const RETURN_HINT =
  "Zostaw 1–2 powtórzenia zapasu, bez dochodzenia do załamania";
export const RETURN_BADGE = "Powrót: lżej";
export const BENCH_RETURN_HINT =
  "Zacznij od 70–72,5 kg, jeśli sztanga idzie szybko, dojdź do 75 kg";

export const RUN_RETURN_BADGE = "Po przerwie";
export const RUN_EASY_HINT =
  "Pierwszy bieg po przerwie zacznij od 30 min i wydłużaj, jeśli idzie lekko";
export const RUN_INTERVAL_HINT = "Pierwsze interwały na luzie";

const RUN_GOALS: Record<
  number,
  { tue: string; thu: string; tueHint?: string; thuHint?: string }
> = {
  10: {
    tue: "35–40 min spokojnego biegu",
    thu: "6 x 3 min szybko / 2 min truchtu",
    tueHint: RUN_EASY_HINT,
    thuHint: RUN_INTERVAL_HINT,
  },
  11: {
    tue: "40 min spokojnego biegu",
    thu: "4 x 4 min szybko / 2 min truchtu",
  },
  12: {
    tue: "30 min spokojnego biegu",
    thu: "Test 12-minutowy",
  },
};

/** Sesje powrotne tygodnia 10 + cele biegowe 10–12 po zmianie układu. */
export function buildWeek10ReturnOverrides(plan: Plan): PlanOverride[] {
  const week9 = plan.weeks.find((w) => w.week === 9);
  const week10 = plan.weeks.find((w) => w.week === 10);
  if (!week9 || !week10) return [];

  const out: PlanOverride[] = [];
  const monday9 = week9.days.find((d) => d.dayIndex === 0);
  const monday10 = week10.days.find((d) => d.dayIndex === 0);
  if (monday9 && monday10) {
    const byOrder = new Map(monday9.exercises.map((e) => [e.order, e]));
    for (const ex10 of monday10.exercises) {
      if (ex10.order === 8 || ex10.order === 9) continue;
      const ex9 = byOrder.get(ex10.order);
      if (!ex9) continue;
      out.push({
        week: 10,
        day_index: 0,
        exercise_order: ex10.order,
        planned_sets: alignPlannedSets(
          ex9.plannedSets,
          ex10.plannedSets.length,
        ),
        hint: RETURN_HINT,
        badge: RETURN_BADGE,
      });
    }
  }

  const tuesday9 = week9.days.find((d) => d.dayIndex === 1);
  const tuesday10 = week10.days.find((d) => d.dayIndex === 1);
  if (tuesday9 && tuesday10) {
    const byOrder = new Map(tuesday9.exercises.map((e) => [e.order, e]));
    for (const ex10 of tuesday10.exercises) {
      const ex9 = byOrder.get(ex10.order);
      if (!ex9) continue;
      out.push({
        week: 10,
        day_index: 1,
        exercise_order: ex10.order,
        planned_sets: alignPlannedSets(
          ex9.plannedSets,
          ex10.plannedSets.length,
        ),
        hint: null,
        badge: null,
      });
    }
  }

  const pull9 = monday9?.exercises.find((e) => e.order === 9);
  if (pull9) {
    out.push({
      week: 10,
      day_index: 1,
      exercise_order: 9,
      planned_sets: [...pull9.plannedSets],
      hint: RETURN_HINT,
      badge: RETURN_BADGE,
    });
  }

  const wednesday = week10.days.find((d) => d.dayIndex === 2);
  const bench = wednesday?.exercises.find((e) => e.order === 2);
  if (bench) {
    out.push({
      week: 10,
      day_index: 2,
      exercise_order: 2,
      planned_sets: [...bench.plannedSets],
      hint: BENCH_RETURN_HINT,
      badge: null,
    });
  }

  for (const week of [10, 11, 12]) {
    const goals = RUN_GOALS[week];
    out.push({
      week,
      day_index: 1,
      exercise_order: 8,
      planned_sets: [goals.tue],
      hint: goals.tueHint ?? null,
      badge: RUN_RETURN_BADGE,
    });
    out.push({
      week,
      day_index: 3,
      exercise_order: week === 12 ? 1 : 7,
      planned_sets: [goals.thu],
      hint: goals.thuHint ?? null,
      badge: RUN_RETURN_BADGE,
    });
  }

  const week12 = plan.weeks.find((w) => w.week === 12);
  const thuSwim = week12?.days
    .find((d) => d.dayIndex === 3)
    ?.exercises.find((e) => e.order === 1);
  if (thuSwim) {
    out.push({
      week: 12,
      day_index: 1,
      exercise_order: 1,
      planned_sets: [...thuSwim.plannedSets],
      hint: null,
      badge: null,
    });
  }

  out.push(...buildJumpOnlyOverrides());

  return out;
}

export const JUMP_ONLY_NAME = "7. Wyskok jednonóż z boxa / ławki";

const JUMP_ONLY_SETS: Record<number, string[]> = {
  10: [
    "18 powt. na nogę",
    "18 powt. na nogę",
    "18 powt. na nogę",
    "18 powt. na nogę",
  ],
  11: [
    "10 powt. na nogę",
    "10 powt. na nogę",
    "10 powt. na nogę",
    "10 powt. na nogę",
    "10 powt. na nogę",
  ],
  12: [
    "12 powt. na nogę",
    "12 powt. na nogę",
    "12 powt. na nogę",
    "12 powt. na nogę",
    "12 powt. na nogę",
  ],
};

/** Środa 10–12: tylko wyskok (7b). W bieżącym planie to order 72, bo 7a i 7b są rozdzielone. */
export function buildJumpOnlyOverrides(): PlanOverride[] {
  return [10, 11, 12].map((week) => ({
    week,
    day_index: 2,
    exercise_order: 72,
    planned_sets: [...JUMP_ONLY_SETS[week]],
    hint: null,
    badge: null,
    name: JUMP_ONLY_NAME,
  }));
}
