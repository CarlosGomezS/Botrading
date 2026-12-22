// #636 · dos podios (clásico y con trailing); el bot sigue al n.º 1 del que elijas en Ajustes; el primero es el que más gana (antes del examen)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio } = await import("./hl-mundo.mjs");
const LAB = await import("../runner/caza-lab.mjs");
const PROD = { o: { n: 40, t: 3.2, pf: 1.5, ret: 0.12, dd: 0.12 }, c2: { ret: 0.05 }, is: { dd: 0.12 } };
const A = { k: "clasico", n: "clásico", g: { a: 0, b: null, f: "sin filtro", h: 24, sl: 0.08 }, cuar: { ok: true }, ...PROD }, B = { k: "trail", n: "con trailing", g: { a: 0, b: null, f: "sin filtro", h: 0, sl: 0, tr: 3 }, cuar: { ok: true }, ...PROD };
const elige = async (motor) => { const W = mundo({ lab: { aprobadas: [B, A], criptos: ["BTC", "ETH"] }, quiere: [] }); W.ctl.motor = motor; conecta(W); HL.deps.metodo = null; let k = "ninguno"; const S0 = HL.deps.senales;
  HL.deps.senales = async (M0) => ((k = M0 && M0.x ? M0.x.k : "ninguno"), { quiere: [] }); try { await silencio(() => HL.ronda()); } finally { HL.deps.senales = S0; } return k; };

test("#636 · el bot sigue al n.º 1 del podio con trailing o a la tendencia; el clásico ya no existe (#713)", async () => {
  assert.equal(await elige("podio"), "trail", "#713 · quien tuviera puesto el clásico sigue al de trailing");
  assert.equal(await elige("trailing"), "trail", "el de trailing solo coge los de trailing");
  assert.equal(await elige("tendencia"), HL.TEND.k);
  assert.equal(HL.validaCtl({ motor: "trailing" }).motor, "trailing"); assert.equal(HL.esTrM(B.g), true); assert.equal(HL.esTrM(A.g), false); assert.equal(HL.esTrM({ eq: [A.g, B.g] }), true);
});

test("#636 · sin ningún aprobado con trailing, el modo trailing no abre nada (ni «casi» ni inventos)", async () => {
  const W = mundo({ lab: { aprobadas: [A], casi: [{ ...B, a: { ret: 1 }, b: { ret: 0.5, n: 60, pf: 2, dd: 0.1 }, o: { ret: 0.2, n: 40, pf: 2 } }], criptos: ["BTC"] }, quiere: [{ c: "BTC", dir: 1 }] }); W.ctl.motor = "trailing"; W.ctl.esp = true; conecta(W); HL.deps.metodo = null;
  await silencio(() => HL.ronda()); assert.equal(W.ordenes.filter((o) => !o.reduce && !o.stop).length, 0);
});

test("#636 · laboratorio: cualquier familia puede llevar trailing, dos podios y orden por rentabilidad", () => {
  assert.equal(LAB.esTr({ tr: 2 }), true); assert.equal(LAB.esTr({ h: 24 }), false);
  const s = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(s, /if \(rndL\(\) < \(soloTrailing\(\) \? 1 : 0\.3\)\) g\.tr = TRS\[/); assert.match(s, /else if \(g && TRS\.includes\(g\.tr\)\) \{ g\.h = 0; g\.sl = 0; \}/);
  assert.match(s, /podioTr: podioDiverso\(mem\.aprobadas\.filter\(\(x\) => esTr\(x\.g\)\), 3\)/); assert.match(s, /sort\(\(a, b\) => Math\.round\(\(\+b\.calmar \|\| 0\) \* 1000\)/);   /* #643 · ahora por Calmar (súper-examen) */
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(h, /🐢 Podio con trailing/); assert.match(h, /mb\("trailing","🐢 Podio trailing"/);
});
