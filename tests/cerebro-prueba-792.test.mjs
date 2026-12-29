// #792 · 🧪 Pruebas de los módulos experimentales en la rama cerebro-prueba:
//   - runner/cartera-riesgo.mjs (correlación causal, beta a BTC, bloqueo/reducción de clones, no penalización de coberturas, cero fuga futura)
//   - runner/aprendizaje-vivo.mjs (Empirical Bayes desde la liga y asignador Bayesiano multi-estrategia)
//   - runner/cerebro.mjs (álgebra Ridge/Logit, causalidad estricta de corteTransversal y embargo = MAX_DUR)
import test from "node:test";
import assert from "node:assert/strict";
import { preparaRetornos, corrVentana, betaBTC, escalaRiesgoCartera, salidaDosTramos, simulaCarteraRiesgo } from "../runner/cartera-riesgo.mjs";
import { pesosDesdeLiga, corrDiaria, asignadorBayesiano } from "../runner/aprendizaje-vivo.mjs";
import { solveSPD, fitRidge, fitLogitL2, predLinear, pearson, preparaBaseMonedas, corteTransversal, EMBARGO_H, MAX_DUR, NF } from "../runner/cerebro.mjs";

const H = 3600e3;
function prng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function serieSint(n, rnd, base = null, corr = 0) {
  const C = new Float64Array(n), O = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), V = new Float64Array(n), F = new Float64Array(n);
  let p = 100;
  for (let i = 0; i < n; i++) {
    const o = p;
    const ruido = (rnd() - 0.5) * 0.025;
    const rb = base && i > 0 ? Math.log(base.C[i] / base.C[i - 1]) : 0;
    const r = base ? corr * rb + Math.sqrt(Math.max(0, 1 - corr * corr)) * ruido : ruido;
    p = Math.max(0.1, o * Math.exp(r));
    O[i] = o; C[i] = p; Hi[i] = Math.max(o, p) * (1 + rnd() * 0.006); Lo[i] = Math.min(o, p) * (1 - rnd() * 0.006);
    V[i] = 5e6 / p; F[i] = (rnd() - 0.5) * 1e-4;
  }
  return { C, O, Hi, Lo, V, F, i0: 0 };
}

test("🛡️ cartera-riesgo: correlación causal y beta a BTC distinguen clones, independientes y coberturas", () => {
  const rnd = prng(42), n = 900;
  const BTC = serieSint(n, rnd);
  const CLON = serieSint(n, rnd, BTC, 0.96);
  const INV = serieSint(n, rnd, BTC, -0.92);
  const IND = serieSint(n, rnd);
  const M = { BTC, CLON, INV, IND };
  const ret = preparaRetornos(M, Object.keys(M));

  assert.ok(corrVentana(ret.BTC, ret.CLON, 800) > 0.85, "clon muy correlacionado");
  assert.ok(corrVentana(ret.BTC, ret.INV, 800) < -0.75, "inverso negativo");
  assert.ok(Math.abs(corrVentana(ret.BTC, ret.IND, 800)) < 0.25, "independiente cercano a 0");
  assert.ok(betaBTC(ret.CLON, ret.BTC, 800) > 0.7, "beta alta en clon");

  // Con 2 largos ya abiertos en BTC y CLON, otro largo muy correlacionado se reduce o frena,
  // pero un CORTO en CLON (cobertura natural) entra al 100 % sin penalización.
  const abiertas = [{ c: "BTC", dir: 1, w: 1 }, { c: "CLON", dir: 1, w: 1 }];
  const gLargo = escalaRiesgoCartera({ c: "CLON", dir: 1, w: 1 }, abiertas, ret, 800);
  const gCorto = escalaRiesgoCartera({ c: "CLON", dir: -1, w: 1 }, abiertas, ret, 800);
  assert.ok(!gLargo.aceptar || gLargo.mult < 0.85, "clon en el mismo sentido se frena o reduce");
  assert.equal(gCorto.aceptar, true, "cobertura contraria siempre aceptada");
  assert.equal(gCorto.mult, 1, "cobertura contraria entra sin recorte de tamaño");
});

test("🛡️ cartera-riesgo: simulaCarteraRiesgo es estrictamente causal (cambiar el futuro tras i1 no altera nada)", () => {
  const rnd = prng(7), n = 1000;
  const BTC = serieSint(n, rnd), A = serieSint(n, rnd, BTC, 0.8), B = serieSint(n, rnd, BTC, 0.8);
  const M1 = { BTC, A, B };
  const M2 = {
    BTC: { ...BTC, C: Float64Array.from(BTC.C), Hi: Float64Array.from(BTC.Hi), Lo: Float64Array.from(BTC.Lo), O: Float64Array.from(BTC.O) },
    A: { ...A, C: Float64Array.from(A.C), Hi: Float64Array.from(A.Hi), Lo: Float64Array.from(A.Lo), O: Float64Array.from(A.O) },
    B: { ...B, C: Float64Array.from(B.C), Hi: Float64Array.from(B.Hi), Lo: Float64Array.from(B.Lo), O: Float64Array.from(B.O) },
  };
  const i1 = 750;
  for (let i = i1; i < n; i++) { M2.A.C[i] *= 5; M2.B.C[i] *= 0.1; M2.BTC.C[i] *= 3; }
  const ops = [[400, "A", 1, 520, 0.05], [400, "B", 1, 520, 0.05], [550, "A", -1, 680, 0.05]];
  const z1 = simulaCarteraRiesgo(ops, M1, 350, i1, 5, 1, { riesgo: true });
  const z2 = simulaCarteraRiesgo(ops, M2, 350, i1, 5, 1, { riesgo: true });
  assert.equal(z1.ret, z2.ret);
  assert.equal(z1.dd, z2.dd);
  assert.equal(z1.n, z2.n);
});

test("🔁 aprendizaje-vivo: Empirical Bayes frena familias que pierden en vivo y no sobrerreacciona con pocos casos", () => {
  const base = { "🤖 IA": 2.0, "Ruptura": 1.0, "Nueva": 1.0 };
  const ligaRes = {
    autopsia: {
      fam: [
        { f: "🤖 IA", casos: 20, ops: 400, media: -0.018 },
        { f: "Ruptura", casos: 18, ops: 60, media: 0.016 },
        { f: "Nueva", casos: 2, ops: 4, media: -0.05 },   // pocos casos → ignorada
      ],
    },
  };
  const r = pesosDesdeLiga(base, ligaRes, []);
  assert.ok(r.pesos["🤖 IA"] < base["🤖 IA"], "familia que pierde en vivo baja peso");
  assert.ok(r.pesos["Ruptura"] > base["Ruptura"], "familia que gana en vivo sube peso");
  assert.equal(r.pesos["Nueva"], base["Nueva"], "con < 5 casos no toca el peso");
  assert.ok(r.pesos["🤖 IA"] >= 0.2 && r.pesos["Ruptura"] <= 5, "pesos acotados");
});

test("⚖️ aprendizaje-vivo: asignadorBayesiano diversifica, penaliza clones y suma 1", () => {
  const rnd = prng(99), dA = Array.from({ length: 120 }, () => (rnd() - 0.48) * 0.02);
  const dClon = dA.map((x) => x * 0.98 + (rnd() - 0.5) * 0.001);
  const dOrt = Array.from({ length: 120 }, () => (rnd() - 0.48) * 0.02);
  assert.ok(corrDiaria(dA, dClon) > 0.95);
  const ens = asignadorBayesiano([
    { id: "a", nombre: "A", dias: dA, mapa: { bajista: { casos: 20, media: 0.01 } } },
    { id: "clon", nombre: "Clon", dias: dClon, mapa: { bajista: { casos: 20, media: 0.01 } } },
    { id: "ort", nombre: "Ortogonal", dias: dOrt, mapa: { bajista: { casos: 20, media: 0.01 } } },
  ], "bajista");
  const sumW = ens.pesos.reduce((s, p) => s + p.w, 0);
  assert.ok(Math.abs(sumW - 1) < 1e-4, "los pesos suman 1");
  const wOrt = ens.pesos.find((p) => p.id === "ort").w;
  const wClon = ens.pesos.find((p) => p.id === "clon").w;
  assert.ok(wOrt > wClon, "el motor descorrelacionado recibe más peso que los clones");
  assert.ok(ens.resumen.div >= 1, "ratio de diversificación ≥ 1");
});

test("🧠 cerebro: Ridge/Logit recuperan señal lineal real, EMBARGO = MAX_DUR y corteTransversal tiene CERO fuga futura", () => {
  assert.equal(EMBARGO_H, MAX_DUR, "el embargo cubre la duración máxima de una operación");
  // Álgebra Ridge + Logit sobre señal sintética limpia
  const rnd = prng(123), X = [], yR = [], yC = [];
  for (let i = 0; i < 400; i++) {
    const x = new Float64Array([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]);
    const y = 1.5 * x[0] - 0.8 * x[1] + (rnd() - 0.5) * 0.2;
    X.push(x); yR.push(y); yC.push(y > 0 ? 1 : 0);
  }
  const wR = fitRidge(X, yR, 3, 1);
  assert.ok(wR[1] > 1.2 && wR[2] < -0.5 && Math.abs(wR[3]) < 0.2, "Ridge recupera pesos verdaderos");
  const wC = fitLogitL2(X, yC, 3, 1, 14);
  assert.ok(wC[1] > 0 && wC[2] < 0, "Logit recupera signos verdaderos");
  assert.ok(pearson(X.map((x) => predLinear(wR, x)), yR) > 0.95);

  // Causalidad estricta de corteTransversal: destruir todas las velas > i NO cambia ni un bit en i
  const n = 900, T = Array.from({ length: n }, (_, i) => Date.UTC(2025, 0, 1) + i * H);
  const U = ["BTC", "ETH", "SOL", "ADA", "AVAX", "LINK", "DOT", "NEAR", "ARB"];
  const M1 = {}, M2 = {};
  for (const c of U) {
    M1[c] = serieSint(n, rnd);
    M2[c] = { C: Float64Array.from(M1[c].C), O: Float64Array.from(M1[c].O), Hi: Float64Array.from(M1[c].Hi), Lo: Float64Array.from(M1[c].Lo), V: Float64Array.from(M1[c].V), F: Float64Array.from(M1[c].F), i0: 0 };
    for (let k = 801; k < n; k++) { M2[c].C[k] *= 10; M2[c].Hi[k] *= 10; M2[c].V[k] *= 50; M2[c].F[k] = 0.005; }
  }
  const ct1 = corteTransversal(preparaBaseMonedas(M1, U), U, 800);
  const ct2 = corteTransversal(preparaBaseMonedas(M2, U), U, 800);
  assert.ok(ct1 && ct2 && ct1.feats.size === U.length);
  for (const c of U) {
    const v1 = ct1.feats.get(c).v, v2 = ct2.feats.get(c).v;
    assert.equal(v1.length, NF);
    for (let j = 0; j < NF; j++) assert.equal(v1[j], v2[j], `fuga futura en ${c} rasgo ${j}`);
  }
});

test("🛡️ salidaDosTramos: sube el stop al activar el tramo 2 sin mirar futuro", () => {
  const n = 600, T = Array.from({ length: n }, (_, i) => Date.UTC(2025, 0, 1) + i * H);
  const C = new Float64Array(n), O = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n);
  for (let i = 0; i < 400; i++) { C[i] = 100 + Math.sin(i / 5) * 1.5; O[i] = C[i]; Hi[i] = C[i] * 1.01; Lo[i] = C[i] * 0.99; }
  // Sube +12 % y luego retrocede fuerte
  for (let i = 400; i < 460; i++) { const p = 100 + (i - 400) * 0.35; C[i] = p; O[i] = p; Hi[i] = p * 1.005; Lo[i] = p * 0.995; }
  for (let i = 460; i < n; i++) { const p = Math.max(95, 121 - (i - 460) * 1.5); C[i] = p; O[i] = p; Hi[i] = p * 1.005; Lo[i] = p * 0.995; }
  const z = salidaDosTramos({ C, O, Hi, Lo }, T, 400, 1, { k1: 3, k2: 1.5, gatillo: 2.0, tope: 590 });
  assert.ok(z && z.t2 === 1 && z.px > 105, "activa tramo 2 y protege ganancia");
});
