import { useState } from "react";
import type { DisplayExercise, MaxValues, PlanOverride, SetLog } from "../types";
import {
  maxFamily,
  maxKey,
  parseMaxSeed,
  parseRepsNumber,
  plannedRepsPrefill,
  plannedWeightPrefill,
  resolveGoal,
} from "../lib/resolveGoal";
import { setsForExercise, type PreviousWeekHistory } from "../lib/progress";
import { MobileField } from "./MobileField";

type Props = {
  week: number;
  dayIndex: number;
  exercise: DisplayExercise;
  logs: SetLog[];
  maxes: MaxValues;
  previousWeek: PreviousWeekHistory | null;
  weightPlaceholder: number | null;
  onChangeSet: (set: SetLog & { max_key?: string; max_value?: number; max_source?: string }) => void;
  onDeleteSet: (setIndex: number) => void;
  onSetDone: () => void;
  onSaveOverride: (override: PlanOverride) => void;
  onRestorePlan: () => void;
};

function emptySet(
  week: number,
  dayIndex: number,
  exercise: DisplayExercise,
  setIndex: number,
  isExtra: boolean,
): SetLog {
  return {
    week,
    day_index: dayIndex,
    exercise_order: exercise.order,
    set_index: setIndex,
    is_extra: isExtra ? 1 : 0,
    done: 0,
    reps: null,
    weight_kg: null,
    result_text: null,
  };
}

export function ExerciseCard({
  week,
  dayIndex,
  exercise,
  logs,
  maxes,
  previousWeek,
  weightPlaceholder,
  onChangeSet,
  onDeleteSet,
  onSetDone,
  onSaveOverride,
  onRestorePlan,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draftSets, setDraftSets] = useState(exercise.plannedSets.join("\n"));
  const [draftHint, setDraftHint] = useState(exercise.extraHint ?? "");
  const [draftBadge, setDraftBadge] = useState(exercise.badge ?? "");
  const existing = setsForExercise(logs, week, dayIndex, exercise.order);
  const plannedCount = exercise.singleResult ? 1 : exercise.plannedSets.length;
  const maxSetIndex = Math.max(
    plannedCount - 1,
    ...existing.map((s) => s.set_index),
    -1,
  );
  const indices = Array.from({ length: maxSetIndex + 1 }, (_, i) => i);

  function getRow(setIndex: number): SetLog {
    return (
      existing.find((s) => s.set_index === setIndex) ??
      emptySet(week, dayIndex, exercise, setIndex, setIndex >= plannedCount)
    );
  }

  function defaultsFor(setIndex: number) {
    const planned = exercise.plannedSets[setIndex];
    const family = maxFamily(exercise.name);
    const resolved = planned
      ? resolveGoal(planned, family, maxes)
      : { display: "Dodatkowa seria", needsMax: false, primaryNumber: null, letter: null };
    const repsPrefill = plannedRepsPrefill(planned, resolved);
    const weightPrefill = plannedWeightPrefill(planned);
    return { planned, family, resolved, repsPrefill, weightPrefill };
  }

  function patch(setIndex: number, partial: Partial<SetLog>, triggerTimer = false) {
    const base = getRow(setIndex);
    const { planned, family, repsPrefill, weightPrefill } = defaultsFor(setIndex);
    const next = { ...base, ...partial };

    // Przy odhaczeniu bez edycji — zapisz domyślne powtórzenia / kg z planu
    if (next.done === 1) {
      if (next.reps == null && repsPrefill) next.reps = repsPrefill;
      if (
        exercise.hasWeight &&
        next.weight_kg == null &&
        weightPrefill != null
      ) {
        next.weight_kg = weightPrefill;
      }
    }

    const seed = parseMaxSeed(planned ?? "");
    let extra: { max_key?: string; max_value?: number; max_source?: string } = {};
    if (seed && family && next.done === 1) {
      const val = parseRepsNumber(next.reps) ?? parseRepsNumber(next.result_text);
      if (val != null) {
        extra = {
          max_key: maxKey(seed.letter, family),
          max_value: val,
          max_source: `w${week}-d${dayIndex}-ex${exercise.order}`,
        };
      }
    }
    onChangeSet({ ...next, ...extra });
    if (triggerTimer && next.done === 1) onSetDone();
  }

  function markAllDone() {
    for (const i of indices) {
      const row = getRow(i);
      if (row.done !== 1) patch(i, { done: 1 });
    }
  }

  return (
    <article className={`ex-card${exercise.pendingRun ? " pending-run" : ""}`}>
      <div className="ex-head">
        <h3 className="ex-title">{exercise.name}</h3>
      </div>
      {exercise.badge && <div className="ex-badge">{exercise.badge}</div>}
      {exercise.sessionNote && (
        <p className="session-note">{exercise.sessionNote}</p>
      )}
      {previousWeek && (
        <details className="prev-week">
          <summary className="prev-week-summary">
            Poprzedni tydzień · {previousWeek.summary.replace(/^Tydz\.\s*\d+:\s*/, "")}
          </summary>
          <ul className="prev-week-list">
            {previousWeek.sets.map((s) => (
              <li key={s.setIndex} className={s.done ? "done" : ""}>
                <span className="prev-week-mark" aria-hidden>
                  {s.done ? "✓" : "○"}
                </span>
                <span>
                  Seria {s.setIndex + 1}
                  {s.isExtra ? " (extra)" : ""}
                  {": "}
                  {s.resultText
                    ? s.resultText
                    : [
                        s.reps?.trim() || "—",
                        s.weightKg != null ? `${s.weightKg} kg` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {exercise.videos.length > 0 && (
        <div className="video-links">
          {exercise.videos.map((v) => (
            <a key={v.url} href={v.url} target="_blank" rel="noreferrer" aria-label={`Film: ${v.label}`}>
              ▶ {v.label}
            </a>
          ))}
        </div>
      )}
      {(exercise.hints.length > 0 || exercise.extraHint) && (
        <ul className="hints">
          {exercise.hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
          {exercise.extraHint && <li>{exercise.extraHint}</li>}
        </ul>
      )}
      {exercise.pendingRun && exercise.trainerPlan && (
        <p className="trainer-plan">
          plan trenera: {exercise.trainerPlan.join(" · ")}
        </p>
      )}
      <div className="goal-edit-bar">
        <button
          type="button"
          className="ghost"
          onClick={() => {
            setDraftSets(exercise.plannedSets.join("\n"));
            setDraftHint(exercise.extraHint ?? "");
            setDraftBadge(exercise.badge ?? "");
            setEditing((v) => !v);
          }}
        >
          Zmień cel
        </button>
        {exercise.hasOverride && (
          <button type="button" className="ghost" onClick={onRestorePlan}>
            Przywróć plan
          </button>
        )}
      </div>
      {editing && (
        <div className="goal-edit">
          <label>
            Cele serii (jedna linia = jedna seria)
            <textarea
              className="mobile-input"
              rows={Math.max(3, exercise.plannedSets.length)}
              value={draftSets}
              onChange={(e) => setDraftSets(e.target.value)}
            />
          </label>
          <label>
            Wskazówka
            <input
              className="mobile-input"
              value={draftHint}
              onChange={(e) => setDraftHint(e.target.value)}
            />
          </label>
          <label>
            Plakietka
            <input
              className="mobile-input"
              value={draftBadge}
              onChange={(e) => setDraftBadge(e.target.value)}
            />
          </label>
          <div className="ex-actions">
            <button type="button" onClick={() => setEditing(false)}>
              Anuluj
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                const planned_sets = draftSets
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (planned_sets.length === 0) return;
                onSaveOverride({
                  week,
                  day_index: dayIndex,
                  exercise_order: exercise.order,
                  planned_sets,
                  hint: draftHint.trim() || null,
                  badge: draftBadge.trim() || null,
                  name: exercise.hasOverride ? exercise.name : null,
                });
                setEditing(false);
              }}
            >
              Zapisz cel
            </button>
          </div>
        </div>
      )}

      {indices.map((setIndex) => {
        const row = getRow(setIndex);
        const { resolved, repsPrefill, weightPrefill } = defaultsFor(setIndex);
        const isExtra = setIndex >= plannedCount;
        const repsValue = row.reps ?? repsPrefill;
        const kgValue =
          row.weight_kg != null
            ? String(row.weight_kg)
            : weightPrefill != null
              ? String(weightPrefill)
              : "";
        const kgPlaceholder =
          weightPlaceholder != null ? String(weightPlaceholder) : undefined;

        return (
          <div key={setIndex} className={`set-row${row.done ? " done" : ""}`}>
            <button
              type="button"
              className="check"
              role="checkbox"
              aria-checked={row.done === 1}
              aria-label={`Seria ${setIndex + 1} zrobione`}
              onClick={() => patch(setIndex, { done: row.done === 1 ? 0 : 1 }, row.done !== 1)}
            >
              {row.done === 1 ? "✓" : ""}
            </button>
            <div>
              <div className={`goal${exercise.pendingRun ? " goal-muted" : ""}`}>
                Cel:{" "}
                {resolved.display}
                {resolved.needsMax && (
                  <div className="goal-hint">wpisz MAX, żeby policzyć</div>
                )}
              </div>
              {exercise.singleResult ? (
                <div className="fields single">
                  <MobileField
                    label="wynik"
                    value={row.result_text ?? ""}
                    inputMode="text"
                    onCommit={(v) => patch(setIndex, { result_text: v })}
                  />
                </div>
              ) : (
                <div className={`fields${exercise.hasWeight ? "" : " single"}`}>
                  <MobileField
                    label="powtórzenia"
                    value={repsValue}
                    inputMode="text"
                    enterKeyHint={exercise.hasWeight ? "next" : "done"}
                    onCommit={(v) => patch(setIndex, { reps: v })}
                  />
                  {exercise.hasWeight && (
                    <MobileField
                      label="kg"
                      value={kgValue}
                      inputMode="decimal"
                      placeholder={kgValue ? undefined : kgPlaceholder}
                      onCommit={(raw) => {
                        const v = raw.trim().replace(",", ".");
                        if (v === "" || v === ".") {
                          patch(setIndex, { weight_kg: null });
                          return;
                        }
                        const n = Number(v);
                        patch(setIndex, {
                          weight_kg: Number.isFinite(n) ? n : null,
                        });
                      }}
                    />
                  )}
                </div>
              )}
              {isExtra && (
                <div className="row-actions">
                  <button
                    type="button"
                    aria-label="Usuń dodatkową serię"
                    onClick={() => onDeleteSet(setIndex)}
                  >
                    ✕ usuń
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      <div className="ex-actions">
        {!exercise.singleResult && (
          <button
            type="button"
            onClick={() => {
              const nextIndex = maxSetIndex + 1;
              onChangeSet(
                emptySet(week, dayIndex, exercise, nextIndex, true),
              );
            }}
          >
            + seria
          </button>
        )}
        <button type="button" className="primary" onClick={markAllDone}>
          Wszystkie ✓
        </button>
      </div>
    </article>
  );
}
