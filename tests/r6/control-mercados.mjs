// v2.0 · #569 · ejecuta el laboratorio REAL sobre UN mercado de control (TIPO, SEMILLA) e imprime una línea JSON con el resultado.
// Igual que tests/r6-lab-hl-azar.test.mjs: 3 rondas con el reloj 22 días atrás y 1 ronda hoy (cuarentena con el código real).
// Uso: TIPO=garch SEMILLA=3 node tests/r6/control-mercados.mjs
process.env.LAB_INICIAR = "1"; delete process.env.GITHUB_TOKEN; delete process.env.TELEGRAM_TOKEN; delete process.env.CAZA_N;
const RealDate = Date; let OFF = 0;
class FDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(RealDate.now() + OFF); } static now() { return RealDate.now() + OFF; } }
globalThis.Date = FDate;
const { mundo, SIN_VENTAJA, grupoDe, semillaLab, GEN } = await import("./hl-mercados.mjs");
process.env.CAZA_SEMILLA = process.env.CAZA_SEMILLA || String(semillaLab(process.env.TIPO || "normal", +process.env.SEMILLA || 1));   /* #571: v2 → una búsqueda distinta por (tipo, semilla) */
const LAB = await import("../../runner/caza-lab.mjs");
const tipo = process.env.TIPO || "normal", seed = +process.env.SEMILLA || 1, W = mundo(tipo, seed);
globalThis.fetch = W.fetch; LAB.deps.fetch = W.fetch; LAB.deps.espera = async () => {}; LAB.deps.muertas = async () => ({ v: 1, c: {} });   /* #769 */
const _st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 5), ...a);
const ronda = async () => { const l = console.log; console.log = () => {}; try { const out = await LAB.lab(() => {}); W.st.lab = JSON.parse(JSON.stringify(out)); W.st.vistas = out.__vistas; return out; } finally { console.log = l; } };
const t0 = RealDate.now(); OFF = -22 * 864e5; let out; for (let k = 0; k < 3; k++) out = await ronda(); const ap1 = out.aprobadas.length, out22 = out; OFF = 0; out = await ronda();
const det = (L) => (L || []).map((x) => ({ eq: x.g && Array.isArray(x.g.eq) ? x.g.eq.length : 0, h: x.g && x.g.h, ot: x.o && +(+x.o.t).toFixed(2), on: x.o && x.o.n, or: x.o && +(+x.o.ret).toFixed(4), tarde: x.o && x.o.retTarde, it: x.is && x.is.t != null ? +(+x.is.t).toFixed(2) : null, in: x.is && x.is.n, tg: x.t && +(+x.t.g).toFixed(2), c2: x.c2 && +(+x.c2.ret).toFixed(4), cu: x.cuar ? (x.cuar.ok === true ? 1 : 0) : null }));   /* #573 · 2C: detalle de cada aprobado para calibrar */
const det22 = det(out22.aprobadas);
const ap = out.aprobadas, listos = ap.filter((x) => x.cuar && x.cuar.ok === true), fam = {}; for (const x of ap) { const f = String(x.n).split(" + ")[0].split(" ")[0]; fam[f] = (fam[f] || 0) + 1; }
console.log("RESULTADO " + JSON.stringify({ tipo, seed, gen: GEN, grupo: grupoDe(tipo), ventaja: !SIN_VENTAJA.includes(tipo), aprobados22: ap1, aprobadosHoy: ap.length, listos: listos.length, familias: fam, prov: out.provisional ? 1 : 0, det22, detHoy: det(ap), probadas: out.hist && out.hist[0] ? out.hist[0].probadas : null, min: +((RealDate.now() - t0) / 60e3).toFixed(1) }));
