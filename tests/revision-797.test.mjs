// #797 · fallos encontrados en la revisión con datos reales del 30/12
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "t"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const lee = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8"), H = lee("index.html"), HL = await import("../runner/hl-real.mjs"), T = await import("../runner/trader.mjs"), M = 6e4;
const trozo = (a, b) => H.slice(H.indexOf(a), H.indexOf(b, H.indexOf(a)));
test("📖 las cerradas llevan su hora de apertura y salen en la Historia", () => {
  assert.match(H, /L\.cierres=operaciones\([^\n]*\{c:o\.c,t0:o\.t0,t:o\.t1/);
  const f = new Function(trozo(" const historiaOps=", "\n const historiaHtml=") + ";return historiaOps")(), t = 1e12; assert.equal(f([], [], [{ c: "A", lado: 1, t0: t, t: t + 1, pnl: 1 }], {}, t).length, 1); assert.equal(f([], [], [{ c: "A", lado: 1, t: t + 1, pnl: 1 }], {}, t).length, 0);
});
const { aMano, desdeReal } = new Function(trozo(" const metReal=", "\n const fichaMet=") + ";return{aMano,desdeReal}")();
test("✋ una cerrada a mano se reconoce; la que cerró su stop o el bot, no", () => {
  /* #798 · lo decide el bot con «tuyo», no el texto */ const t = 1e12, h = (tuyo) => ({ hist: [{ e: "cierra", c: "CC", l: -1, t: t + 5 * M, m: "x", tuyo }] }), o = { c: "CC", lado: -1, t0: t - 9e7, t1: t };
  assert.equal(aMano(h(2), o), true); assert.equal(aMano(h(1), o), true); assert.equal(aMano(h(), o), false); assert.equal(aMano({ aprende: [{ c: "CC", t0: o.t0, tuyo: 2 }] }, o), true); assert.equal(aMano({ aprende: [{ c: "CC", t0: o.t0 }] }, o), false);
  assert.equal(aMano(h(2), { ...o, c: "JUP" }), false); assert.equal(aMano(h(2), { ...o, t1: t - 9e7 }), false); assert.equal(aMano({}, o), false); assert.equal(aMano(null, o), false);
});
test("⏱️ «lo sigue» cuenta desde que el dinero pasó a él", () => { const x = { k: "a" }, d = "2026-12-26T13:30:00.000Z", c = Date.parse("2026-12-26T18:01:00Z"); assert.equal(Date.parse(desdeReal({ podioDesde: { "a#0": d }, hist: [{ e: "metodo", t: c }] }, x)), c); assert.equal(desdeReal({ podioDesde: { a: d } }, x), d); assert.equal(desdeReal({ podioDesde: { a: d }, hist: [{ e: "metodo", t: c - 864e5 }] }, x), d); assert.equal(desdeReal({}, x), undefined); });
test("📊 «Por método» se compara con el examen de verdad y deja fuera las cerradas a mano", () => { assert.match(H, /ex=m\.x&&m\.x\.o&&Number\.isFinite\(\+m\.x\.o\.pf\)/); assert.match(H, /sB=lm\.length\?stats\(l\.filter\(o=>!aMano/); assert.doesNotMatch(H, /anteriores al 4\/12/); });
test("🔎 los nombres del diario no se cortan a medias ni doblan comillas", () => {
  const n = "🤖 IA «Impulso Z-Score Lateral MEJORADO» + confirma 🤖 IA «Extremos RSI Sobrecomprados» · solo con poca volatilidad"; assert.equal(HL.nomCorto(n), "«Impulso Z-Score Lateral MEJORADO» + «Extremos RSI Sobrecomprados»"); assert.equal(HL.entreC("🤖 IA «Extremos»"), "«Extremos»"); assert.equal(HL.entreC("RSI rebote"), "«RSI rebote»");
  for (const L of [20, 35, 50, 60]) { const s = HL.nomCorto(n, L); assert.equal((s.match(/«/g) || []).length, (s.match(/»/g) || []).length, s); assert.doesNotMatch(s, /confirma|\+ ?…?$/); } assert.match(lee("runner/hl-real.mjs"), /su filtro\$\{z\.filtro \?/);
});
test("≥ los signos de comparar no desaparecen de lo que escribe la IA, y no se cuela HTML", () => { assert.equal(T.txt("fiabilidad 58% (<60% umbral)"), "fiabilidad 58% (menos de 60% umbral)"); assert.equal(T.txt("rsi >= 70 y >5"), "rsi ≥ 70 y más de 5"); assert.doesNotMatch(T.txt("<img src=x> <b>a</b>"), /[<>]/); });
test("🧠 la opinión del agente sabe que el dinero no espera 60 días, y el riesgo dice desde dónde cuenta", async () => { const A = await import("../runner/agente-mas.mjs"); assert.match(A.promptOpinion([], []), /sigue al n\.º 1 desde el primer día/); assert.match(lee("runner/agente-mas.mjs"), /desde lo que vale ahora/); });
test("💶 el investigador usa la misma cuenta en la cartera y en la liga", () => { const s = lee("runner/investigador.mjs"); assert.match(s, /umbralesR\(V, r, I0, V0\), U, I0, n - 1, ctx\)/); assert.doesNotMatch(s, /umbralesR\(V, r, I0, V0\), U, i0,/); assert.match(lee("runner/caza-lab.mjs"), /dd: \+Math\.max\(Math\.abs\(\+z\.dd \|\| 0\), Math\.abs\(\+caidaHoraria\(ops, M, i0/); });
