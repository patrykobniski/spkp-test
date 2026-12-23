import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "server", "data");
fs.mkdirSync(dataDir, { recursive: true });
const storePath = path.join(dataDir, "progress.json");
const seedPath = path.join(root, "api", "plan-overrides-seed.json");

const DEFAULT_BREAKS = [
  {
    beforeWeek: 10,
    startDate: "2026-12-21",
    days: 7,
    label: "Przerwa świąteczna",
  },
];

const PASSWORD = process.env.SPKP_PASSWORD || "spkp";
const sessions = new Map();
const SESSION_DAYS = 90;
const loginAttempts = new Map();

function loadSeedOverrides() {
  if (!fs.existsSync(seedPath)) return [];
  try {
    const rows = JSON.parse(fs.readFileSync(seedPath, "utf8"));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function overrideKey(o) {
  return `${o.week}:${o.day_index}:${o.exercise_order}`;
}

function ensureMeta(store) {
  let changed = false;
  if (!Array.isArray(store.overrides)) {
    store.overrides = [];
    changed = true;
  }
  if (!store.meta || typeof store.meta !== "object") {
    store.meta = {};
    changed = true;
  }
  if (store.meta.seed_breaks !== "1") {
    if (!Array.isArray(store.breaks) || store.breaks.length === 0) {
      store.breaks = DEFAULT_BREAKS.map((b) => ({ ...b }));
    }
    store.meta.seed_breaks = "1";
    changed = true;
  }
  if (store.meta.seed_week10_return !== "1") {
    const have = new Set(store.overrides.map(overrideKey));
    for (const row of loadSeedOverrides()) {
      if (!have.has(overrideKey(row))) {
        store.overrides.push({
          week: row.week,
          day_index: row.day_index,
          exercise_order: row.exercise_order,
          planned_sets: row.planned_sets,
          hint: row.hint ?? null,
          badge: row.badge ?? null,
          updated_at: new Date().toISOString(),
        });
      }
    }
    store.meta.seed_week10_return = "1";
    changed = true;
  }
  if (store.meta.seed_layout_v2 !== "1") {
    if (fs.existsSync(storePath)) {
      const bak = `${storePath}.bak-przed-ukladem`;
      if (!fs.existsSync(bak)) fs.copyFileSync(storePath, bak);
    }
    store.overrides = (store.overrides || []).filter(
      (o) => !(o.week === 10 && o.day_index === 0 && (o.exercise_order === 8 || o.exercise_order === 9)),
    );
    const byKey = new Map(store.overrides.map((o) => [overrideKey(o), o]));
    for (const row of loadSeedOverrides()) {
      byKey.set(overrideKey(row), {
        week: row.week,
        day_index: row.day_index,
        exercise_order: row.exercise_order,
        planned_sets: row.planned_sets,
        hint: row.hint ?? null,
        badge: row.badge ?? null,
        updated_at: new Date().toISOString(),
      });
    }
    store.overrides = [...byKey.values()];
    store.meta.seed_layout_v2 = "1";
    changed = true;
  }
  if (store.meta.seed_jump_7b !== "1") {
    if (fs.existsSync(storePath)) {
      const bak = `${storePath}.bak-przed-plan-a`;
      if (!fs.existsSync(bak)) fs.copyFileSync(storePath, bak);
    }
    const byKey = new Map((store.overrides || []).map((o) => [overrideKey(o), o]));
    for (const row of loadSeedOverrides()) {
      if (!(row.week >= 10 && row.week <= 12 && row.day_index === 2 && row.exercise_order === 72)) {
        continue;
      }
      const prev = byKey.get(overrideKey(row));
      byKey.set(overrideKey(row), {
        week: row.week,
        day_index: row.day_index,
        exercise_order: row.exercise_order,
        planned_sets: row.planned_sets,
        hint: row.hint ?? null,
        badge: row.badge ?? null,
        name: row.name ?? prev?.name ?? null,
        updated_at: new Date().toISOString(),
      });
    }
    store.overrides = [...byKey.values()];
    store.meta.seed_jump_7b = "1";
    changed = true;
  }
  return changed;
}

function loadStore() {
  let store;
  if (!fs.existsSync(storePath)) {
    store = { sets: [], notes: {}, maxes: {}, overrides: [], breaks: [] };
  } else {
    store = JSON.parse(fs.readFileSync(storePath, "utf8"));
  }
  if (ensureMeta(store)) saveStore(store);
  return store;
}

function saveStore(store) {
  fs.writeFileSync(storePath, JSON.stringify(store, null, 2), "utf8");
}

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve(null);
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function getCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (!k) continue;
    out[k] = decodeURIComponent(rest.join("="));
  }
  return out;
}

function setSessionCookie(res, token) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  res.setHeader(
    "Set-Cookie",
    `spkp_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`,
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    "Set-Cookie",
    "spkp_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
  );
}

function requestToken(req) {
  const cookies = getCookies(req);
  if (cookies.spkp_session) return cookies.spkp_session;
  const auth = req.headers.authorization || "";
  const m = auth.match(/^Bearer\s+(\S+)/i);
  return m ? m[1] : "";
}

function requireAuth(req, res) {
  const token = requestToken(req);
  if (!token || !sessions.has(token)) {
    json(res, 401, { error: "unauthorized" });
    return false;
  }
  if (Date.now() > sessions.get(token)) {
    sessions.delete(token);
    json(res, 401, { error: "unauthorized" });
    return false;
  }
  const method = req.method || "GET";
  if (["POST", "PUT", "DELETE", "PATCH"].includes(method)) {
    if (req.headers["x-requested-with"] !== "dziennik-spkp") {
      json(res, 403, { error: "forbidden" });
      return false;
    }
  }
  return true;
}

function clientIp(req) {
  return req.socket.remoteAddress || "local";
}

function rateLimitLogin(ip) {
  const now = Date.now();
  const row = loginAttempts.get(ip);
  if (!row || now - row.windowStart > 15 * 60 * 1000) {
    loginAttempts.set(ip, { count: 1, windowStart: now });
    return true;
  }
  if (row.count >= 20) return false;
  row.count += 1;
  return true;
}

function setKey(s) {
  return `${s.week}:${s.day_index}:${s.exercise_order}:${s.set_index}`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const pathname = url.pathname.replace(/\/+$/, "") || "/";

  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "http://127.0.0.1:5173",
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Headers": "Content-Type, X-Requested-With, Authorization",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      });
      res.end();
      return;
    }

    if (pathname === "/api/login" && req.method === "POST") {
      const ip = clientIp(req);
      if (!rateLimitLogin(ip)) {
        json(res, 429, { error: "too_many_attempts" });
        return;
      }
      const body = await readBody(req);
      if (!body?.password || String(body.password).trim() !== PASSWORD) {
        json(res, 401, { error: "invalid_password" });
        return;
      }
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      setSessionCookie(res, token);
      json(res, 200, { ok: true, token });
      return;
    }

    if (pathname === "/api/logout" && req.method === "POST") {
      const cookies = getCookies(req);
      const auth = req.headers.authorization || "";
      const bearer = auth.match(/^Bearer\s+(\S+)/i)?.[1];
      const token = cookies.spkp_session || bearer;
      if (token) sessions.delete(token);
      clearSessionCookie(res);
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/me" && req.method === "GET") {
      if (!requireAuth(req, res)) return;
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/progress" && req.method === "GET") {
      if (!requireAuth(req, res)) return;
      const week = Number(url.searchParams.get("week") || "0");
      const store = loadStore();
      const sets = store.sets
        .filter((s) => s.week === week)
        .sort(
          (a, b) =>
            a.day_index - b.day_index ||
            a.exercise_order - b.exercise_order ||
            a.set_index - b.set_index,
        );
      const note = store.notes[String(week)]
        ? { week, text: store.notes[String(week)].text, updated_at: store.notes[String(week)].updated_at }
        : null;
      json(res, 200, {
        sets,
        note,
        maxes: store.maxes || {},
        overrides: store.overrides || [],
        breaks: store.breaks || DEFAULT_BREAKS,
      });
      return;
    }

    if (pathname === "/api/override" && req.method === "PUT") {
      if (!requireAuth(req, res)) return;
      const body = await readBody(req);
      const store = loadStore();
      const prev = (store.overrides || []).find((o) => overrideKey(o) === overrideKey(body));
      const next = {
        week: Number(body.week),
        day_index: Number(body.day_index),
        exercise_order: Number(body.exercise_order),
        planned_sets: Array.isArray(body.planned_sets) ? body.planned_sets : [],
        hint: body.hint ?? null,
        badge: body.badge ?? null,
        name: Object.prototype.hasOwnProperty.call(body, "name")
          ? body.name ?? null
          : prev?.name ?? null,
        updated_at: new Date().toISOString(),
      };
      if (next.planned_sets.length === 0) {
        json(res, 400, { error: "planned_sets_required" });
        return;
      }
      store.overrides = (store.overrides || []).filter(
        (o) => overrideKey(o) !== overrideKey(next),
      );
      store.overrides.push(next);
      saveStore(store);
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/override" && req.method === "DELETE") {
      if (!requireAuth(req, res)) return;
      const body = await readBody(req);
      const store = loadStore();
      const k = overrideKey(body);
      store.overrides = (store.overrides || []).filter((o) => overrideKey(o) !== k);
      saveStore(store);
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/breaks" && req.method === "PUT") {
      if (!requireAuth(req, res)) return;
      const body = await readBody(req);
      if (!Array.isArray(body?.breaks)) {
        json(res, 400, { error: "breaks_required" });
        return;
      }
      const store = loadStore();
      store.breaks = body.breaks.map((b) => ({
        beforeWeek: Number(b.beforeWeek),
        startDate: String(b.startDate || ""),
        days: Number(b.days),
        label: String(b.label || ""),
      }));
      saveStore(store);
      json(res, 200, { ok: true, breaks: store.breaks });
      return;
    }

    if (pathname === "/api/set" && req.method === "PUT") {
      if (!requireAuth(req, res)) return;
      const body = await readBody(req);
      const store = loadStore();
      const now = new Date().toISOString();
      const next = {
        week: body.week,
        day_index: body.day_index,
        exercise_order: body.exercise_order,
        set_index: body.set_index,
        is_extra: body.is_extra ? 1 : 0,
        done: body.done ? 1 : 0,
        reps: body.reps ?? null,
        weight_kg: body.weight_kg ?? null,
        result_text: body.result_text ?? null,
        updated_at: now,
      };
      const k = setKey(next);
      store.sets = store.sets.filter((s) => setKey(s) !== k);
      store.sets.push(next);
      if (body.max_key && body.max_value != null) {
        store.maxes = store.maxes || {};
        store.maxes[body.max_key] = Number(body.max_value);
      }
      saveStore(store);
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/set" && req.method === "DELETE") {
      if (!requireAuth(req, res)) return;
      const body = await readBody(req);
      const store = loadStore();
      const k = setKey(body);
      store.sets = store.sets.filter((s) => setKey(s) !== k);
      saveStore(store);
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/note" && req.method === "PUT") {
      if (!requireAuth(req, res)) return;
      const body = await readBody(req);
      const store = loadStore();
      store.notes[String(body.week)] = {
        text: body.text ?? "",
        updated_at: new Date().toISOString(),
      };
      saveStore(store);
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/export" && req.method === "GET") {
      if (!requireAuth(req, res)) return;
      const format = url.searchParams.get("format") || "json";
      const store = loadStore();
      if (format === "csv") {
        const lines = [
          "week,day_index,exercise_order,set_index,is_extra,done,reps,weight_kg,result_text,updated_at",
        ];
        for (const s of store.sets) {
          lines.push(
            [
              s.week,
              s.day_index,
              s.exercise_order,
              s.set_index,
              s.is_extra,
              s.done,
              JSON.stringify(s.reps ?? ""),
              s.weight_kg ?? "",
              JSON.stringify(s.result_text ?? ""),
              s.updated_at,
            ].join(","),
          );
        }
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="spkp-export.csv"',
        });
        res.end(lines.join("\n"));
        return;
      }
      json(res, 200, {
        sets: store.sets,
        notes: Object.entries(store.notes).map(([week, n]) => ({
          week: Number(week),
          ...n,
        })),
        maxes: store.maxes,
        overrides: store.overrides || [],
        breaks: store.breaks || [],
      });
      return;
    }

    json(res, 404, { error: "not_found" });
  } catch (err) {
    console.error(err);
    json(res, 500, { error: "server_error" });
  }
});

const PORT = 8787;
server.listen(PORT, "127.0.0.1", () => {
  console.log(`SPKP API http://127.0.0.1:${PORT} (hasło lokalne: ${PASSWORD})`);
});
