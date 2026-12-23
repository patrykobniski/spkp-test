import type { Exercise, Plan, PlanDay, PlanWeek } from "../types";
import { isRunningExercise } from "./overrides";

export type PlanMove = {
  fromWeek: number;
  toWeek: number;
  from: { day: number; order: number };
  to: { day: number };
};

/** Przeniesienia od tygodnia 10: bieg i podciąganie po biegu na wtorek/czwartek. */
export const PLAN_MOVES: PlanMove[] = [
  { fromWeek: 10, toWeek: 12, from: { day: 0, order: 8 }, to: { day: 1 } },
  { fromWeek: 10, toWeek: 12, from: { day: 0, order: 9 }, to: { day: 1 } },
  { fromWeek: 10, toWeek: 11, from: { day: 4, order: 7 }, to: { day: 3 } },
  { fromWeek: 12, toWeek: 12, from: { day: 4, order: 1 }, to: { day: 3 } },
  { fromWeek: 12, toWeek: 12, from: { day: 3, order: 1 }, to: { day: 1 } },
];

export const RUN_EVENING_NOTE = "wieczorem, osobno od basenu";

function cloneDay(day: PlanDay): PlanDay {
  return {
    ...day,
    notes: [...day.notes],
    exercises: day.exercises.map((ex) => ({
      ...ex,
      videos: [...ex.videos],
      plannedSets: [...ex.plannedSets],
      hints: [...ex.hints],
    })),
  };
}

function takeExercise(day: PlanDay, order: number): Exercise | null {
  const idx = day.exercises.findIndex((ex) => ex.order === order);
  if (idx < 0) return null;
  const [ex] = day.exercises.splice(idx, 1);
  return ex;
}

function renameMoved(ex: Exercise): Exercise {
  const n = ex.name.toLowerCase();
  if (n.includes("bieg i") && !n.includes("bieg ii")) {
    return { ...ex, name: "Bieg I (spokojny)", sessionNote: RUN_EVENING_NOTE };
  }
  if (n.includes("test 12")) {
    return { ...ex, name: ex.name, sessionNote: RUN_EVENING_NOTE };
  }
  if (n.includes("bieg ii")) {
    return { ...ex, name: "Bieg II (interwały)", sessionNote: RUN_EVENING_NOTE };
  }
  return ex;
}

function sortTuesday(exercises: Exercise[]): Exercise[] {
  const rank = (ex: Exercise) => {
    const n = ex.name.toLowerCase();
    if (n.startsWith("basen")) return 0;
    if (isRunningExercise(ex.name)) return 1;
    if (n.includes("po biegu")) return 2;
    if (n.includes("brzusz")) return 3;
    return 4;
  };
  return [...exercises].sort((a, b) => rank(a) - rank(b) || a.order - b.order);
}

function sortThursday(week: number, exercises: Exercise[]): Exercise[] {
  const rank = (ex: Exercise) => {
    const n = ex.name.toLowerCase();
    if (week === 12 && n.includes("test 12")) return 0;
    if (n.startsWith("basen")) return 0;
    if (isRunningExercise(ex.name)) return 1;
    if (n.includes("brzusz")) return 2;
    return 3;
  };
  return [...exercises].sort((a, b) => rank(a) - rank(b) || a.order - b.order);
}

function stripRunNotes(notes: string[]): string[] {
  return notes.filter((n) => !/^Bieg po treningu siłowym/i.test(n));
}

function markEveningRuns(week: PlanWeek): PlanWeek {
  return {
    ...week,
    days: week.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((ex) =>
        isRunningExercise(ex.name)
          ? { ...ex, sessionNote: RUN_EVENING_NOTE }
          : ex,
      ),
    })),
  };
}

function hideNordicCurl(week: PlanWeek): PlanWeek {
  if (week.week < 10 || week.week > 12) return week;
  return {
    ...week,
    days: week.days.map((day) => {
      if (day.dayIndex !== 2) return day;
      return {
        ...day,
        exercises: day.exercises.filter((ex) => ex.order !== 7),
      };
    }),
  };
}

function layoutWeek(week: PlanWeek): PlanWeek {
  if (week.week < 10) return week;
  if (week.week > 12) return markEveningRuns(week);

  const days = week.days.map(cloneDay);
  const byIndex = new Map(days.map((d) => [d.dayIndex, d]));

  for (const move of PLAN_MOVES) {
    if (week.week < move.fromWeek || week.week > move.toWeek) continue;
    const fromDay = byIndex.get(move.from.day);
    const toDay = byIndex.get(move.to.day);
    if (!fromDay || !toDay) continue;
    const taken = takeExercise(fromDay, move.from.order);
    if (!taken) continue;
    toDay.exercises.push(renameMoved(taken));
  }

  if (week.week === 12) {
    const tuesday = byIndex.get(1);
    if (tuesday) {
      tuesday.exercises = tuesday.exercises.filter(
        (ex) =>
          !(
            ex.name.toLowerCase().includes("basen i") &&
            ex.plannedSets.some((s) => s.includes("lekka praca techniczna"))
          ),
      );
    }
  }

  for (const day of days) {
    if (day.dayIndex === 0) {
      day.title = "TRENING I";
      day.notes = stripRunNotes(day.notes);
    } else if (day.dayIndex === 1) {
      day.title =
        week.week === 12
          ? "PRÓBA 200 M + BIEG I WIECZOREM"
          : "BASEN I + BIEG I WIECZOREM";
      day.exercises = sortTuesday(day.exercises);
    } else if (day.dayIndex === 3) {
      day.title =
        week.week === 12 ? "TEST 12 MIN" : "BASEN II + BIEG II WIECZOREM";
      day.exercises = sortThursday(week.week, day.exercises);
    } else if (day.dayIndex === 4) {
      day.title = "TRENING III";
      day.notes = stripRunNotes(day.notes);
    }
  }

  return hideNordicCurl({ ...week, days });
}

export function applyPlanLayout(plan: Plan): Plan {
  return {
    ...plan,
    weeks: plan.weeks.map(layoutWeek),
  };
}

export function findRunDays(
  plan: Plan,
  week: number,
): { dayIndex: number; name: string }[] {
  const w = plan.weeks.find((x) => x.week === week);
  if (!w) return [];
  const out: { dayIndex: number; name: string }[] = [];
  for (const day of w.days) {
    for (const ex of day.exercises) {
      if (isRunningExercise(ex.name)) {
        out.push({ dayIndex: day.dayIndex, name: ex.name });
      }
    }
  }
  return out;
}
