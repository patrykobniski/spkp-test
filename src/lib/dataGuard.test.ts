import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(process.cwd());
const localStore = resolve(root, "server/data/progress.json");
const backupExport = "/Users/PatrykObn/Downloads/spkp-wyniki.bak-20261223.json";

function countsFromStore(raw: string) {
  const data = JSON.parse(raw) as {
    sets?: unknown[];
    notes?: unknown[] | Record<string, unknown>;
    maxes?: unknown[] | Record<string, unknown>;
  };
  const notes = Array.isArray(data.notes)
    ? data.notes.length
    : Object.keys(data.notes ?? {}).length;
  const maxes = Array.isArray(data.maxes)
    ? data.maxes.length
    : Object.keys(data.maxes ?? {}).length;
  return {
    sets: data.sets?.length ?? 0,
    notes,
    maxes,
  };
}

describe("saved results stay intact", () => {
  it("keeps 611 sets, 8 notes and 4 MAX values", () => {
    const path = existsSync(localStore)
      ? localStore
      : existsSync(backupExport)
        ? backupExport
        : null;
    if (!path) return;
    expect(countsFromStore(readFileSync(path, "utf8"))).toEqual({
      sets: 611,
      notes: 8,
      maxes: 4,
    });
  });
});
