// v2.0 · #571 · 2A · el examen nuevo con el LABORATORIO REAL en un mercado de control (con ventaja): hace 100 días se congela, hoy se examina
// una sola vez; el resultado no entra en caza-lab.json; y si se cambian los precios de la ventana del examen, la búsqueda no cambia.
import test from "node:test";
import assert from "node:assert/strict";
process.env.LAB_INICIAR = "1"; process.env.CAZA_SEMILLA = "11"; delete process.env.GITHUB_TOKEN; delete process.env.TELEGRAM_TOKEN; delete process.env.CAZA_N;
const RealDate = Date; let OFF = 0;
class FDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(RealDate.now() + OFF); } static now() { return RealDate.now() + OFF; } }
globalThis.Date = FDate;
const { mundo } = await import("./r6/hl-mercados.mjs");
const LAB = await import("../runner/caza-lab.mjs"), EX = await import("../runner/examen.mjs");
const _st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 5), ...a);
const DIA = 864e5;
const ronda = async (W) => { globalThis.fetch = W.fetch; LAB.deps.fetch = W.fetch; LAB.deps.espera = async () => {}; LAB.deps.muertas = async () => ({ v: 1, c: {} }); const l = console.log; console.log = () => {}; try { const out = await LAB.lab(() => {}); W.st.lab = JSON.parse(JSON.stringify(out)); W.st.vistas = out.__vistas; return out; } finally { console.log = l; } };
// la búsqueda: lo que se probó y con qué nota, las «casi» (madres de las mutaciones), los pesos de las familias y las filas del registro
const busqueda = (o) => JSON.stringify({ probadas: o.probadas, pesos: o.pesos, casi: o.casi.map((x) => ({ n: x.n, is: x.is, nota: x.nota })), filas: o.__registro.filas, analisis: o.analisis && o.analisis.metodos.map((a) => [a.n, a.est]) });

test("#571 · 2A · laboratorio real: congela hace 100 días, examina hoy UNA vez, y el examen no vuelve a la búsqueda", { timeout: 2400000 }, async () => {
  // (el mercado de mentira tiene 570 días que acaban «ahora»: hace 100 días se usa uno que acaba entonces; hoy, el mismo tipo y semilla hasta hoy,
  //  con la memoria del laboratorio de entonces: lo de la ventana del examen son datos que el de hace 100 días no tenía)
  const A = EX.almacenMemoria(), pubs = []; OFF = -100 * DIA; const W0 = mundo("tendencia_regimenes", 2); await ronda(W0); W0.st.lab.varS = W0.st.lab.varS.map((y) => ({ ...y, n: Math.max(y.n, LAB.VAR_MIN) }));   /* #783: un laboratorio con experiencia; recién nacido (menos de 3.000 pruebas) nadie tiene nota y todos esperan */ const o1 = await ronda(W0);   /* #574: con los umbrales de la 2C, dos rondas en un mercado con ventaja clara */
  assert.ok(o1.aprobadas.length > 0, "en un mercado con ventaja el procedimiento anterior aprueba algo (candidatos)");
  const r1 = await LAB.rondaDeExamenes(o1, { almacen: A, publica: async (d) => pubs.push(d), log: () => {}, ahora: Date.now() });
  assert.ok(r1.congelados.length >= 1 && r1.congelados.length <= EX.MAX_CONGELA_SEMANA); assert.equal(r1.examinados.length, 0, "recién congelados: nada que examinar");
  for (const c of r1.congelados) assert.ok(Date.parse(c.examen.desde) > Date.now(), "la ventana empieza DESPUÉS de congelar");
  // hoy: la ventana ya ha terminado → se examina (una sola vez)
  OFF = 0; const W = mundo("tendencia_regimenes", 2); W.st.lab = W0.st.lab; W.st.vistas = W0.st.vistas; const o2 = await ronda(W), antes = JSON.stringify(o2);
  const r2 = await LAB.rondaDeExamenes(o2, { almacen: A, publica: async (d) => pubs.push(d), log: () => {}, ahora: Date.now() });
  assert.equal(r2.examinados.length, r1.congelados.length, "se examinan exactamente los congelados");
  for (const x of r2.examinados) assert.ok([EX.AP, EX.SU, EX.EI].includes(x.estado), x.estado + " (" + x.motivos.join("; ") + ")");
  assert.equal(JSON.stringify(o2), antes, "el examen no toca lo que se guarda del laboratorio");
  assert.doesNotMatch(antes, new RegExp(r1.congelados.map((c) => c.id).join("|")), "ni rastro de los exámenes en caza-lab.json");
  const r3 = await LAB.rondaDeExamenes(o2, { almacen: A, publica: async (d) => pubs.push(d), log: () => {}, ahora: Date.now() + 3600e3 });
  assert.equal(r3.examinados.length, 0, "relanzado: no se repite ningún examen");
  const pub = pubs[pubs.length - 1]; assert.equal(pub.protocolo, EX.PROTOCOLO); assert.equal(pub.aprobadas.length, r2.examinados.filter((x) => x.estado === EX.AP).length);
  for (const a of pub.aprobadas) assert.equal(EX.validaAprobaciones({ protocolo: EX.PROTOCOLO, aprobadas: [a] }).lista.length, 1, "lo publicado lo acepta el bot");
  console.log("examen nuevo en mercado con ventaja:", JSON.stringify(r2.examinados.map((x) => [x.estado, x.motivos.join("; ")])));
});

test("#571 · 2A · AUDITORÍA 1 · cambiar los precios de la ventana del examen NO cambia la búsqueda", { timeout: 2400000 }, async () => {
  const corre = async (toca) => { OFF = 0; const W = mundo("tendencia_regimenes", 2)   /* #643 · una ventaja que aguanta el súper-examen (ver r6-lab-hl-ventaja) */; if (toca) { const fin = Math.floor(RealDate.now() / 3600e3) * 3600e3, cut = fin - 89 * DIA; for (const c of Object.keys(W.K)) for (const x of W.K[c]) if (x.t > cut) { const f = 1 + 0.3 * Math.sin(x.t / 7e6); x.o *= f; x.h *= f; x.l *= f; x.c *= f; } } return ronda(W); };
  const a = await corre(false), b = await corre(true);
  assert.equal(busqueda(a), busqueda(b), "lo que se busca, se puntúa y se muta es idéntico");
  assert.notEqual(JSON.stringify([...a.aprobadas, ...a.esperaNota].map((x) => x.o)), JSON.stringify([...b.aprobadas, ...b.esperaNota].map((x) => x.o)), "control: los precios cambiados SÍ se notan en la ventana");
});
