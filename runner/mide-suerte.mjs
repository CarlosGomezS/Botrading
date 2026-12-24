// solo en la rama de prueba: cuántos métodos aprueba el laboratorio con precios de puro azar y con los ajustes de verdad
process.env.LAB_INICIAR = "1"; delete process.env.GITHUB_TOKEN; const S = +process.env.SEM || 1; process.env.CAZA_SEMILLA = String(S * 31);
const RD = Date; let OFF = 0; class FD extends RD { constructor(...a) { a.length ? super(...a) : super(RD.now() + OFF); } static now() { return RD.now() + OFF; } } globalThis.Date = FD;
const { mundo } = await import("./r6x/hl-azar.mjs"), LAB = await import("./caza-lab.mjs"), W = mundo(S * 101); globalThis.fetch = W.fetch; LAB.deps.fetch = W.fetch; LAB.deps.espera = async () => {};
const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => st(f, Math.min(ms || 0, 5), ...a); const l = console.log;
OFF = -22 * 864e5; for (let k = 0; k < 6; k++) { if (k === 5) OFF = 0; process.env.CAZA_SEMILLA = String(S * 31 + k); console.log = () => {}; let o; try { o = await LAB.lab(() => {}); } finally { console.log = l; } W.st.lab = JSON.parse(JSON.stringify(o)); W.st.vistas = o.__vistas;
  l(`🎲 mercado ${S} · ronda ${k + 1} · probadas ${o.totalVistas} · var×n ${((o.analisis && o.analisis.pruebas ? o.analisis.pruebas.varianzaSharpe : 0) * (o.dias - 101)).toFixed(2)} · en espera ${(o.esperaNota || []).length} · aprueban ${o.aprobadas.length} · ` + o.aprobadas.map((x) => JSON.stringify({ t: +(+x.o.t).toFixed(2), n: x.o.n, ist: +(+x.is.t).toFixed(2), cal: x.calmar, az: x.azar, pf: +(+x.o.pf).toFixed(2), dsr: o.suerte && o.suerte.m && o.suerte.m[x.k] ? o.suerte.m[x.k].dsr : null })).join(" ")); }
process.exit(0);
