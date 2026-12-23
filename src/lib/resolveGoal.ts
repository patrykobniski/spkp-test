import type { Exercise, MaxValues } from "../types";

/** Detect exercise family for M/N/O keys. */
export function maxFamily(exerciseName: string): "pompki" | "podciaganie" | null {
  const n = exerciseName.toLowerCase();
  if (n.includes("pompk")) return "pompki";
  if (n.includes("podciąganie") || n.includes("podciaganie")) return "podciaganie";
  return null;
}

export function maxKey(letter: "M" | "N" | "O", family: "pompki" | "podciaganie"): string {
  return `${family}_${letter}`;
}

/** Is this planned set a MAX seed that stores M/N/O? */
export function parseMaxSeed(planned: string): { letter: "M" | "N" | "O" } | null {
  const t = planned.trim();
  if (/^MAX\s+w\b/i.test(t)) return null;
  // Tygodnie 16/20/24: test pompek zapisuje N, z którego liczą się kolejne cele.
  if (/^MAX\s+pompek\b/i.test(t)) return { letter: "N" };
  const m = t.match(/^MAX(?:\s*\(([MNOPQR])\))?$/i);
  if (!m) return null;
  if (m[1]) {
    const raw = m[1].toUpperCase();
    // Sesje P/Q/R w opcji A nadpisują N (hint: „N = Twój max z sesji P/Q”).
    if (raw === "P" || raw === "Q" || raw === "R") return { letter: "N" };
    return { letter: raw as "M" | "N" | "O" };
  }
  // Bare "MAX" — pull-up session 14 → M
  return { letter: "M" };
}

export type ResolvedGoal = {
  display: string;
  primaryNumber: number | null;
  needsMax: boolean;
  letter: "M" | "N" | "O" | null;
};

/**
 * Resolve goals like "M−4", "M−7+2", "M-1 +5x", "N+1+5x", "M".
 * Shows e.g. "M−4 = 13". Leaves plain targets unchanged.
 */
export function resolveGoal(
  planned: string,
  family: "pompki" | "podciaganie" | null,
  maxes: MaxValues,
): ResolvedGoal {
  const seed = parseMaxSeed(planned);
  if (seed) {
    return {
      display: planned,
      primaryNumber: null,
      needsMax: false,
      letter: seed.letter,
    };
  }

  if (!family) {
    return { display: planned, primaryNumber: null, needsMax: false, letter: null };
  }

  const trimmed = planned.trim();
  // M / N / O as training variable at start
  const head = trimmed.match(/^([MNO])(?=$|[\s+−–—-])/);
  if (!head) {
    return { display: planned, primaryNumber: null, needsMax: false, letter: null };
  }

  const letter = head[1] as "M" | "N" | "O";
  let rest = trimmed.slice(1);

  // First ±N is arithmetic unless followed by "x" (e.g. "+5x" is a literal suffix).
  let valueDelta: { op: "+" | "-"; n: number } | null = null;
  const arith = rest.match(/^\s*([+−–—-])\s*(\d+)(?![xX\d])/);
  if (arith) {
    const op: "+" | "-" = arith[1] === "+" ? "+" : "-";
    valueDelta = { op, n: Number(arith[2]) };
    rest = rest.slice(arith[0].length);
  }

  const suffix = rest; // e.g. "+2", " +5x", "+5x", ""

  const key = maxKey(letter, family);
  const base = maxes[key];
  if (base == null || Number.isNaN(Number(base))) {
    return {
      display: planned,
      primaryNumber: null,
      needsMax: true,
      letter,
    };
  }

  let value = Number(base);
  if (valueDelta) {
    value = valueDelta.op === "-" ? value - valueDelta.n : value + valueDelta.n;
  }

  const suffixPart = suffix.trimStart();
  const keepSpace = suffix.startsWith(" ") && suffixPart.length > 0;
  const eq = suffixPart
    ? `${value}${keepSpace ? " " : ""}${suffixPart}`
    : String(value);

  return {
    display: `${planned} = ${eq}`.replace(/\s+/g, " ").trim(),
    primaryNumber: value,
    needsMax: false,
    letter,
  };
}

export function resolveExerciseGoals(
  exercise: Exercise,
  maxes: MaxValues,
): ResolvedGoal[] {
  const family = maxFamily(exercise.name);
  return exercise.plannedSets.map((s) => resolveGoal(s, family, maxes));
}

export function parseRepsNumber(raw: string | null | undefined): number | null {
  if (raw == null || raw.trim() === "") return null;
  const m = raw.replace(",", ".").match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return Math.round(Number(m[1]));
}

/**
 * Wartość startowa pola „powtórzenia” z celu planu.
 * Użytkownik może ją zmienić (np. 12 → 10), jeśli zrobił mniej.
 */
export function plannedRepsPrefill(
  planned: string | undefined,
  resolved: ResolvedGoal,
): string {
  if (!planned) return "";
  if (parseMaxSeed(planned)) return "";
  if (resolved.needsMax) return "";

  if (resolved.primaryNumber != null) {
    const m = resolved.display.match(/=\s*(.+)$/);
    return m ? m[1].trim() : String(resolved.primaryNumber);
  }

  const t = planned.trim();

  let m = t.match(/^(\d+)\s*powt/i);
  if (m) return m[1];

  m = t.match(/^(\d+)\s*[×xX]\s*[\d.,]+\s*kg/i);
  if (m) return m[1];

  m = t.match(/^(\d+\+\d+)$/);
  if (m) return m[1];

  m = t.match(/^(\d+x(?:\+\d+x)?)$/i);
  if (m) return m[1];

  m = t.match(/^(\d+)$/);
  if (m) return m[1];

  m = t.match(/^(\d+)\s*s\b/i);
  if (m) return m[1];

  // Złożone cele (np. „3a 30 s…”) — cały tekst jako start do edycji
  return t;
}

/** Ciężar z celu typu „5 × 47,5 kg”, jeśli jest w planie. */
export function plannedWeightPrefill(planned: string | undefined): number | null {
  if (!planned) return null;
  const m =
    planned.match(/[×xX]\s*([\d.,]+)\s*kg/i) ||
    planned.match(/([\d.,]+)\s*kg\b/i);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
