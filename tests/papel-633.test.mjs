// #633 · 💶 cada método del podio y de los «casi» lleva una cartera ficticia de 1.000 € desde el día en que entra en la lista, solo con datos de después
import test from "node:test";
import assert from "node:assert/strict";
process.env.LAB_INICIAR = "1"; process.env.CAZA_SEMILLA = "7"; delete process.env.GITHUB_TOKEN; delete process.env.TELEGRAM_TOKEN; delete process.env.CAZA_N;
const RealDate = Date; let OFF = 0;
class FDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(RealDate.now() + OFF); } static now() { return RealDate.now() + OFF; } }
globalThis.Date = FDate;
const { mundo } = await import("./r6/hl-mercados.mjs");
const LAB = await import("../runner/caza-lab.mjs");
test("#633 · cartera ficticia de 1.000 €: empieza al entrar, solo opera después, con gráfica, y los que pierden van al final", { timeout: 1800000 }, async () => {
  const W = mundo("tendencia_regimenes", 3); globalThis.fetch = W.fetch; LAB.deps.fetch = W.fetch; LAB.deps.espera = async () => {}; LAB.deps.muertas = async () => ({ v: 1, c: {} });
  const _st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 5), ...a);
  const ronda = async () => { const l = console.log; console.log = () => {}; try { const out = await LAB.lab(() => {}); W.st.lab = JSON.parse(JSON.stringify(out)); W.st.vistas = out.__vistas; return out; } finally { console.log = l; } };
  OFF = -12 * 864e5; const o1 = await ronda(); const k1 = Object.keys(o1.papel || {});
  assert.ok(k1.length > 0, "hay carteras"); for (const k of k1) { assert.equal(o1.papel[k].eur, 1000, "el primer día, 1.000 € y sin operar"); assert.equal(o1.papel[k].n, 0); }
  OFF = 0; const o2 = await ronda(), P = o2.papel, siguen = k1.filter((k) => P[k]);
  assert.ok(siguen.length > 0, "algún método sigue en la lista");
  for (const k of siguen) { const p = P[k]; assert.equal(p.t0, o1.papel[k].t0, "conserva su día de entrada"); assert.ok(Number.isFinite(p.eur) && p.eur >= 0);
    assert.ok(p.serie.length >= 5, "su gráfica diaria"); assert.ok(Math.abs(p.serie[p.serie.length - 1] - p.eur) < 0.05, "la gráfica acaba en lo que lleva"); assert.equal(p.gan + p.per, p.n); }
  assert.ok(siguen.some((k) => P[k].n > 0), "en 12 días alguno ha operado");
  const C = o2.casi, primerMal = C.findIndex((x) => LAB.malP(x)); if (primerMal >= 0) assert.ok(C.slice(primerMal).every((x) => LAB.malP(x)), "los que pierden en ficticio (≥ 10 op.) van al final");
  for (const x of [...o2.casi, ...o2.aprobadas]) if (x.papel) assert.ok(x.papel.eur > 0, "sin dinero, fuera de la lista");
  assert.ok(o2.casi.length > 0 && o2.casi.every((x) => x.papel && x.papel.t0), "#637 · TODOS los candidatos llevan su cartera ficticia (aunque no tengan «k»)");
});
