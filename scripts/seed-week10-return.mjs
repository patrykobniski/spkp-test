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
const RUN_BADGE = "Po przerwie";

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
const monday9 = w9.days.find((d) => d.dayIndex === 0);
const monday10 = w10.days.find((d) => d.dayIndex === 0);
const byMonday = new Map(monday9.exercises.map((e) => [e.order, e]));
for (const ex10 of monday10.exercises) {
  if (ex10.order === 8 || ex10.order === 9) continue;
  const ex9 = byMonday.get(ex10.order);
  if (!ex9) continue;
  overrides.push({
    week: 10,
    day_index: 0,
    exercise_order: ex10.order,
    planned_sets: alignSets(ex9.plannedSets, ex10.plannedSets.length),
    hint: RETURN_HINT,
    badge: RETURN_BADGE,
  });
}

const tuesday9 = w9.days.find((d) => d.dayIndex === 1);
const tuesday10 = w10.days.find((d) => d.dayIndex === 1);
const byTuesday = new Map(tuesday9.exercises.map((e) => [e.order, e]));
for (const ex10 of tuesday10.exercises) {
  const ex9 = byTuesday.get(ex10.order);
  if (!ex9) continue;
  overrides.push({
    week: 10,
    day_index: 1,
    exercise_order: ex10.order,
    planned_sets: alignSets(ex9.plannedSets, ex10.plannedSets.length),
    hint: null,
    badge: null,
  });
}

const pull9 = monday9.exercises.find((e) => e.order === 9);
overrides.push({
  week: 10,
  day_index: 1,
  exercise_order: 9,
  planned_sets: [...pull9.plannedSets],
  hint: RETURN_HINT,
  badge: RETURN_BADGE,
});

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

const runGoals = {
  10: {
    tue: "35–40 min spokojnego biegu",
    thu: "6 x 3 min szybko / 2 min truchtu",
    tueHint:
      "Pierwszy bieg po przerwie zacznij od 30 min i wydłużaj, jeśli idzie lekko",
    thuHint: "Pierwsze interwały na luzie",
  },
  11: { tue: "40 min spokojnego biegu", thu: "4 x 4 min szybko / 2 min truchtu" },
  12: { tue: "30 min spokojnego biegu", thu: "Test 12-minutowy" },
};

for (const w of [10, 11, 12]) {
  const g = runGoals[w];
  overrides.push({
    week: w,
    day_index: 1,
    exercise_order: 8,
    planned_sets: [g.tue],
    hint: g.tueHint ?? null,
    badge: RUN_BADGE,
  });
  overrides.push({
    week: w,
    day_index: 3,
    exercise_order: w === 12 ? 1 : 7,
    planned_sets: [g.thu],
    hint: g.thuHint ?? null,
    badge: RUN_BADGE,
  });
}

const thuSwim = week(12)
  .days.find((d) => d.dayIndex === 3)
  .exercises.find((e) => e.order === 1);
overrides.push({
  week: 12,
  day_index: 1,
  exercise_order: 1,
  planned_sets: [...thuSwim.plannedSets],
  hint: null,
  badge: null,
});

const jumpSets = {
  10: ["18 powt. na nogę", "18 powt. na nogę", "18 powt. na nogę", "18 powt. na nogę"],
  11: ["10 powt. na nogę", "10 powt. na nogę", "10 powt. na nogę", "10 powt. na nogę", "10 powt. na nogę"],
  12: ["12 powt. na nogę", "12 powt. na nogę", "12 powt. na nogę", "12 powt. na nogę", "12 powt. na nogę"],
};
for (const w of [10, 11, 12]) {
  overrides.push({
    week: w,
    day_index: 2,
    exercise_order: 72,
    planned_sets: jumpSets[w],
    hint: null,
    badge: null,
    name: "7. Wyskok jednonóż z boxa / ławki",
  });
}

const seedPath = path.join(root, "api", "plan-overrides-seed.json");
fs.writeFileSync(seedPath, JSON.stringify(overrides, null, 2) + "\n", "utf8");
console.log(`Wrote ${overrides.length} overrides to ${seedPath}`);
