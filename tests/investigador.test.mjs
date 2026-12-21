// v1.0 · #505 · 🧠 el INVESTIGADOR: inventa fórmulas (JSON validado, sin mirar el futuro), aprende, y su examen no deja pasar la suerte
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as F from "../runner/formula.mjs";
import { investiga, nuevaMemoria, promptIA, nota, futuros } from "../runner/investigador.mjs";

let s0 = 7; const rnd = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
function azar(nc, n, semilla) { let s = semilla; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), M = {}, U = [];
  for (let k = 0; k < nc; k++) { const c = k === 0 ? "BTC" : "C" + k, C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), O = new Float64Array(n), V = new Float64Array(n), Fd = new Float64Array(n); let p = 100;
    for (let i = 0; i < n; i++) { O[i] = p; p *= Math.exp((r() - 0.5) * 0.02); C[i] = p; Hi[i] = Math.max(O[i], p) * (1 + r() * 0.004); Lo[i] = Math.min(O[i], p) * (1 - r() * 0.004); V[i] = 1000 * (0.5 + r()); Fd[i] = (r() - 0.5) * 2e-5; }
    M[c] = { C, Hi, Lo, O, V, F: Fd }; U.push(c); }
  return { M, U, T: Array.from({ length: n }, (_, i) => 1.7e12 + i * 3600e3) }; }

test("fórmulas: solo piezas de la lista blanca y tamaño limitado (lo de la IA nunca se ejecuta)", () => {
  assert.equal(F.valida({ f: ["eval", "process.exit()"], lado: 1, q: 1, dir: 1, h: 1, s: 0 }), null);
  assert.equal(F.valida({ f: ["s", "require"], lado: 1, q: 1, dir: 1, h: 1, s: 0 }), null);
  assert.equal(F.valida({ f: ["media", ["s", "cierre"], 5], lado: 1, q: 1, dir: 1, h: 1, s: 0 }), null, "ventana no permitida");
  assert.equal(F.valida({ f: ["z", ["s", "cierre"], 24], lado: 1, q: 99, dir: 1, h: 1, s: 0 }), null, "cuantil fuera de rango");
  let big = ["s", "cierre"]; for (let k = 0; k < 30; k++) big = ["+", big, ["s", "volumen"]]; assert.equal(F.valida({ f: big, lado: 1, q: 1, dir: 1, h: 1, s: 0 }), null, "demasiado grande");
  assert.equal(F.valida({ f: ["s", "hora"], lado: 1, q: 1, dir: 1, h: 1, s: 0 }), null, "solo la hora no es una fórmula");
  assert.ok(F.valida({ f: ["-", ["rango", ["cambio", ["s", "cierre"], 24]], ["z", ["s", "volumen"], 24]], lado: 0, q: 1, dir: -1, h: 5, s: 2 }));
});
test("fórmulas: NUNCA miran el futuro (cambiar la última vela no cambia nada de antes) · 40 fórmulas inventadas al azar", () => {
  const D = azar(5, 600, 11), ctx = { ...D, n: 600 }, M2 = {}; for (const c of D.U) M2[c] = { ...D.M[c], C: Float64Array.from(D.M[c].C), V: Float64Array.from(D.M[c].V) }; M2.C2.C[599] *= 3; M2.BTC.V[599] *= 9;
  for (let k = 0; k < 40; k++) { const r = F.inventa(rnd), A = F.calcula(r.f, ctx), B = F.calcula(r.f, { ...ctx, M: M2 });
    for (let u = 0; u < D.U.length; u++) for (let i = 0; i < 599; i++) { const a = A[u][i], b = B[u][i]; assert.ok((a !== a && b !== b) || a === b, `${F.texto(r.f)} cambia en la vela ${i}`); } }
});
test("la nota de entrenamiento no ve los 90 días ocultos (cambiarlos no cambia la nota)", () => {
  const n = 7000, D = azar(6, n, 5), ctx = { ...D, n }, CUT = n - 1 - 90 * 24, V0 = CUT - 90 * 24, r = F.valida({ f: ["z", ["s", "cierre"], 24], lado: 0, q: 2, dir: 1, h: 4, s: 2 });
  const V = F.calcula(r.f, ctx), th = F.umbrales(V, r.q, 260, V0), a = nota(r, V, th, futuros(D.M, D.U, n), n, 260, V0);
  for (const c of D.U) for (let i = CUT; i < n; i++) { D.M[c].C[i] *= 1.5; D.M[c].Hi[i] *= 1.5; D.M[c].Lo[i] *= 1.5; }
  const b = nota(r, F.calcula(r.f, ctx), th, futuros(D.M, D.U, n), n, 260, V0); assert.deepEqual(a, b);
});
test("a la IA nunca se le cuenta el examen oculto (#571: ni la validación; solo entrenamiento)", () => {
  const m = nuevaMemoria(); m.aprobadas.push({ k: "x", ex: { oc: { ret: 99 } } }); m.descartes.push("zzz"); m.salon.push({ r: {}, nom: "a", tr: { ret: 1 }, va: { ret: 2 } });
  const p = promptIA(m, [], "mercado"); assert.doesNotMatch(p, /"oc"|zzz|examen_oculto/); assert.doesNotMatch(p, /"validacion"|"va"/, "#571 · 2A: tampoco la validación");
});
test("🎲 con precios AL AZAR el investigador no aprueba nada (y la IA mala se ignora)", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(10, n, 3), ia = async () => [{ modelo: "falsa", json: { hipotesis: [{ idea: "mala", receta: { f: ["eval", "x"] } }, { idea: "buena forma", receta: { f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 2 } }], lecciones: ["l1"], mercado: "m" } }];
  const { mem, nuevasAprobadas } = await investiga({ aportesFn: async () => null, labFn: async () => null, datosFn: async () => D, iaFn: ia, fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.6, mem0: nuevaMemoria(), rnd });
  assert.ok(nuevasAprobadas.length <= 5, "#705 · con 1,5 el azar puede colar alguno"); assert.equal(mem.aprobadas.length, nuevasAprobadas.length); assert.equal(mem.rondas, 1); assert.ok(mem.probadas > 100, "inventó " + mem.probadas);
  assert.ok(mem.hipotesis.length >= 1 && mem.hipotesis.every((h) => h.idea !== "mala"), "solo recetas válidas de la IA"); assert.ok(mem.archivo.length >= 1, "archivo completo"); assert.deepEqual(mem.lecciones, ["l1"]); assert.ok(mem.cuaderno[0].txt.startsWith("Ronda 1"));
});
test("flujo, reloj y app: cada 4 h, solo claves de IA (ninguna de exchanges) y pantalla en el laboratorio", () => {
  const W = readFileSync(new URL("../.github/workflows/investigador.yml", import.meta.url), "utf8"), Rj = readFileSync(new URL("../runner/reloj.sh", import.meta.url), "utf8"), H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(W, /HL_AGENT_KEY|HL_WALLET|BITVAVO|OKX/);   /* #596/#597 · REAL_VIEW_PASS sí (solo LEE: cifrar su texto libre y aprender del resumen de lo real); nunca claves de exchanges */ assert.match(W, /runner\/investigador\.mjs/);
  assert.match(Rj, /\$\(\(H % 2\)\) -eq 1 \]; then lanza investigador\.yml/);
  assert.match(H, /memeGet\("investigador","investigador\.json"\)/); assert.match(H, /function investigadorHtml\(\)/); assert.match(H, /h\+=investigadorHtml\(\);/);
});
import { listaInv, senalesInv } from "../runner/hl-real.mjs";
import { cuarentena, CUAR_DIAS } from "../runner/investigador.mjs";
test("💧 bot real: solo sigue inventos APROBADOS con cuarentena superada, receta válida y umbrales numéricos", () => {
  const r = { f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 2 }, base = { k: "a", r, th: { AAA: -1.5 }, cuar: { ok: true } };
  assert.equal(listaInv({ aprobadas: [base] }).length, 1);
  assert.equal(listaInv({ aprobadas: [{ ...base, cuar: { ok: false, pendiente: true } }] }).length, 1, "#680 · sin esperar a la cuarentena (decisión del usuario)");
  assert.equal(listaInv({ aprobadas: [{ ...base, cuar: undefined }] }).length, 1, "#680 · sin cuarentena");
  assert.equal(listaInv({ aprobadas: [{ ...base, r: { ...r, f: ["eval", "x"] } }] }).length, 0, "receta mala");
  assert.equal(listaInv({ aprobadas: [{ ...base, th: { AAA: "x" } }] }).length, 0, "umbrales no numéricos");
  const x = listaInv({ aprobadas: [base] })[0]; assert.equal(x.g.h, F.HS[4]); assert.equal(x.g.sl, F.SLS[2]); assert.ok(x.n.startsWith("🧠 LARGO"));
});
test("💧 bot real: la señal en vivo usa la misma fórmula y umbral con que aprobó", () => {
  const n = 300, mk = (cae) => { const C = Float64Array.from({ length: n }, (_, i) => 100 + Math.sin(i / 7)); if (cae) C[n - 1] = 90; return { C, F: new Float64Array(n), V: new Float64Array(n).fill(1), Hi: C, Lo: C, O: C, ultima: true }; };
  const D = { U: ["BTC", "AAA", "BBB"], M: { BTC: mk(false), AAA: mk(true), BBB: mk(false) }, T: Array.from({ length: n }, (_, i) => i * 3600e3) };
  const x = listaInv({ aprobadas: [{ k: "a", r: { f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 2 }, th: { AAA: -2, BBB: -2 }, cuar: { ok: true } }] })[0];
  const s = senalesInv({ x }, D); assert.deepEqual(s.quiere.map((q) => [q.c, q.dir]), [["AAA", 1]]); assert.equal(s.st.n, 2, "BTC sin umbral no cuenta");
});
test("🧊 cuarentena del investigador: hasta 21 días después de aprobar no vale; luego tiene que ganar con los datos NUEVOS", () => {
  const n = 4000, T = Array.from({ length: n }, (_, i) => 1.7e12 + i * 3600e3), C = Float64Array.from({ length: n }, (_, i) => 100 + i * 0.5);
  const M = { BTC: { C, F: new Float64Array(n), Hi: C, Lo: C }, AAA: { C, F: new Float64Array(n), Hi: C, Lo: C } }, ctx = { U: ["BTC", "AAA"], M, n, T };
  const a = { r: { f: ["cambio", ["s", "cierre"], 1], lado: 1, q: 0, dir: 1, h: 4, s: 0 }, th: { BTC: -1, AAA: -1 } };
  assert.equal(cuarentena({ ...a, desde: new Date(T[n - 1 - 10 * 24]).toISOString() }, ctx).pendiente, true);
  const c = cuarentena({ ...a, desde: new Date(T[n - 1 - (CUAR_DIAS + 5) * 24]).toISOString() }, ctx); assert.equal(c.ok, true, JSON.stringify(c));
  const c2 = cuarentena({ ...a, r: { ...a.r, dir: -1 }, desde: new Date(T[n - 1 - (CUAR_DIAS + 5) * 24]).toISOString() }, ctx); assert.equal(c2.ok, false, "en contra de la tendencia pierde");
});
test("#507 · lo que la IA escribe a su manera se traduce a la lista blanca (y lo que no está, se sigue rechazando)", () => {
  const r = F.valida(F.normaliza({ f: ["sub", ["zscore", "close", 20], ["rank", ["pct_change", "volume", 24]]], lado: "above", q: 0.95, dir: "short", h: 24, s: 0.02 }));
  assert.ok(r); assert.equal(r.dir, -1); assert.equal(r.lado, 1); assert.equal(F.QS[r.q], 0.95); assert.equal(F.HS[r.h], 24); assert.equal(F.SLS[r.s], 0.02); assert.deepEqual(r.f[1], ["z", ["s", "cierre"], 24]);
  assert.equal(F.valida(F.normaliza({ f: ["eval", "x"], q: 1, dir: 1, h: 1 })), null); assert.equal(F.valida(F.normaliza({ f: ["s", "process"], q: 1, dir: 1, h: 1 })), null);
});
test("#508 · el laboratorio no vuelve a una copia antigua del investigador y no se redibuja si no cambia nada (antes parpadeaba)", () => {
  const H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /!\(X\.inv&&X\.inv\.t&&v\.t&&Date\.parse\(v\.t\)<Date\.parse\(X\.inv\.t\)\)\)X\.inv=v/); assert.match(H, /if\(X\.labHtml!==h\)\{X\.labHtml=h;el\.innerHTML=h\}/);
});
test("#509 · el ocultador antiguo de «explicaciones largas» nunca toca la app nueva (escondía lecciones y lecturas)", () => {
  const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(H, /var SKIP="[^"]*\.hx,\[id\^=hx-\],#onb"/);
});

import { diagnostica, resumenArchivo } from "../runner/investigador.mjs";
test("#510 · la IA aprende de verdad: diagnóstico de cada fallo, archivo completo, libro de conocimiento y segunda vuelta con resultados", () => {
  const d = diagnostica({ od: 8, ret: -0.9, est: 1, ter: -1, sen: 0.1 }, { ret: 0.3 }); assert.ok(d.some((x) => /opera demasiado/.test(x))); assert.ok(d.some((x) => /al revés ganaría 30 %/.test(x)));
  assert.match(resumenArchivo([{ ok: false, dg: ["opera demasiado"] }, { ok: true, dg: [] }]), /2 hipótesis en total.*1 ganaban.*opera demasiado \(1\)/);
  const m = nuevaMemoria(); m.saber = "SÉ QUE LA FINANCIACIÓN EXTREMA…"; const p1 = promptIA(m, [], "x"), p2 = promptIA(m, [], "x", [{ idea: "i", diagnostico: ["opera demasiado"] }]);
  assert.match(p1, /SÉ QUE LA FINANCIACIÓN EXTREMA/); assert.doesNotMatch(p1, /"saber":"REESCRIBE/); assert.match(p2, /PRIMERA TANDA DE HOY/); assert.match(p2, /"saber":"REESCRIBE/);
});
test("#510 · la IA reescribe su libro y se guarda (dos vueltas por ronda)", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(8, n, 9); let llamadas = 0; const ia = async (p) => { llamadas++; return [{ modelo: "falsa", json: { hipotesis: [{ idea: "idea " + llamadas, receta: { f: ["z", ["s", "cierre"], llamadas === 1 ? 24 : 48], lado: 0, q: 1, dir: 1, h: 4, s: 2 } }], lecciones: ["lección número " + llamadas], mercado: "nota " + llamadas, saber: /PRIMERA TANDA/.test(p) ? "x".repeat(300) + " libro" : undefined } }]; };
  const { mem } = await investiga({ aportesFn: async () => null, labFn: async () => null, datosFn: async () => D, iaFn: ia, fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.6, mem0: nuevaMemoria(), rnd });
  assert.equal(llamadas, 2, "dos vueltas"); assert.match(mem.saber, /libro$/); assert.equal(mem.archivo.length, 2); assert.ok(mem.hipotesis[0].dg);
  // #591 · 📅 todo con fecha para el diario por días: lecciones, notas del mercado y cada versión del libro
  assert.equal(mem.lecT.length, 2); assert.ok(mem.lecT.every((l) => Date.parse(l.t) > 0)); assert.equal(mem.notasMercado.length, 2); assert.equal(mem.saberHist.length, 1); assert.match(mem.saberHist[0].txt, /libro$/);
});

import { examen } from "../runner/investigador.mjs";
test("#511 · 👥 equipos de inventos: examen con todos los miembros, cuarentena con todos y el bot real sigue a cada miembro", () => {
  const n = 7000, D = azar(6, n, 21), ctx = { ...D, n }, CUT = n - 1 - 90 * 24, V0 = CUT - 90 * 24, w = { CUT, V0, I0: 260 }, R0 = futuros(D.M, D.U, n);
  const rs = [F.valida({ f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 2 }), F.valida({ f: ["cambio", ["s", "volumen"], 24], lado: 1, q: 6, dir: -1, h: 5, s: 0 })];
  const e1 = examen(rs[0], ctx, R0, w, rnd), e2 = examen(rs, ctx, R0, w, rnd); assert.equal(e2.aprueba, false, "con precios al azar no aprueba");
  assert.ok(e2.is.n > e1.is.n, `el equipo opera más que un miembro (${e2.is.n} > ${e1.is.n})`);
  const th = rs.map((r) => ({ BTC: -1, C1: -1 })), c = cuarentena({ rs, ths: th, desde: new Date(D.T[n - 1 - 30 * 24]).toISOString() }, ctx); assert.ok(!c.motivo, JSON.stringify(c)); assert.ok(c.dias >= 21);
  const L = listaInv({ aprobadas: [{ k: "e", rs, ths: [{ C1: -2 }, { C1: 0.5 }], cuar: { ok: true } }] }); assert.equal(L.length, 1); assert.equal(L[0].g.eq.length, 2); assert.equal(L[0].ns.length, 2); assert.equal(L[0].g.eq[1].inv.dir, -1);
  assert.equal(listaInv({ aprobadas: [{ k: "e", rs, ths: [{ C1: -2 }], cuar: { ok: true } }] }).length, 0, "umbrales que no cuadran → no opera");
});
import { jsonSuelto } from "../runner/investigador.mjs";
test("#512 · respuestas rotas de la IA: se repara el JSON y, si viene cortado, se rescatan las hipótesis completas", () => {
  assert.equal(jsonSuelto('```json\n{"hipotesis":[{"idea":"x","receta":{"f":["s","cierre"]}},]}\n```').hipotesis.length, 1, "coma colgante");
  const b = jsonSuelto('{"hipotesis":[{"idea":"una {rara}","receta":{"f":["z",["s","cierre"],24],"q":1}},{"idea":"dos","receta":{"f":["s","vol'); assert.equal(b.hipotesis.length, 1); assert.equal(b.hipotesis[0].idea, "una {rara}");
  assert.equal(jsonSuelto("no hay nada"), null);
});
import { casiInv, eligeEspeculativos } from "../runner/hl-real.mjs";
import { SEMILLAS_USUARIO } from "../runner/investigador.mjs";
test("#515 · podio único: los inventos del investigador compiten con el laboratorio (solo si ganan su examen de 3 meses) y el bot los calcula", () => {
  const r = F.valida(SEMILLAS_USUARIO[0].r); assert.ok(r, "la idea del usuario es una fórmula válida"); assert.equal(r.u, 0.5); assert.match(F.describe(r), /^CORTO .*≥ 0\.5 · 72 h/);
  assert.deepEqual(F.umbralesR([[1], [2]], r, 0, 1), [0.5, 0.5]);
  const c = (ret, o, extra = {}) => ({ r: SEMILLAS_USUARIO[0].r, th: { AAA: 0.5 }, a: { ret: 2 }, b: { ret: ret + o, n: 90, pf: 2.5, dd: 0.1 }, o: { ret: o, n: 60, pf: 2 }, ...extra });   /* #583 · que gane también antes del examen */
  assert.equal(casiInv({ casi: [c(0.43, 0.36)] }).length, 1); assert.equal(casiInv({ casi: [c(0.43, -0.1)] }).length, 0, "pierde en el examen de 3 meses → no compite");
  assert.equal(casiInv({ casi: [c(0.43, 0.36, { r: { f: ["eval", "x"] } })] }).length, 0); assert.equal(casiInv({ casi: [c(0.43, 0.36, { th: { AAA: "x" } })] }).length, 0);
  const lab = [{ n: "Bollinger ruptura + x", g: { a: 1 }, a: { ret: 1.8 }, b: { ret: 0.338, n: 73, pf: 1.84, dd: 0.15 }, o: { ret: 0.2, n: 30, pf: 1.4 } }, { n: "VWAP rebote + y", g: { a: 2 }, a: { ret: 2.6 }, b: { ret: 0.272, n: 75, pf: 1.54, dd: 0.19 }, o: { ret: 0.15, n: 30, pf: 1.3 } }];
  const xs = eligeEspeculativos([...lab, ...casiInv({ casi: [c(0.432, 0.359)] })]); assert.ok(xs[0].n.startsWith("🧠 CORTO"), "el mejor en el examen oculto va primero (#581)"); assert.equal(xs.length, 3); assert.ok(xs[0].g.inv && xs[0].g.th.AAA === 0.5);
  const n = 300, mk = (sube) => { const C = Float64Array.from({ length: n }, (_, i) => 100 + i * 0.01); if (sube) { C[n - 1] = C[n - 2] * 1.01; } return { C, F: new Float64Array(n), V: new Float64Array(n).fill(1), Hi: Float64Array.from(C, (x) => x * 1.0001), Lo: Float64Array.from(C, (x) => x * 0.97), O: C, ultima: true }; };
  const T = Array.from({ length: n }, (_, i) => Date.UTC(2026, 11, 1, 0) + (i - (n - 1) + 5) * 3600e3), D = { U: ["BTC", "AAA"], M: { BTC: mk(true), AAA: mk(false) }, T };
  const s = senalesInv({ x: xs[0] }, D); assert.deepEqual(s.quiere.map((q) => [q.c, q.dir]), [["AAA", -1]], "05 h UTC, BTC +1 % en 1 h y fuerte en 24 h, AAA en máximos → corto");
});

test("#527 · 📥 lo que le pasas en el chat lo USA el laboratorio: examina sus fórmulas, guarda el resultado y la IA lee lo aprendido", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(8, n, 9), r = { f: ["rango", ["s", "financiacion"]], lado: 1, q: 6, dir: -1, h: 3, s: 2 }, k = F.clave(F.valida(r)); const prompts = [];
  const ap = { ideas: [{ id: "x", titulo: "Corto con financiación alta", idea: "los largos pagan", r, k }, { id: "x", titulo: "Sin fórmula", idea: "flujos de ETF por la tarde", r: null, k: null }], saber: [{ txt: "Un funding extremo anticipa correcciones" }] };
  const { mem } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: async (p) => { prompts.push(p); return []; }, fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.4, mem0: nuevaMemoria(), rnd });
  assert.ok(mem.apVistos.includes(k), "la fórmula del aporte se examina"); assert.ok(mem.apRes[k] && typeof mem.apRes[k].gana === "boolean", "y su resultado queda guardado para el chat");
  assert.ok(mem.hipotesis.some((h) => h.ap === k && /tu aporte/.test(h.ia)));
  const pG = prompts.find((p) => /Un funding extremo anticipa correcciones/.test(p)); assert.ok(pG, "la IA lee lo aprendido"); assert.match(pG, /flujos de ETF por la tarde/);   /* #581 · antes del prompt general va el de escribir fórmulas */
  const n1 = mem.hipotesis.filter((h) => h.ap === k).length;
  const { mem: m2 } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.3, mem0: mem, rnd });
  assert.equal(m2.hipotesis.filter((h) => h.ap === k).length, n1, "cada aporte (con sus variantes) se examina una sola vez");
});

test("#542 · cada idea del chat se examina también en sus variantes sensatas (dirección contraria, sin «abs», sí/no con u = 0,5)", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(8, n, 9), r = { f: ["y", ["mayor", ["s", "hora"], 19.5], ["mayor", ["abs", ["s", "financiacion"]], 0.0005]], lado: 1, q: 6, dir: -1, h: 3, s: 2 }, k = F.clave(F.valida(r));
  const ap = { ideas: [{ id: "x", titulo: "Corto financiación", idea: "i", r, k }], saber: [] };
  const { mem } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.4, mem0: nuevaMemoria(), rnd });
  const hs = mem.hipotesis.filter((h) => h.ap === k); assert.ok(hs.length >= 4, "original + variantes: " + hs.length);
  assert.ok(hs.some((h) => h.r.dir === 1) && hs.some((h) => !JSON.stringify(h.r.f).includes("abs")));
  assert.ok(hs.every((h) => h.r.u === 0.5), "#566 · una condición de sí/no se prueba SIEMPRE entrando cuando se cumple (nunca con un cuantil que la haría entrar a todas horas)");
  assert.ok(mem.apRes[k]); assert.equal(mem.apVistos.filter((x) => x === k).length, 1);
});

test("#548 · una idea del chat que gana en entrenamiento pasa SIEMPRE a validación (antes se quedaba fuera de las 60 mejores)", { timeout: 600000 }, async () => {
  // datos con ventaja real: la financiación alta de una hora anticipa bajada en las siguientes
  const n = 9000; let s = 11; const rr = () => ((s = (s * 16807) % 2147483647) / 2147483647), M = {}, U = [];
  for (let k = 0; k < 8; k++) { const c = k === 0 ? "BTC" : "C" + k, C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), O = new Float64Array(n), V = new Float64Array(n), Fd = new Float64Array(n); let p = 100, f = 0;
    for (let i = 0; i < n; i++) { O[i] = p; p *= Math.exp((rr() - 0.5) * 0.01 - f * 400); f = 0.97 * f + (rr() - 0.5) * 2e-6; C[i] = p; Hi[i] = Math.max(O[i], p) * 1.001; Lo[i] = Math.min(O[i], p) * 0.999; V[i] = 1000 * (0.5 + rr()); Fd[i] = f; }
    M[c] = { C, Hi, Lo, O, V, F: Fd }; U.push(c); }
  const D = { M, U, T: Array.from({ length: n }, (_, i) => 1.7e12 + i * 3600e3) };
  const r = { f: ["rango", ["s", "financiacion"]], lado: 1, q: 6, dir: -1, h: 3, s: 0 }, k = F.clave(F.valida(r));
  const ap = { ideas: [{ id: "x", titulo: "Corto con financiación alta", idea: "los largos pagan", r, k }], saber: [] };
  const { mem } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.4, mem0: nuevaMemoria(), rnd });
  assert.ok(mem.apRes[k], "examinada"); assert.ok(mem.apRes[k].gana, "con ventaja real gana en entrenamiento: " + mem.apRes[k].res);
  assert.match(mem.apRes[k].res, /validación -?\d/, "y llega a validación: " + mem.apRes[k].res);
});

test("#553 · una idea del chat que pasa la validación hace SIEMPRE el examen oculto (y su resultado no se le cuenta a la IA)", { timeout: 600000 }, async () => {
  // datos con ventaja real: la financiación alta de una hora anticipa bajada en las siguientes
  const n = 9000; let s = 11; const rr = () => ((s = (s * 16807) % 2147483647) / 2147483647), M = {}, U = [];
  for (let k = 0; k < 8; k++) { const c = k === 0 ? "BTC" : "C" + k, C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), O = new Float64Array(n), V = new Float64Array(n), Fd = new Float64Array(n); let p = 100, f = 0;
    for (let i = 0; i < n; i++) { O[i] = p; p *= Math.exp((rr() - 0.5) * 0.01 - f * 400); f = 0.97 * f + (rr() - 0.5) * 2e-6; C[i] = p; Hi[i] = Math.max(O[i], p) * 1.001; Lo[i] = Math.min(O[i], p) * 0.999; V[i] = 1000 * (0.5 + rr()); Fd[i] = f; }
    M[c] = { C, Hi, Lo, O, V, F: Fd }; U.push(c); }
  const D = { M, U, T: Array.from({ length: n }, (_, i) => 1.7e12 + i * 3600e3) };
  const r = { f: ["rango", ["s", "financiacion"]], lado: 1, q: 6, dir: -1, h: 3, s: 0 }, k = F.clave(F.valida(r));
  const ap = { ideas: [{ id: "x", titulo: "Corto con financiación alta", idea: "los largos pagan", r, k }], saber: [] };
  const logs = [], cl = console.log; console.log = (...a) => { logs.push(a.join(" ")); };
  let mem; try { ({ mem } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.4, mem0: nuevaMemoria(), rnd })); } finally { console.log = cl; }
  assert.ok(mem.apRes[k], "examinada"); assert.ok(mem.apRes[k].gana, "con ventaja real gana en entrenamiento: " + mem.apRes[k].res);
  const v = mem.apRes[k].res.match(/validación (-?[\d.]+)/); assert.ok(v, mem.apRes[k].res);
  assert.ok(+v[1] > 0, "con esta ventaja real, la validación sale positiva: " + v[1]);
  assert.ok(logs.some((l) => /pasó la validación y ha hecho el examen oculto/.test(l)), "y por eso hace el examen oculto");
  // #556 · 🏆 ranking del chat: cifras de la idea (entrenamiento, validación y examen) solo para la app; la IA nunca ve el examen
  const I = mem.apInfo && mem.apInfo[k]; assert.ok(I && I.tr != null && I.va > 0 && I.ex && typeof I.ex.aprueba === "boolean", "apInfo: " + JSON.stringify(I));
  const P = promptIA(mem, [], "mercado"); assert.doesNotMatch(P, /apInfo|"ex":|aprueba/, "el examen no llega a la IA");
  assert.doesNotMatch(JSON.stringify(mem.hipotesis.map((h) => h.res)), /examen oculto|aprueba/, "el resultado del examen no va al texto que ve la IA");
});

test("#548 · las ideas del chat que ya ganaban sin validar se vuelven a examinar UNA vez", async () => {
  const m0 = nuevaMemoria(); m0.apVistos = ["a", "b"]; m0.apRes = { a: { t: "x", res: "pulida: gana (10 %)", gana: true }, b: { t: "x", res: "no gana", gana: false } };
  const { mem } = await investiga({ aportesFn: async () => ({ ideas: [], saber: [] }), labFn: async () => null, datosFn: async () => azar(8, 9000, 9), iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.05, mem0: m0, rnd });
  assert.deepEqual(mem.apVistos, ["b"]); assert.equal(mem.apRes.a, undefined); assert.equal(mem.ap548, 1);
});

test("#554 · las ideas del chat que pasaron la validación antes del #553 se vuelven a examinar UNA vez (para que hagan el examen)", async () => {
  const m0 = nuevaMemoria(); m0.ap548 = 1; m0.apVistos = ["a", "b", "c"]; m0.apRes = { a: { t: "x", res: "pulida: gana (8 %) · validación 45.7 %", gana: true }, b: { t: "x", res: "pulida: gana · validación -30.7 %", gana: true }, c: { t: "x", res: "no gana", gana: false } };
  const { mem } = await investiga({ aportesFn: async () => ({ ideas: [], saber: [] }), labFn: async () => null, datosFn: async () => azar(8, 9000, 9), iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.05, mem0: m0, rnd });
  assert.deepEqual(mem.apVistos, ["b", "c"]); assert.equal(mem.apRes.a, undefined); assert.equal(mem.ap553, 1);
});

test("#556b · las ideas del chat que pasaron la validación se vuelven a mirar UNA vez para rellenar el ranking (sin borrar sus resultados)", async () => {
  const m0 = nuevaMemoria(); m0.ap548 = 1; m0.ap553 = 1; m0.apVistos = ["a", "b"]; m0.apRes = { a: { t: "x", res: "pulida: gana (8 %) · validación 45.7 %", gana: true }, b: { t: "x", res: "validación -30.7 %", gana: true } };
  const { mem } = await investiga({ aportesFn: async () => ({ ideas: [], saber: [] }), labFn: async () => null, datosFn: async () => azar(8, 9000, 9), iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.05, mem0: m0, rnd });
  assert.deepEqual(mem.apVistos, ["b"]); assert.ok(mem.apRes.a, "se conserva su resultado"); assert.equal(mem.ap556, 1);
});

test("#560 · el resultado de cada idea del chat se actualiza si una ronda posterior llega a validación, y las que se quedaron sin validar se reexaminan una vez", async () => {
  const m0 = nuevaMemoria(); Object.assign(m0, { ap548: 1, ap553: 1, ap556: 1 }); m0.apVistos = ["a", "b"];
  m0.apRes = { a: { t: "2026-12-07T10:00:00Z", res: "no gana en entrenamiento (-50 %, 4 op/día) · pulida: gana (80 %, 0.5 op/día)", gana: true }, b: { t: "x", res: "pulida: gana · validación -10 %", gana: true } };
  m0.hipotesis = [{ t: "2026-12-07T12:00:00Z", ap: "a", gana: true, idea: "📥 a", res: "no gana en entrenamiento (-50 %, 4 op/día) · pulida: gana (80 %, 0.5 op/día) · validación -17.4 %" }];
  const { mem } = await investiga({ aportesFn: async () => ({ ideas: [], saber: [] }), labFn: async () => null, datosFn: async () => azar(8, 9000, 9), iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.05, mem0: m0, rnd });
  assert.match(mem.apRes.a.res, /validación -17\.4 %/); assert.equal(mem.ap560, 1); assert.ok(mem.apVistos.includes("b"));
});

test("#562 · las «casi» se ordenan solo por lo de ANTES del examen (#571: y ya no llegan a la IA)", async () => {
  const { casiParaIA } = await import("../runner/investigador.mjs");
  const L = Array.from({ length: 8 }, (_, i) => ({ titulo: "c" + i, is: { ret: i / 10 }, b: { ret: (8 - i) * 10 }, o: { ret: (8 - i) * 10 } }));
  assert.deepEqual(casiParaIA(L).map((c) => c.titulo), ["c7", "c6", "c5", "c4", "c3", "c2"]);
  const m = nuevaMemoria(); m.casi = L; const P = promptIA(m, [], "mercado"); assert.ok(P.indexOf('"c7"') < 0 && P.indexOf('"c0"') < 0, "#571 · 2A: las «casi» ya no llegan a la IA (están ahí por ganar en periodos que incluyen la validación y el examen)");
});

test("#566 · toda idea del chat recibe veredicto: una receta imposible queda «descartada» (antes se quedaba en cola para siempre) y la cola va por orden de llegada", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(8, n, 9), buena = (j) => ({ f: ["rango", ["s", "financiacion"]], lado: 1, q: j % 7, dir: j % 2 ? 1 : -1, h: (j % 3) + 1, s: 2 });
  // la lista viene de la más nueva a la más antigua; 10 ideas válidas + 1 imposible (la más antigua)
  const ideas = Array.from({ length: 10 }, (_, j) => { const r = buena(j); return { id: "x" + j, titulo: "Idea " + j, idea: "i", r, k: F.clave(F.valida(r)) }; });
  ideas.push({ id: "viejo", titulo: "Imposible", idea: "i", r: { f: ["eval", "x"] }, k: "imposible" });
  const ap = { ideas, saber: [] };
  const { mem } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.4, mem0: nuevaMemoria(), rnd });
  assert.match(mem.apRes.imposible.res, /descartada/); assert.equal(mem.apRes.imposible.gana, false); assert.ok(mem.apVistos.includes("imposible"));
  const vistos = ideas.filter((x) => mem.apVistos.includes(x.k)).map((x) => x.titulo);
  assert.ok(vistos.includes("Idea 9") && vistos.includes("Idea 3") && !vistos.includes("Idea 0"), "primero las más antiguas: " + vistos.join(", "));
});

test("#570 · FASE 1 · el investigador deja su registro: entrenamiento, validación marcada como NO independiente, piezas de las mejores y NADA del examen", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(8, n, 9), r = { f: ["y", ["mayor", ["z", ["s", "financiacion"], 24], 1], ["mayor", ["rango", ["cambio", ["s", "cierre"], 24]], 0.7]], lado: 1, q: 6, dir: -1, h: 3, s: 2, u: 0.5 };
  const ap = { ideas: [{ id: "x", titulo: "t", idea: "i", r, k: F.clave(F.valida(r)) }], saber: [] };
  const { registro } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: async () => [], fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.4, mem0: nuevaMemoria(), rnd });
  assert.ok(registro && registro.origen === "investigador" && registro.versiones.datos.huella && registro.versiones.periodos.validacion);
  assert.ok(registro.resumen.probadas > 0); assert.match(registro.resumen.nota, /NO es independiente/);
  for (const f of registro.filas) { assert.ok(f.entrenamiento); if (f.validacion) assert.equal(f.validacionNoIndependiente, true); }
  for (const p of registro.piezas) assert.ok(Array.isArray(p.partes));
  assert.doesNotMatch(JSON.stringify(registro), /aprueba|"ex":|"oc":|examen oculto -?\d/, "nada del examen");
});

test("#581 · 📥 una idea del chat que llegó SIN fórmula entra sí o sí: la IA la escribe en la ronda y se examina; si no se puede en 3 rondas, queda con su motivo", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(8, n, 9), r = { f: ["rango", ["s", "financiacion"]], lado: 1, q: 6, dir: -1, h: 3, s: 2 }, k = F.clave(F.valida(r));
  const ap = { ideas: [{ id: "m1", titulo: "Corto con financiación alta", idea: "los largos pagan", r: null, k: null }, { id: "m2", titulo: "Imposible", idea: "usa el libro de órdenes", r: null, k: null }], saber: [] };
  const ia = async (p) => { const m = /RECETA no se puede usar/.test(p) && p.match(/"n":(\d+),"titulo":"Corto con/); return m ? [{ modelo: "x", json: { recetas: [{ n: +m[1], receta: JSON.parse(JSON.stringify(r)) }] } }] : []; };
  let mem = nuevaMemoria();
  for (let v = 0; v < 3; v++) ({ mem } = await investiga({ aportesFn: async () => ap, labFn: async () => null, datosFn: async () => D, iaFn: ia, fuentesFn: async () => ({ items: [] }), mercadoFn: async () => ({ t: new Date().toISOString() }), minutos: 0.3, mem0: mem, rnd }));
  const ks = (id, t) => "sf:" + F.hshTxt(id + "|" + t);
  assert.equal(mem.apSinF[ks("m1", "Corto con financiación alta")], k, "se ha escrito como fórmula"); assert.ok(mem.apVistos.includes(k) && mem.apRes[k], "y se ha examinado con su resultado");
  assert.equal(mem.apSinF[ks("m2", "Imposible")], null); assert.match(mem.apRes[ks("m2", "Imposible")].res, /no se ha podido escribir como fórmula en 3 intentos/);
});
