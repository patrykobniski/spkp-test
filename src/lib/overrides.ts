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

export function isPendingRunGoal(week: number, exerciseName: string): boolean {
  return week >= 10 && week <= 12 && isRunningExercise(exerciseName);
}

export function applyExerciseOverride(
  exercise: Exercise,
  override: PlanOverride | undefined,
  week: number,
): DisplayExercise {
  const pendingRun = isPendingRunGoal(week, exercise.name);
  const plannedSets =
    override?.planned_sets && override.planned_sets.length > 0
      ? override.planned_sets
      : exercise.plannedSets;

  const badges = [
    override?.badge ?? null,
    pendingRun ? "Cel do ustalenia" : null,
  ].filter(Boolean);

  return {
    ...exercise,
    plannedSets,
    badge: badges.length > 0 ? badges.join(" · ") : null,
    extraHint: override?.hint ?? null,
    pendingRun,
    trainerPlan: pendingRun ? exercise.plannedSets : undefined,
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

/** Sesje powrotne tygodnia 10 (pon/wt) + wskazówka do wyciskania w środę. */
export function buildWeek10ReturnOverrides(plan: Plan): PlanOverride[] {
  const week9 = plan.weeks.find((w) => w.week === 9);
  const week10 = plan.weeks.find((w) => w.week === 10);
  if (!week9 || !week10) return [];

  const out: PlanOverride[] = [];
  for (const dayIndex of [0, 1]) {
    const d9 = week9.days.find((d) => d.dayIndex === dayIndex);
    const d10 = week10.days.find((d) => d.dayIndex === dayIndex);
    if (!d9 || !d10) continue;
    const byOrder = new Map(d9.exercises.map((e) => [e.order, e]));
    for (const ex10 of d10.exercises) {
      const ex9 = byOrder.get(ex10.order);
      if (!ex9) continue;
      out.push({
        week: 10,
        day_index: dayIndex,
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
  return out;
}
