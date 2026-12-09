// v2.0 · #573 · 2B · walk-forward del procedimiento: un corte por ejecución, purga de 168 h + 1 día, nunca datos posteriores al corte,
// lo elegido en un corte se mide en el siguiente, y relanzar no repite ni cambia nada.
import test from "node:test";
import assert from "node:assert/strict";
const WF = await import("../runner/walk-forward.mjs"), EX = await import("../runner/examen.mjs");
const H = 3600e3, DIA = 864e5;
const almacen = () => { const F = new Map(); return { F, lee: async (r) => (F.has(r) ? JSON.parse(F.get(r)) : null), escribeUnaVez: async (r, d) => (F.has(r) ? { ok: true, existia: true, doc: JSON.parse(F.get(r)) } : (F.set(r, JSON.stringify(d)), { ok: true, existia: false })) }; };
// un laboratorio de mentira «con el reloj en F»: datos hasta F (sin incluir) y lo que mide, apuntado
function labFalso(vistos) { return async (F) => { const T = []; for (let t = F - 400 * DIA; t < F; t += H) T.push(t);
  const out = { aprobadas: [{ k: "a" + F, g: { h: 4 }, n: "aprobado de " + new Date(F).toISOString().slice(0, 10) }], casi: [{ k: "c", g: { h: 8 }, n: "casi" }] };
  Object.defineProperty(out, "__examen", { value: { T, reconstruye: (c) => ({ n: c.n }), medir: (R, i0, i1) => (vistos.push({ n: R.n, desde: T[i0], hasta: T[i1 - 1] + H, F }), { n: 40, ret: 0.05, t: 2.1, c2ret: 0.02, tardeRet: 0.01, dd: 0.1 }) } }); return out; }; }

test("#573 · 2B · los cortes: cada 60 días hacia atrás; el último es hoy", () => {
  const ahora = Date.UTC(2026, 11, 8, 15), C = WF.cortesDe(ahora); assert.equal(C.length, WF.CORTES); assert.equal(C[C.length - 1], "2026-12-08T00:00:00.000Z");
  for (let i = 1; i < C.length; i++) assert.equal(Date.parse(C[i]) - Date.parse(C[i - 1]), 60 * DIA);
});

test("#573 · 2B · una ventana por ejecución, purga de 168 h + 1 día, medida fuera de muestra y relanzar no repite nada", async () => {
  const A = almacen(), vistos = [], ahora = Date.UTC(2026, 11, 8, 15), lab = labFalso(vistos); let llamadas = 0; const labC = async (F) => (llamadas++, lab(F));
  const r0 = await WF.pasoWF({ almacen: A, ahora, labEn: labC, log: () => {} }); assert.equal(r0.k, 0); assert.equal(r0.medida, null); assert.equal(llamadas, 1, "una sola ventana por ejecución");
  for (let k = 1; k < WF.CORTES; k++) { const r = await WF.pasoWF({ almacen: A, ahora, labEn: labC, log: () => {}, serie: r0.serie.id }); assert.equal(r.k, k); }
  assert.equal(llamadas, WF.CORTES); const C = r0.serie.cortes.map(Date.parse);
  // cada medida empieza 192 h después del corte en que se eligió y acaba en el corte siguiente (los datos que ese laboratorio no vio)
  for (const v of vistos) { const k = C.indexOf(v.F); assert.ok(k > 0); assert.equal(v.desde, C[k - 1] + WF.PURGA_H * H); assert.equal(v.hasta, C[k]); }
  const ult = JSON.parse(A.F.get(WF.CORTE_RUTA(r0.serie.id, WF.CORTES - 1))); assert.equal(ult.ultimo, true); assert.deepEqual(ult.elegidos, [], "el último corte (hoy) solo mide");
  const fin = await WF.pasoWF({ almacen: A, ahora, labEn: labC, log: () => {}, serie: r0.serie.id }); assert.equal(fin.completa, true); assert.equal(llamadas, WF.CORTES, "completa: no se vuelve a ejecutar");
  for (const [r, v] of A.F) if (/corte|medida/.test(r)) assert.ok(EX.selloOk(JSON.parse(v)), "todo sellado: " + r);
  const M = [...A.F].filter(([r]) => /medida/.test(r)).map(([, v]) => JSON.parse(v)), R = WF.resumenWF(M);
  assert.equal(R.cortesMedidos, WF.CORTES - 1); assert.equal(R.aprobados.n, WF.CORTES - 1); assert.equal(R.casi.ganan, WF.CORTES - 1);
});

test("#573 · 2B · si el laboratorio del corte hubiera visto datos posteriores al corte, no se guarda nada", async () => {
  const A = almacen(), ahora = Date.UTC(2026, 11, 8, 15), malo = async (F) => { const out = await labFalso([])(F); out.__examen.T.push(F + H); return out; };
  await assert.rejects(WF.pasoWF({ almacen: A, ahora, labEn: malo, log: () => {} }), /posteriores al corte/);
  assert.equal([...A.F.keys()].filter((r) => /corte/.test(r)).length, 0);
});

test("#573 · 2B · el proceso aparte no toca el laboratorio de verdad ni el dinero (código)", async () => {
  const { readFileSync } = await import("node:fs"), s = readFileSync(new URL("../runner/walk-forward.mjs", import.meta.url), "utf8"), y = readFileSync(new URL("../.github/workflows/walk-forward.yml", import.meta.url), "utf8");
  assert.doesNotMatch(s, /guarda\(|guardaCache|guardaRegistro|publicaAprobaciones|hl-real|exchange/); assert.match(s, /LAB_INICIAR = "1"/); assert.match(s, /delete process\.env\.TELEGRAM_TOKEN/);
  assert.ok(s.includes("/\\/caza-lab\\/|\\/ia-lab\\/|\\/aportes\\/|\\/investigador\\//"), "memoria, IA, chat e investigador de hoy: bloqueados");
  assert.doesNotMatch(y, /TELEGRAM|HL_AGENT|REAL_VIEW_PASS/); assert.match(y, /walk-forward\.mjs/);
});

test("#578 · auditoría #577 (hallazgo 17): si el código de una estrategia cambia entre cortes, no se mide como si fuera la misma", async () => {
  const A = almacen(), ahora = Date.UTC(2026, 11, 8, 15); let v = 1; const lab = labFalso([]), labV = async (F) => { const o = await lab(F); const r0 = o.__examen.reconstruye; o.__examen.reconstruye = (c) => ({ ...r0(c), huella: "código v" + v }); return o; };
  const r0 = await WF.pasoWF({ almacen: A, ahora, labEn: labV, log: () => {} }); v = 2; const r1 = await WF.pasoWF({ almacen: A, ahora, labEn: labV, log: () => {}, serie: r0.serie.id });
  assert.ok(r1.medida.metodos.length > 0 && r1.medida.metodos.every((m) => /código de sus señales cambió/.test(m.error)));
});
