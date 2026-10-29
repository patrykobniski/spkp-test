import type { Exercise, PlanDay, SetLog } from "../types";

export function setsForExercise(
  logs: SetLog[],
  week: number,
  dayIndex: number,
  exerciseOrder: number,
): SetLog[] {
  return logs
    .filter(
      (s) =>
        s.week === week &&
        s.day_index === dayIndex &&
        s.exercise_order === exerciseOrder,
    )
    .sort((a, b) => a.set_index - b.set_index);
}

export function exerciseDoneCount(
  logs: SetLog[],
  week: number,
  dayIndex: number,
  exercise: Exercise,
): { done: number; total: number } {
  const rows = setsForExercise(logs, week, dayIndex, exercise.order);
  const planned = exercise.singleResult ? 1 : exercise.plannedSets.length;
  const maxIndex = rows.reduce((m, r) => Math.max(m, r.set_index), planned - 1);
  const total = Math.max(planned, maxIndex + 1);
  const done = rows.filter((r) => r.done === 1).length;
  return { done, total };
}

export function dayDoneCount(
  logs: SetLog[],
  week: number,
  day: PlanDay,
): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const ex of day.exercises) {
    const p = exerciseDoneCount(logs, week, day.dayIndex, ex);
    done += p.done;
    total += p.total;
  }
  return { done, total };
}

export type PreviousWeekSet = {
  setIndex: number;
  done: boolean;
  isExtra: boolean;
  reps: string | null;
  weightKg: number | null;
  resultText: string | null;
};

export type PreviousWeekHistory = {
  week: number;
  sets: PreviousWeekSet[];
  /** Krótka linia w nagłówku dropdownu */
  summary: string;
};

function formatSetShort(s: PreviousWeekSet): string {
  if (s.resultText) return s.resultText;
  const reps = s.reps?.trim() || (s.done ? "✓" : "—");
  if (s.weightKg != null) return `${reps} × ${s.weightKg} kg`;
  return reps;
}

/** Wynik tego samego ćwiczenia z poprzedniego tygodnia (ten sam dzień tygodnia). */
export function getPreviousWeekHistory(
  planExerciseName: string,
  week: number,
  dayIndex: number,
  allSets: SetLog[],
  exerciseOrdersByWeek: Map<string, number>,
): PreviousWeekHistory | null {
  const prevWeek = week - 1;
  if (prevWeek < 1) return null;

  const key = `${prevWeek}:${dayIndex}:${planExerciseName}`;
  const order = exerciseOrdersByWeek.get(key);
  if (order == null) return null;

  const rows = setsForExercise(allSets, prevWeek, dayIndex, order);
  if (rows.length === 0) return null;

  const sets: PreviousWeekSet[] = rows.map((r) => ({
    setIndex: r.set_index,
    done: r.done === 1,
    isExtra: r.is_extra === 1,
    reps: r.reps,
    weightKg: r.weight_kg,
    resultText: r.result_text,
  }));

  const parts = sets.map(formatSetShort);
  const doneCount = sets.filter((s) => s.done).length;
  const summary = `Tydz. ${prevWeek}: ${parts.join(" · ")} (${doneCount}/${sets.length})`;

  return { week: prevWeek, sets, summary };
}

/** @deprecated użyj getPreviousWeekHistory */
export function previousHistoryLine(
  planExerciseName: string,
  week: number,
  dayIndex: number,
  allSets: SetLog[],
  exerciseOrdersByWeek: Map<string, number>,
): string | null {
  return (
    getPreviousWeekHistory(
      planExerciseName,
      week,
      dayIndex,
      allSets,
      exerciseOrdersByWeek,
    )?.summary ?? null
  );
}

export function lastWeightPlaceholder(
  planExerciseName: string,
  week: number,
  dayIndex: number,
  allSets: SetLog[],
  exerciseOrdersByWeek: Map<string, number>,
): number | null {
  for (let w = week; w >= 1; w--) {
    const key = `${w}:${dayIndex}:${planExerciseName}`;
    const order = exerciseOrdersByWeek.get(key);
    if (order == null) continue;
    const rows = setsForExercise(allSets, w, dayIndex, order);
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i].weight_kg != null) return rows[i].weight_kg;
    }
  }
  return null;
}

export function buildExerciseOrderIndex(
  weeks: { week: number; days: PlanDay[] }[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const w of weeks) {
    for (const d of w.days) {
      for (const e of d.exercises) {
        map.set(`${w.week}:${d.dayIndex}:${e.name}`, e.order);
      }
    }
  }
  return map;
}
