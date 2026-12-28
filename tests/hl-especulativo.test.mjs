// v1.0 · 🎲 modo especulativo de Hyperliquid (26/11/2026): sin método aprobado, sigue a la vez a los 3 mejores «casi aprobados»
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import fs from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, abiertas, silencio } = await import("./hl-mundo.mjs");
const { decrypt } = await import("../runner/real-cfg.mjs");

const casi = (n, ret, extra = {}) => ({ g: { a: 1, b: 2, f: "sin filtro", h: 24, sl: 0.03, n }, n, a: { ret: 0.5 }, b: { ret, n: 60, pf: 1.6, dd: 0.1 }, o: { ret: ret / 2, n: 30, pf: 1.5 }, ...extra });   // #581 · con su examen oculto

test("elige hasta 3 casi aprobados de IDEAS distintas, los que más ganaron en la parte oculta", () => {
  const L = [casi("Idea A + confirma X", 0.2), casi("Idea A + confirma Y", 0.25), casi("Idea B", 0.15), casi("Idea C", 0.1), casi("Idea D", 0.3)];
  const E = HL.eligeEspeculativos(L);
  assert.deepEqual(E.map((x) => x.n), ["Idea D", "Idea A + confirma Y", "Idea B"]);
  assert.ok(E.every((x) => x.k.startsWith("esp:") && x.esp === 1));
});
test("descarta los que perdieron en la parte oculta, con pocas operaciones o con caídas enormes", () => {
  const E = HL.eligeEspeculativos([casi("Pierde", -0.1), casi("Pocas", 0.3, { b: { ret: 0.3, n: 10, pf: 2, dd: 0.1 } }), casi("Caída", 0.3, { b: { ret: 0.3, n: 60, pf: 2, dd: 0.5 } }), casi("Bien", 0.12)]);
  assert.deepEqual(E.map((x) => x.n), ["Bien"]);
});
test("ajuste esp: se guarda solo si es sí/no; por defecto apagado", () => {
  assert.equal(HL.validaCtl({}).esp, false);
  assert.equal(HL.validaCtl({ esp: true }).esp, true);
  assert.equal(HL.validaCtl({ esp: "sí" }, { ...HL.CTL0, esp: true }).esp, true);
  assert.equal(HL.ctlCompleto({ estado: "on", uso: 100, plazas: 0, freno: 0.5, puesto: 1, esp: true }), true);
});
test("cada posición abierta guarda la duración y el stop del método que dio SU señal", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1, g: { h: 12, sl: 0.03 }, k: "esp:a" }, { c: "ETH", dir: 1, g: { h: 72, sl: 0 }, k: "esp:b" }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.equal(abiertas(W).length, 2);
  const S = JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));
  assert.equal(S.pm.BTC.h, 12); assert.equal(S.pm.BTC.sl, 0.03); assert.equal(S.pm.BTC.k, "esp:a");
  assert.equal(S.pm.ETH.h, 72); assert.equal(S.pm.ETH.k, "esp:b");
});
test("app: #780 · sin botón del modo especulativo (no hacía nada con trailing); el sí/no se sigue leyendo bien", async () => {
  const H = (await import("node:fs")).readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(H, /ch\("esp",/); assert.match(H, /key==="esp"\|\|key==="recarga"\?v==="true"/);
});
test("app: el laboratorio enseña los 3 del modo especulativo (Hyperliquid) con la misma elección que el bot", async () => {
  const H = (await import("node:fs")).readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /🎲 Modo especulativo \(Hyperliquid\)/);
  assert.match(H, /\+x\.b\.ret>0\.08&&\+x\.b\.n>=40&&\+x\.b\.pf>=1\.3&&\+x\.b\.dd<0\.3/);
  assert.match(H, /Hay un método aprobado en el podio: el dinero real sigue a ese/);
});
test("#514 · si un casi usa una receta de IA que ya no existe, el bot elige el siguiente (siempre 3 que se puedan calcular)", async () => {
  const { eligeEspeculativos, iaUsable } = await import("../runner/hl-real.mjs");
  const mk = (n, ret, g) => ({ n, g, a: { ret: 1 }, b: { ret, n: 50, pf: 1.5, dd: 0.1 }, o: { ret: ret / 2, n: 30, pf: 1.5 } });
  const casi = [mk("A + x", 0.5, { a: 1, ia: "viejo" }), mk("B + y", 0.4, { a: 2 }), mk("C + z", 0.3, { a: 3, iab: "ia_ok" }), mk("D + w", 0.2, { a: 4 })];
  assert.deepEqual(eligeEspeculativos(casi, 3, iaUsable([{ id: "ia_ok" }])).map((x) => x.n[0]), ["B", "C", "D"]);
  assert.deepEqual(eligeEspeculativos(casi, 3).map((x) => x.n[0]), ["A", "B", "C"], "sin filtro, como antes");
  const H = (await import("node:fs")).readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(H, /pod=\[\];tipo="nada"/, "#632 · en la app el podio ya solo enseña aprobados (decisión del usuario): los «casi» no se eligen ahí");
});

test("#520 · 🔄 el bot solo usa «casi» del laboratorio examinadas con datos de los últimos 3 días (antes usaba la cifra del día en que se encontraron)", async () => {
  const HL = await import("../runner/hl-real.mjs"), ahora = Date.now(), dia = 864e5;
  const c = (n, extra) => ({ n: n + " · x", g: { a: n.length, h: 24, sl: 0 }, a: { ret: 0.5 }, b: { ret: 0.3, n: 60, pf: 2, dd: 0.1 }, o: { ret: 0.15, n: 30, pf: 1.5 }, ...extra });
  const L = [c("Vieja", { v: 466 }), c("Caducada", { v: 466, tb: new Date(ahora - 4 * dia).toISOString() }), c("Fresca", { v: 466, tb: new Date(ahora - dia).toISOString() }), c("Invento", { inv: 1 })];
  assert.deepEqual(HL.eligeEspeculativos(L).map((x) => x.n.split(" ")[0]), ["Fresca", "Invento"]);
  const lab = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(lab, /«Casi» reexaminadas con los datos de hoy/); assert.match(lab, /Object\.assign\(x, \{ g: g2, nota: r\.nota, .*is: .*a: r\.a, b: r\.b, t: r\.t, o: r\.o, tb: new Date\(\)\.toISOString\(\) \}\)/);
});

test("#540 · cada posición guarda el NOMBRE del método que la abrió (la app lo enseña aunque el método salga luego del laboratorio)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1, g: { h: 12, sl: 0.03 }, k: "esp:a", n: "Bollinger ruptura + confirma Arbitraje contra BTC · sin filtro" }] }); conecta(W);
  await silencio(() => HL.ronda());
  const S = JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));
  assert.equal(S.pm.BTC.n, "Bollinger ruptura + confirma Arbitraje contra BTC");
  const H = (await import("node:fs")).readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(H, /q\.n\?esc\(nomM\(q\.n\)\):"método que ya no está en el laboratorio"/);
});

test("#543 · podio que no salta: los que ya estaban siguen mientras valgan; uno nuevo solo entra si supera al peor en más de 3 puntos", () => {
  const c = (n, ret) => ({ n: n + " · x", g: { a: n }, a: { ret: 0.5 }, b: { ret, n: 60, pf: 2, dd: 0.1 }, o: { ret: ret / 2, n: 30, pf: 1.5 } }), id = (n) => "esp:" + JSON.stringify({ a: n });
  const nom = (L) => L.map((x) => x.n.split(" ")[0]);
  assert.deepEqual(nom(HL.eligeEspeculativos([c("A", 0.32), c("B", 0.30), c("C", 0.29), c("E", 0.31)], 3, undefined, [id("A"), id("B"), id("C")])), ["A", "B", "C"], "E (0,31) no supera a C (0,29) por 3 puntos: no entra");
  assert.deepEqual(nom(HL.eligeEspeculativos([c("A", 0.32), c("B", 0.30), c("C", 0.29), c("D", 0.40)], 3, undefined, [id("A"), id("B"), id("C")])), ["D", "A", "B"], "D supera claramente al peor: entra y sale C");
  assert.deepEqual(nom(HL.eligeEspeculativos([c("A", 0.32), c("B", 0.05), c("C", 0.29), c("E", 0.31)], 3, undefined, [id("A"), id("B"), id("C")])), ["A", "E", "C"], "B deja de valer: su hueco lo ocupa el mejor de los nuevos");
  assert.deepEqual(nom(HL.eligeEspeculativos([c("A", 0.32), c("B", 0.30), c("C", 0.29), c("E", 0.31)], 3)), ["A", "E", "B"], "sin historia: los que más ganan, como antes");
  const src = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(src, /\(prev && prev\.espK\) \|\| \[\]/); assert.match(src, /espK: M0 && M0\.xs/);
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(H, /pod=\[\];tipo="nada"/);   /* #632 · el podio de la app solo con aprobados; el bot sigue eligiendo sus «casi» sin saltos (arriba) */
});
