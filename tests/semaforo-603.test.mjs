// #603 · 🚦⚡ aviso rápido (rebote de 7 días) y 📜 historia de 3 años sin huecos por falta de páginas
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, abiertas, silencio } = await import("./hl-mundo.mjs");
const CH = await import("../runner/caza-hl.mjs");
const H = 3600e3, cs = (W) => abiertas(W).map((x) => x.c).sort();
const serie = (v30, v7, v1) => ({ M: { BTC: { C: Float64Array.from({ length: 800 }, (_, i) => (i <= 79 ? v30 : i < 631 ? v30 : i < 799 ? v7 : v1)) } } });   // n=800: hace 30 d → i=79; hace 7 d → i=631

test("rebote: Bitcoin −20 % en 30 días pero +9 % en 7 → humor «bajista» (no cambia) y rebote → no abre cortos", () => {
  const S = HL.semaforo(serie(100, 73.4, 80)); assert.equal(S.r, "bajista"); assert.equal(S.rebote, true); assert.ok(S.c7 > 0.08); assert.equal(HL.sinCortos(S), true);
  const S2 = HL.semaforo(serie(100, 75, 80)); assert.equal(S2.rebote, false, "+6,7 % en 7 días no es rebote"); assert.equal(HL.sinCortos(S2), false);
  assert.equal(HL.aptoMercado({ rg: {} }, S), true, "«apto para este mercado» sigue mirando el humor de 30 días");
});

test("sin vela real de hace 7 días → «sin datos» (por prudencia, sin cortos)", () => {
  const D = serie(100, 75, 80); const R = new Uint8Array(800).fill(1); for (let i = 627; i <= 635; i++) R[i] = 0; D.M.BTC.R = R;
  assert.equal(HL.semaforo(D).r, "sindatos");
});

test("en la ronda: con rebote no abre cortos (los largos sí) y lo guarda para la app", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: -1 }, { c: "ETH", dir: 1 }] }); conecta(W); W.sem = { c30: -0.2, r: "bajista", c7: 0.09, rebote: true };
  await silencio(() => HL.ronda()); assert.deepEqual(cs(W), ["ETH"]);
  const W2 = mundo({ quiere: [{ c: "BTC", dir: -1 }] }); conecta(W2); W2.sem = { c30: -0.2, r: "bajista", c7: 0.02, rebote: false }; await silencio(() => HL.ronda()); assert.deepEqual(cs(W2), ["BTC"]);
  assert.match(readFileSync(new URL("../index.html", import.meta.url), "utf8"), /⚡ Rebote<\/b>: Bitcoin ha subido más de un 8 % en 7 días/);
});

test("📜 historia de 3 años: se piden TODAS las páginas que hacen falta (antes, 200 de OKX y 40 de financiación = 833 días)", async () => {
  const fin = Date.UTC(2026, 11, 15), desde = fin - 1100 * 864e5;
  assert.ok(CH.paginasVelas(desde, fin) * 100 * H >= fin - desde, "velas"); assert.ok(CH.paginasFin(desde, fin) * 500 * H >= fin - desde, "financiación");
  assert.equal(CH.paginasVelas(fin - 540 * 864e5, fin), 200, "el laboratorio (540 días) igual que antes"); assert.equal(CH.paginasFin(fin - 540 * 864e5, fin), 40);
  const f0 = CH.deps.fetch, e0 = CH.deps.espera; CH.deps.espera = async () => {};
  CH.deps.fetch = async (u, i) => { const b = JSON.parse(i.body); const t0 = +b.startTime; const r = []; for (let k = 0; k < 500 && t0 + k * H < fin; k++) r.push({ time: t0 + k * H, fundingRate: "0.0001" }); return { ok: true, status: 200, json: async () => r, text: async () => JSON.stringify(r) }; };
  try { const f = new Map(); await CH.financiacion("BTC", desde, fin, f); assert.ok(Math.max(...f.keys()) >= fin - 2 * H, "llega hasta el final"); }
  finally { CH.deps.fetch = f0; CH.deps.espera = e0; }
});
