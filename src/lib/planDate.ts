import type { Plan, PlanBreak, PlanDay, TodayInfo } from "../types";

const MS_DAY = 24 * 60 * 60 * 1000;

export const DEFAULT_BREAKS: PlanBreak[] = [
  {
    beforeWeek: 10,
    startDate: "2026-12-21",
    days: 7,
    label: "Przerwa świąteczna",
  },
];

/** Parse YYYY-MM-DD as local calendar date (noon to avoid DST edges). */
export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function extraDaysBeforeWeek(week: number, breaks: PlanBreak[]): number {
  return breaks
    .filter((b) => b.beforeWeek <= week)
    .reduce((sum, b) => sum + b.days, 0);
}

/** Monday of plan week n, shifted by breaks with beforeWeek <= n. */
export function weekStartDate(
  plan: Plan,
  week: number,
  breaks: PlanBreak[] = [],
): string {
  const start = parseLocalDate(plan.startDate);
  const extra = extraDaysBeforeWeek(week, breaks);
  return formatLocalDate(addDays(start, 7 * (week - 1) + extra));
}

export function planEndDate(plan: Plan, breaks: PlanBreak[] = []): string {
  const lastMonday = parseLocalDate(
    weekStartDate(plan, plan.weeks.length, breaks),
  );
  return formatLocalDate(addDays(lastMonday, 6));
}

export function findBreakOnDate(
  isoDate: string,
  breaks: PlanBreak[],
): PlanBreak | null {
  const today = parseLocalDate(isoDate);
  for (const br of breaks) {
    const start = parseLocalDate(br.startDate);
    const end = addDays(start, br.days - 1);
    if (today >= start && today <= end) return br;
  }
  return null;
}

export function getDayFromPlan(
  plan: Plan,
  week: number,
  dayIndex: number,
): PlanDay | null {
  const w = plan.weeks.find((x) => x.week === week);
  if (!w) return null;
  return w.days.find((d) => d.dayIndex === dayIndex) ?? null;
}

function nextTrainingMonday(
  plan: Plan,
  from: Date,
  breaks: PlanBreak[],
): { nextMonday: string; nextWeek: number } {
  for (let i = 0; i < 21; i++) {
    const candidate = addDays(from, i);
    const iso = formatLocalDate(candidate);
    if (findBreakOnDate(iso, breaks)) continue;
    const weekday = (candidate.getDay() + 6) % 7; // Mon=0
    if (weekday !== 0) continue;
    for (let week = 1; week <= plan.weeks.length; week++) {
      if (weekStartDate(plan, week, breaks) === iso) {
        return { nextMonday: iso, nextWeek: week };
      }
    }
  }
  const last = plan.weeks.length;
  return {
    nextMonday: weekStartDate(plan, last, breaks),
    nextWeek: last,
  };
}

/**
 * Map a calendar date to plan position.
 * startDate is Monday of week 1.
 * dayIndex 0–4 = Mon–Fri; Sat/Sun = weekend.
 * Breaks occupy calendar days but do not consume week numbers.
 */
export function resolveToday(
  plan: Plan,
  now: Date = new Date(),
  breaks: PlanBreak[] = DEFAULT_BREAKS,
): TodayInfo {
  const start = parseLocalDate(plan.startDate);
  const today = parseLocalDate(formatLocalDate(now));
  const todayIso = formatLocalDate(today);
  const end = parseLocalDate(planEndDate(plan, breaks));

  if (today < start) {
    return { kind: "before", startDate: plan.startDate };
  }

  const br = findBreakOnDate(todayIso, breaks);
  if (br) {
    const startDate = br.startDate;
    const endDate = formatLocalDate(
      addDays(parseLocalDate(br.startDate), br.days - 1),
    );
    const returnDate = formatLocalDate(
      addDays(parseLocalDate(br.startDate), br.days),
    );
    return {
      kind: "break",
      label: br.label,
      startDate,
      endDate,
      returnDate,
      returnWeek: br.beforeWeek,
    };
  }

  if (today > end) {
    return { kind: "after", endDate: formatLocalDate(end) };
  }

  for (let week = 1; week <= plan.weeks.length; week++) {
    const monday = parseLocalDate(weekStartDate(plan, week, breaks));
    const sunday = addDays(monday, 6);
    if (today < monday || today > sunday) continue;

    const weekday = Math.floor((today.getTime() - monday.getTime()) / MS_DAY);
    if (weekday >= 5) {
      const next = nextTrainingMonday(plan, addDays(today, 1), breaks);
      return {
        kind: "weekend",
        nextMonday: next.nextMonday,
        nextWeek: next.nextWeek,
        nextDayIndex: 0,
      };
    }

    const day = getDayFromPlan(plan, week, weekday);
    if (!day) {
      const next = nextTrainingMonday(plan, today, breaks);
      return {
        kind: "weekend",
        nextMonday: next.nextMonday,
        nextWeek: next.nextWeek,
        nextDayIndex: 0,
      };
    }

    return {
      kind: "training",
      week,
      dayIndex: weekday,
      day,
      date: todayIso,
    };
  }

  return { kind: "after", endDate: formatLocalDate(end) };
}

export function dayProgress(
  plannedSetCount: number,
  doneCount: number,
): { done: number; total: number } {
  return { done: doneCount, total: Math.max(plannedSetCount, doneCount) };
}

export function formatDayMonth(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)}.${m}`;
}
