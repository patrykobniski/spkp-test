import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const plan = JSON.parse(
  fs.readFileSync(path.join(root, "data", "plan-spkp.json"), "utf8"),
);

const RETURN_HINT =
  "Zostaw 1–2 powtórzenia zapasu, bez dochodzenia do załamania";
const RETURN_BADGE = "Powrót: lżej";
const BENCH_HINT =
  "Zacznij od 70–72,5 kg, jeśli sztanga idzie szybko, dojdź do 75 kg";

function alignSets(source, targetLen) {
  if (source.length === targetLen) return [...source];
  if (source.length > targetLen) return source.slice(0, targetLen);
  const out = [...source];
  const pad = source[source.length - 1] ?? "";
  while (out.length < targetLen) out.push(pad);
  return out;
}

function week(n) {
  return plan.weeks.find((w) => w.week === n);
}

const overrides = [];
const w9 = week(9);
const w10 = week(10);
for (const dayIndex of [0, 1]) {
  const d9 = w9.days.find((d) => d.dayIndex === dayIndex);
  const d10 = w10.days.find((d) => d.dayIndex === dayIndex);
  const byOrder = new Map(d9.exercises.map((e) => [e.order, e]));
  for (const ex10 of d10.exercises) {
    const ex9 = byOrder.get(ex10.order);
    if (!ex9) continue;
    overrides.push({
      week: 10,
      day_index: dayIndex,
      exercise_order: ex10.order,
      planned_sets: alignSets(ex9.plannedSets, ex10.plannedSets.length),
      hint: RETURN_HINT,
      badge: RETURN_BADGE,
    });
  }
}

const bench = w10.days
  .find((d) => d.dayIndex === 2)
  .exercises.find((e) => e.order === 2);
overrides.push({
  week: 10,
  day_index: 2,
  exercise_order: 2,
  planned_sets: [...bench.plannedSets],
  hint: BENCH_HINT,
  badge: null,
});

const seedPath = path.join(root, "api", "plan-overrides-seed.json");
fs.writeFileSync(seedPath, JSON.stringify(overrides, null, 2) + "\n", "utf8");
console.log(`Wrote ${overrides.length} overrides to ${seedPath}`);

const storePath = path.join(root, "server", "data", "progress.json");
if (fs.existsSync(storePath)) {
  const store = JSON.parse(fs.readFileSync(storePath, "utf8"));
  store.overrides = Array.isArray(store.overrides) ? store.overrides : [];
  const have = new Set(
    store.overrides.map((o) => `${o.week}:${o.day_index}:${o.exercise_order}`),
  );
  let added = 0;
  for (const row of overrides) {
    const k = `${row.week}:${row.day_index}:${row.exercise_order}`;
    if (!have.has(k)) {
      store.overrides.push({ ...row, updated_at: new Date().toISOString() });
      added += 1;
    }
  }
  fs.writeFileSync(storePath, JSON.stringify(store, null, 2), "utf8");
  console.log(`Local store: added ${added} missing overrides (existing kept).`);
}
