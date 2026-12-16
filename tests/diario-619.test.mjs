// #619 · ✍️ dos procesos guardando el diario A LA VEZ: ninguno borra las líneas del otro (antes, «git push -f» y gana el último)
import test from "node:test"; import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process"; import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os"; import path from "node:path";
const ROOT = new URL("..", import.meta.url).pathname;
const { decrypt } = await import("../runner/real-cfg.mjs");
const E = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", REAL_VIEW_PASS: "clave-de-prueba", GITHUB_TOKEN: "x", GITHUB_REPOSITORY: "a/b" };
const corre = (cwd, log) => new Promise((ok, ko) => { const p = spawn(process.execPath, [path.join(ROOT, "runner/diario.mjs"), "terminal-prueba"], { cwd, env: { ...E, DIARIO_LOG: log } }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", (c) => (c ? ko(new Error(o)) : ok(o))); });
test("dos diarios a la vez: se guardan las líneas de los dos", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "dia-")), origin = path.join(base, "o.git"); execSync(`git init -q --bare "${origin}"`, { env: E }); E.DIARIO_GIT = "file://" + origin;
  const ws = [1, 2, 3].map((i) => { const w = path.join(base, "w" + i); execSync(`git init -q "${w}"`, { env: E }); const log = path.join(base, `l${i}.jsonl`); writeFileSync(log, JSON.stringify([Date.now() + i * 1000, "línea del proceso " + i]) + "\n"); return [w, log]; });
  const salidas = await Promise.all(ws.map(([w, log]) => corre(w, log)));
  for (const s of salidas) assert.match(s, /líneas nuevas guardadas/, s);
  const j = JSON.parse(execSync(`git --git-dir="${origin}" show terminal-prueba:terminal.json`, { env: E }).toString()), l = JSON.parse(await decrypt(j, "clave-de-prueba")).l;
  assert.deepEqual(l.map((x) => x[1]).sort(), ["línea del proceso 1", "línea del proceso 2", "línea del proceso 3"]);
  assert.equal(execSync(`git --git-dir="${origin}" rev-list --count terminal-prueba`, { env: E }).toString().trim(), "1", "sigue siendo un solo commit (no crece la historia)");
  assert.doesNotMatch(readFileSync(path.join(ROOT, "runner/diario.mjs"), "utf8"), /push -q -f /);
});
test("la ronda de respaldo de cada hora también deja su diario; y la de cada 15 min no oculta sus fallos", () => {
  const y = readFileSync(path.join(ROOT, ".github/workflows/hl-real.yml"), "utf8"); assert.match(y, /DIARIO_LOG: \/tmp\/diario\.jsonl/); assert.match(y, /node runner\/diario\.mjs terminal-cripto-tg/);
  const m = readFileSync(path.join(ROOT, ".github/workflows/meme.yml"), "utf8"); assert.doesNotMatch(m, /wait "\$hlP" 2>\/dev\/null \|\| true/); assert.match(m, /echo \$\? > \/tmp\/hl\.rc/); assert.match(m, /exit 1/);
});
