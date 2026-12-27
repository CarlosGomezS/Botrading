// #628 · 🐢 las familias lentas se examinan YA (semillas al principio de la ronda), con el mismo examen de siempre
import test from "node:test";
import assert from "node:assert/strict";
process.env.LAB_INICIAR = "1"; process.env.CAZA_SEMILLA = "7"; delete process.env.GITHUB_TOKEN; delete process.env.TELEGRAM_TOKEN; delete process.env.CAZA_N;
const { mundo } = await import("./r6/hl-mercados.mjs");
const LAB = await import("../runner/caza-lab.mjs");
const _st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 5), ...a);
const { senales, TRS } = await import("../runner/caza-hl2.mjs");
test("#628 · en la primera ronda se examinan las semillas lentas (familias lentas × trailing 2/3/4) y primero", { timeout: 1800000 }, async () => {
  const nSem = senales({}).filter((x) => x.lenta).length * TRS.length;
  const W = mundo("tendencia_regimenes", 3); globalThis.fetch = W.fetch; LAB.deps.fetch = W.fetch; LAB.deps.espera = async () => {}; LAB.deps.muertas = async () => ({ v: 1, c: {} });
  const l = console.log, logs = []; console.log = (...a) => logs.push(a.join(" ")); let A; try { A = await LAB.lab((...a) => logs.push(a.join(" "))); } finally { console.log = l; }
  const F = A.__registro.filas, sem = F.slice(0, nSem);
  assert.ok(sem.every((x) => /sale por trailing de [234] ATR o por giro/.test(x.n) && x.f === "sin filtro"), "las primeras son las semillas lentas");
  assert.equal(new Set(sem.map((x) => x.n)).size, nSem, "todas las semillas lentas, distintas");
  assert.ok(logs.some((t) => new RegExp(`${nSem} semillas de tendencia lenta`).test(t)));
});
