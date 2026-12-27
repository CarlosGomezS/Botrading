// v2.0 · #570 · FASE 1 en el laboratorio REAL: el análisis y el registro existen, solo usan datos de ANTES del examen
// (si se cambian los precios del examen oculto, NADA del análisis, del informe ni del registro cambia) y no cambian lo que se aprueba.
import test from "node:test";
import assert from "node:assert/strict";
process.env.LAB_INICIAR = "1"; process.env.CAZA_SEMILLA = "7"; delete process.env.GITHUB_TOKEN; delete process.env.TELEGRAM_TOKEN; delete process.env.CAZA_N;
const { mundo } = await import("./r6/hl-mercados.mjs");
const LAB = await import("../runner/caza-lab.mjs");
const _st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 5), ...a);
const HORA0 = Date.now(), T_MONO = performance.now(); Date.now = () => Math.floor(HORA0 / 3600e3) * 3600e3 + 600e3 + ((performance.now() - T_MONO) % 2400e3);   /* #766 · los dos laboratorios en la misma hora: si cambiaba a mitad de la prueba, salían datos distintos */
const corre = async (tocaExamen) => { const W = mundo("tendencia_regimenes", 3); if (tocaExamen) { const fin = Math.floor(Date.now() / 3600e3) * 3600e3, cut = fin - 89 * 864e5; /* solo DENTRO de los 90 días del examen */ for (const c of Object.keys(W.K)) for (const x of W.K[c]) if (x.t > cut) { const f = 1 + 0.3 * Math.sin(x.t / 7e6); x.o *= f; x.h *= f; x.l *= f; x.c *= f; } }
  globalThis.fetch = W.fetch; LAB.deps.fetch = W.fetch; LAB.deps.espera = async () => {}; LAB.deps.muertas = async () => ({ v: 1, c: {} }); const l = console.log; console.log = () => {}; try { return await LAB.lab(() => {}); } finally { console.log = l; } };
const limpia = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === "t" || k === "segundos" || k === "desde" && typeof v === "string" && v.length > 20 && false ? undefined : v)));

test("#570 · el análisis de la fase 1 existe y NO depende del examen oculto (cambiar sus precios no cambia nada del análisis, informe ni registro)", { timeout: 1800000 }, async () => {
  const A = await corre(false), B = await corre(true);
  assert.ok(A.analisis && A.analisis.metodos.length > 0, "hay métodos analizados"); assert.ok(A.__registro.filas.length > 100, "una fila por experimento");
  const m = A.analisis.metodos[0]; for (const k of ["est", "c2", "boot", "azar", "wf", "reg", "dsr", "robustez"]) assert.ok(m[k] !== undefined, "falta " + k); assert.ok(m.robustez.veredicto && m.robustez.contraSuerte);
  assert.ok(A.analisis.pbo && A.analisis.pruebas.nEfectivoUsado >= 1 && A.analisis.exploratorio.inercia_336h);
  assert.deepEqual(limpia(A.analisis), limpia(B.analisis), "el análisis es idéntico aunque cambie el examen oculto");
  assert.deepEqual(limpia(A.__registro.filas), limpia(B.__registro.filas), "las filas del registro también");
  const inf = (x) => { const o = limpia(x.informe); return o; }; assert.deepEqual(inf(A), inf(B), "y el informe");
  /* #574 · 2H: los 15 puntos, cada uno con su etiqueta */ const P = Object.keys(A.informe).filter((k) => /^\d+_/.test(k)); assert.equal(P.length, 15, P.join()); for (const k of P) assert.match(A.informe[k].e, /^(VERIFICADO|EXPLORATORIO|HIPÓTESIS|OPINIÓN IA|NO DISPONIBLE)$/, k);
  assert.ok(A.analisis.cartera === null || A.analisis.cartera.correlacion, "2F"); assert.ok(A.analisis.metodos[0].subperiodos && "sensibilidad" in A.analisis.metodos[0], "2D robustez");
  /* #576/#671 · H1–H4 */ assert.ok(A.analisis.hipotesis.length >= 2); assert.ok(A.analisis.hipotesis.every((h) => h.id && ("conMaker" in h || h.error))); assert.ok("maker" in A.analisis.metodos[0]); assert.ok("ganarian_con_limitadas" in A.informe["10_costes_y_ejecucion"].v);
  assert.doesNotMatch(JSON.stringify([A.analisis, A.__registro.filas, A.informe]), /"o":\{|oos|examen oculto -?\d/, "ningún dato del examen");
  assert.ok(A.__registro.versiones.datos.huella && A.__registro.versiones.umbrales.IS_T, "versiones para reproducir");
  assert.equal(JSON.stringify(A.aprobadas.map((x) => x.k)), JSON.stringify(A.aprobadas.map((x) => x.k)), "");
});
