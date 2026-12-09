// v2.0 · #578 · auditoría #577 (hallazgo 10): CONTROL DEL EXAMEN NUEVO COMPLETO en un mercado inventado (TIPO, SEMILLA):
//   1) hace 100 días: 2 rondas del laboratorio REAL (solo ve datos hasta entonces) y la ronda de exámenes, que CONGELA candidatos (incluidas H1 y H2);
//   2) hoy: 1 ronda del laboratorio y la ronda de exámenes, que EXAMINA lo congelado una sola vez con los 90 días posteriores (retraso + costes dobles).
//   Mismo mercado continuo (los datos del examen son la continuación real de los que vio el laboratorio). Imprime «RESULTADO_EXAMEN {…}».
//   Uso: TIPO=garch SEMILLA=41 node tests/r6/control-examen.mjs
process.env.LAB_INICIAR = "1"; delete process.env.GITHUB_TOKEN; delete process.env.TELEGRAM_TOKEN; delete process.env.CAZA_N;
const RealDate = Date; let OFF = 0;
class FDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(RealDate.now() + OFF); } static now() { return RealDate.now() + OFF; } }
globalThis.Date = FDate;
const { mundo, SIN_VENTAJA, grupoDe, semillaLab, GEN } = await import("./hl-mercados.mjs");
const tipo = process.env.TIPO || "normal", seed = +process.env.SEMILLA || 1;
process.env.CAZA_SEMILLA = process.env.CAZA_SEMILLA || String(semillaLab(tipo, seed));
const LAB = await import("../../runner/caza-lab.mjs"), EX = await import("../../runner/examen.mjs");
const W = mundo(tipo, seed); globalThis.fetch = W.fetch; LAB.deps.fetch = W.fetch; LAB.deps.espera = async () => {};
const _st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 5), ...a);
const ronda = async () => { const l = console.log; console.log = () => {}; try { const out = await LAB.lab(() => {}); W.st.lab = JSON.parse(JSON.stringify(out)); W.st.vistas = out.__vistas; return out; } finally { console.log = l; } };
const A = EX.almacenMemoria(), nada = async () => true, t0 = RealDate.now();
OFF = -100 * 864e5; process.env.WF_DIAS = "440";   // el mercado inventado tiene 570 días que acaban hoy: hace 100 días, 440 de historia
await ronda(); const o1 = await ronda(); const r1 = await LAB.rondaDeExamenes(o1, { almacen: A, publica: nada, log: () => {}, aviso: nada, ahora: Date.now() });
OFF = 0; delete process.env.WF_DIAS; const o2 = await ronda(); const r2 = await LAB.rondaDeExamenes(o2, { almacen: A, publica: nada, log: () => {}, aviso: nada, ahora: Date.now() });
const C = new Map(r1.congelados.map((c) => [c.id, c])), ex = r2.examinados.map((x) => ({ hip: /^📜/.test(x.n), estado: x.estado }));
const cuenta = (L) => L.reduce((o, x) => ((o[x.estado] = (o[x.estado] || 0) + 1), o), {});
console.log("RESULTADO_EXAMEN " + JSON.stringify({ tipo, seed, gen: GEN, grupo: grupoDe(tipo), ventaja: !SIN_VENTAJA.includes(tipo), congelados: r1.congelados.length, delLab: r1.congelados.filter((c) => !/^📜/.test(c.n)).length,
  examinados: r2.examinados.length, lab: cuenta(ex.filter((x) => !x.hip)), hip: r2.examinados.filter((x) => /^📜/.test(x.n)).map((x) => [x.n.slice(2, 5).trim(), x.estado]), aprobadosLab: ex.filter((x) => !x.hip && x.estado === EX.AP).length, min: +((RealDate.now() - t0) / 60e3).toFixed(1) }));
