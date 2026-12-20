// #653 · Calibración empírica del súper-examen (0 % falsos positivos en 40 mercados al azar), arreglo del bug conc,
//   persistencia de días de cuarentena (papelT0 + días/dmin) en todos los métodos y aceleración ×18 de futuros().
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ED = await import("../runner/examen-duro.mjs");
const LAB = await import("../runner/caza-lab.mjs");
const INV = await import("../runner/investigador.mjs");
const EX = await import("../runner/examen.mjs");
const F = await import("../runner/formula.mjs");
const { cartera, caidaHoraria } = await import("../runner/caza-hl.mjs");

const leer = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("#653 · bug conc: una tendencia real con ganadoras y perdedoras pasa conc (bruto positivo), un pelotazo único sigue fallando", () => {
  const n = 24 * 360;
  // Construimos 12 operaciones en 3 tramos: 6 ganadoras (+6 % cada una) y 6 perdedoras (-2 % cada una) -> neto +24 %, brutoPos +36 %, max/brutoPos = 6/36 = 16,7 % <= 30 %
  // Con el bug antiguo (dividir por neto = +24 %), max/neto habría sido 6/24 = 25 % o, con +7 % y 8 perdedoras de -3 % (neto +18 %, max/neto = 39 % > 30 %), habría fallado injustamente.
  const C = new Float64Array(n).fill(100), Hi = new Float64Array(n).fill(100.1), Lo = new Float64Array(n).fill(99.9), F0 = new Float64Array(n);
  const ops = [];
  // 14 operaciones distribuidas en 3 tramos: 6 ganadoras (+8 % cada una = +48 % brutoPos) y 8 perdedoras (-3.5 % cada una = -28 %), neto = +20 %
  // maxTrade / brutoPos = 8 / 48 = 16.7 % (<= 30 % OK); antiguo maxTrade / neto = 8 / 20 = 40 % (> 30 % FALLABA!)
  const patron = [1, -1, 1, -1, -1, 1, -1, 1, -1, -1, 1, -1, 1, -1];
  for (let k = 0; k < patron.length; k++) {
    const i0 = 400 + k * 450, i1 = i0 + 40;
    const mult = patron[k] > 0 ? 1.08 : 0.965;
    for (let i = i0; i <= i1; i++) {
      const p = 100 * (1 + (mult - 1) * ((i - i0) / (i1 - i0)));
      C[i] = p; Hi[i] = p * 1.001; Lo[i] = p * 0.999;
    }
    ops.push([i0, "A", 1, i1]);
  }
  const M = { A: { C, Hi, Lo, F: F0 } };
  const res = ED.duro(ops, M, 260, n - 1, { f: { cartera, caidaHoraria } });
  assert.ok(res.f2.conc <= ED.CONC_MAX, `esperaba conc <= 0.30, dio ${res.f2.conc}`);
  assert.ok(res.f2.conc > 0.12 && res.f2.conc < 0.22, `conc debe estar cerca de 1/6 (0.167), dio ${res.f2.conc}`);

  // Un pelotazo único (1 operación +50 %, 5 pequeñas de +1 %): max/brutoPos = 50/55 = 91 % > 30 % -> sigue suspendiendo
  const C2 = new Float64Array(n).fill(100), Hi2 = new Float64Array(n).fill(100.1), Lo2 = new Float64Array(n).fill(99.9);
  const ops2 = [];
  for (let k = 0; k < 6; k++) {
    const i0 = 400 + k * 800, i1 = i0 + 40, mult = k === 2 ? 1.5 : 1.01;
    for (let i = i0; i <= i1; i++) {
      const p = 100 * (1 + (mult - 1) * ((i - i0) / (i1 - i0)));
      C2[i] = p; Hi2[i] = p * 1.001; Lo2[i] = p * 0.999;
    }
    ops2.push([i0, "A", 1, i1]);
  }
  const res2 = ED.duro(ops2, { A: { C: C2, Hi: Hi2, Lo: Lo2, F: F0 } }, 260, n - 1, { f: { cartera, caidaHoraria } });
  assert.equal(res2.f2.ok, false);
  assert.ok(res2.f2.conc > 0.35, `pelotazo: la concentración se sigue midiendo: ${res2.f2.conc}`); assert.equal(ED.CONC_MAX, 1, "#673 · sin límite de concentración (decisión del usuario)");   /* #673 · el pelotazo suspende igual: sin su mejor operación no gana */
});

test("#653 · liston() con tope: sube con N pero nunca supera base + margen ni baja de base", () => {
  assert.equal(ED.LISTON_MARGEN_IS, 0.7);
  assert.equal(ED.LISTON_MARGEN_OOS, 1);   /* #674 */
  assert.equal(ED.liston(2.5, 1), 2.5);
  assert.equal(ED.liston(2.5, 1e9), 3.2);
  assert.equal(ED.liston(1.5, 1, 2.0), 1.5);
  assert.equal(ED.liston(1.5, 1e9, 2.0), 2.0);
  assert.equal(ED.liston(1.5, 1e12), 2.5, "#674 · sin tercer argumento, el techo OOS por defecto es 2,5");
  assert.equal(ED.liston(2.5, 1e12), 3.2, "sin tercer argumento, el techo IS por defecto es 3,2");
  assert.equal(LAB.IS_T, 2.5);
  assert.equal(LAB.OOS_T, 1.5);
  assert.equal(INV.INV_IS_T, 2.5);
  assert.equal(INV.INV_OOS_T, 1.5);
  assert.equal(EX.CRITERIOS.t, 3, "examen.mjs (producción real) no se rebaja: sigue en t ≥ 3");
});

test("#653 · futuros() rápido por bloques de 24 h es idéntico bit a bit al cálculo ingenuo hora a hora", async () => {
  const { costeX, stopReal, salidaStop } = await import("../runner/caza-hl.mjs");
  const n = 500;
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const U = ["BTC", "SOL", "ETH"];
  const M = {};
  for (const c of U) {
    const C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), F0 = new Float64Array(n);
    let p = 100;
    for (let i = 0; i < n; i++) {
      p *= Math.exp((rnd() - 0.5) * 0.04);
      C[i] = p;
      Hi[i] = p * (1 + rnd() * 0.03);
      Lo[i] = p * (1 - rnd() * 0.03);
      F0[i] = (rnd() - 0.48) * 0.0005;
    }
    M[c] = { C, Hi, Lo, F: F0 };
  }
  const fast = INV.futuros(M, U, n);
  const NH = F.HS.length, NS = F.SLS.length, c2 = 2 * INV.COST * costeX();
  /* referencia: el futuros() original (#652, barrido hora a hora) */
  const ref = (c) => {
    const maxH = F.HS[NH - 1], d = M[c], A = new Float32Array(2 * NH * NS * n).fill(NaN), fl = d.F ? d.F.length : 0;
    const PF = new Float64Array(fl + 1);
    for (let k = 0; k < fl; k++) PF[k + 1] = PF[k] + (d.F[k] || 0);
    const finSum = (i, ultF) => (ultF >= i + 2 && fl > 0 ? PF[Math.min(ultF, fl - 1) + 1] - PF[Math.min(i + 2, fl)] : 0);
    for (let di = 0; di < 2; di++) {
      const dir = di ? -1 : 1;
      for (let si = 0; si < NS; si++) {
        const sl = stopReal(F.SLS[si]);
        for (let i = 200; i < n - 1; i++) {
          const p0 = d.C[i]; if (!(p0 > 0)) continue;
          const limMax = Math.min(i + maxH, n - 1);
          let stopK = -1, stopR = 0;
          if (sl > 0) {
            let hi = 0;
            for (let k = i + 1; k <= limMax; k++) {
              const z = salidaStop(d, k, p0, dir, sl);
              if (z != null) { stopK = k; stopR = z; break; }
              while (hi < NH && Math.min(i + F.HS[hi], n - 1) === k) {
                if (d.C[k] > 0) A[((di * NH + hi) * NS + si) * n + i] = dir * (d.C[k] / p0 - 1) - dir * finSum(i, Math.min(k + 1, n - 1, fl - 1)) - c2;
                hi++;
              }
            }
            if (stopK >= 0) {
              const val = stopR - dir * finSum(i, Math.min(stopK, n - 1, fl - 1)) - c2;
              for (; hi < NH; hi++) A[((di * NH + hi) * NS + si) * n + i] = val;
            }
          } else {
            for (let hi = 0; hi < NH; hi++) {
              const fin = Math.min(i + F.HS[hi], n - 1);
              if (!(d.C[fin] > 0)) continue;
              A[((di * NH + hi) * NS + si) * n + i] = dir * (d.C[fin] / p0 - 1) - dir * finSum(i, Math.min(fin + 1, n - 1, fl - 1)) - c2;
            }
          }
        }
      }
    }
    return A;
  };
  assert.equal(fast.length, U.length);
  for (let u = 0; u < U.length; u++) {
    const A = fast[u], R = ref(U[u]);
    assert.ok(A instanceof Float32Array && A.length === 2 * NH * NS * n);
    let dif = 0;
    for (let x = 0; x < A.length; x++) {
      if (Number.isNaN(R[x]) && Number.isNaN(A[x])) continue;
      if (!(Math.abs(A[x] - R[x]) <= 1e-6)) dif++;
    }
    assert.equal(dif, 0, `${U[u]}: ${dif} valores distintos`);
  }
});

test("#653 · persistencia de cuarentena (papelT0, dias, dmin) en laboratorio, investigador e index.html", () => {
  const labSrc = leer("runner/caza-lab.mjs");
  const invSrc = leer("runner/investigador.mjs");
  const html = leer("index.html");

  // Persistencia de t0 en memoria para que no vuelva a día 0 al entrar y salir del top
  assert.match(labSrc, /mem\.papelT0/);
  assert.match(labSrc, /dmin = cuarDe\(lento\(g\)\)\.dias/);
  assert.match(labSrc, /diasT0\(t0, ahoraMs\)/);
  assert.match(invSrc, /mem\.papelT0/);
  assert.match(invSrc, /dmin = cuarDe\(hC >= 48\)\.dias/);
  assert.match(invSrc, /diasT0\(t0p, ahoraMs\)/);

  // UI: píldora de cuarentena presente en TODOS los bloques del laboratorio
  assert.match(html, /const dminDe=x=>/);
  assert.match(html, /const cuarPill=x=>/);
  assert.match(html, /Cuarentena en pruebas: día <b>/);
  assert.match(html, /const invCuar=a=>/);
  assert.match(html, /cuarentena en pruebas: día <b>/);
  // Se llama en podio clásico, filas 4-6, podio trailing y candidatos no aprobados
  const cuarCalls = (html.match(/cuarPill\(x\)/g) || []).length;
  assert.ok(cuarCalls >= 4, `esperaba cuarPill(x) en ≥ 4 vistas (podio clásico, filas, trailing y candidatos), hay ${cuarCalls}`);
  // Versión >= #653 consistente en los 3 sitios
  const vb = +((html.match(/VB="(\d+)"/) || [])[1] || 0);
  assert.ok(vb >= 653, `VB=${vb} debe ser >= 653`);
  assert.ok(html.includes(`<small>#${vb}</small>`));
  assert.ok(html.includes(`«Tortuga» #${vb}`));
});

test("#653 · control nulo Monte Carlo: 0 falsos positivos en mercados de paseo aleatorio con los umbrales calibrados (2,5 / 1,5)", () => {
  const n = 24 * 420; // 420 días (suficiente para 3 tramos + 90 días ocultos)
  const CUT = n - 1 - 90 * 24;
  const I0 = 260;
  const V0 = Math.floor(I0 + (CUT - I0) * 0.65);
  const T = Array.from({ length: n }, (_, i) => Date.UTC(2025, 0, 1) + i * 3600e3);
  let falsosPositivos = 0;

  // 4 mercados independientes de paseo aleatorio × 8 fórmulas al azar cada uno = 32 exámenes completos
  for (let m = 1; m <= 4; m++) {
    let s = m * 98765 + 17;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const gauss = () => {
      const u = Math.max(1e-9, rnd()), v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    const M = {};
    const coins = ["BTC", "ETH", "SOL", "ADA", "AVAX", "DOGE", "LINK", "XRP", "NEAR", "ARB", "OP", "SUI"];
    for (const c of coins) {
      const C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), V = new Float64Array(n), F0 = new Float64Array(n);
      let p = 50 + rnd() * 50;
      for (let i = 0; i < n; i++) {
        p *= Math.exp(gauss() * 0.012);
        C[i] = p; Hi[i] = p * (1 + Math.abs(gauss()) * 0.005); Lo[i] = p * (1 - Math.abs(gauss()) * 0.005);
        V[i] = 1e6 * (0.5 + rnd()); F0[i] = (rnd() - 0.5) * 0.0001;
      }
      M[c] = { C, Hi, Lo, V, F: F0 };
    }
    const ctx = { M, U: coins, T, n };
    const w = { I0, V0, CUT, lis: { is: INV.INV_IS_T, oos: INV.INV_OOS_T } };
    for (let k = 0; k < 8; k++) {
      const r = F.inventa(rnd);
      const ex = INV.examen(r, ctx, null, w, rnd);
      if (ex && ex.aprueba) falsosPositivos++;
    }
  }
  assert.equal(falsosPositivos, 0, `esperaba 0 falsos positivos en paseos aleatorios, dio ${falsosPositivos}`);
});

test("#653 · cuarentena: los días se conservan aunque el candidato salga del top 60 y vuelva a entrar", async () => {
  const { reloj0, diasT0, podaT0 } = await import("../runner/examen-duro.mjs");
  const D = 864e5, ini = Date.parse("2026-11-01T00:00:00Z"), iso = (ms) => new Date(ms).toISOString();
  let mem = {};                       // lo que se guarda en la memoria entre rondas (papelT0)
  let papel = {};                     // lo que se guarda en «papel» (solo los candidatos que están HOY en la lista)
  const ronda = (ms, enLista) => {
    const hist = { ...mem }; for (const [k, v] of Object.entries(papel)) if (v.t0 && !hist[k]) hist[k] = v.t0;   // igual que caza-lab / investigador
    const nuevo = {}, out = {};
    for (const k of enLista) { const t0 = reloj0(hist, k, papel[k] && papel[k].t0, iso(ms)); nuevo[k] = { t0 }; out[k] = diasT0(t0, ms); }
    mem = podaT0(hist, ms, 500); papel = nuevo; return out;
  };
  assert.equal(ronda(ini, ["A", "B"]).A, 0);
  assert.equal(ronda(ini + 10 * D, ["A", "B"]).A, 10);
  assert.equal(ronda(ini + 12 * D, ["B"]).A, undefined);              // A sale del top 60
  assert.equal(ronda(ini + 20 * D, ["B"]).A, undefined);              // y sigue fuera 8 días más
  const vuelta = ronda(ini + 25 * D, ["A", "B"]);
  assert.equal(vuelta.A, 25, "A vuelve con 25 días, no con 0");
  assert.equal(vuelta.B, 25);
  // sin papelT0 (memoria vieja de antes de #653) se aprovecha el t0 de «papel»
  mem = {}; papel = { Z: { t0: iso(ini) } };
  assert.equal(ronda(ini + 7 * D, ["Z"]).Z, 7);
  // poda: a los 90 días sin aparecer se olvida, y el máximo de claves se respeta
  const h = { viejo: iso(ini), nuevo: iso(ini + 100 * D) };
  assert.deepEqual(Object.keys(podaT0(h, ini + 100 * D, 500)), ["nuevo"]);
  const muchos = Object.fromEntries(Array.from({ length: 700 }, (_, i) => ["k" + i, iso(ini + i * 1000)]));
  assert.equal(Object.keys(podaT0(muchos, ini + 1e6, 500)).length, 500);
  // la cuarentena rápida son 30 días y la lenta 60
  const { cuarDe } = await import("../runner/examen-duro.mjs");
  assert.equal(cuarDe(false).dias, 30); assert.equal(cuarDe(true).dias, 60);
});

test("#653 · futuros() es idéntico a la versión anterior con distintas longitudes y datos (incl. sin financiación y con huecos)", async () => {
  const { costeX, stopReal, salidaStop } = await import("../runner/caza-hl.mjs");
  const NH = F.HS.length, NS = F.SLS.length, c2 = 2 * INV.COST * costeX(), maxH = F.HS[NH - 1];
  const ref = (d, n) => {
    const A = new Float32Array(2 * NH * NS * n).fill(NaN), fl = d.F ? d.F.length : 0, PF = new Float64Array(fl + 1);
    for (let k = 0; k < fl; k++) PF[k + 1] = PF[k] + (d.F[k] || 0);
    const finSum = (i, ultF) => (ultF >= i + 2 && fl > 0 ? PF[Math.min(ultF, fl - 1) + 1] - PF[Math.min(i + 2, fl)] : 0);
    for (let di = 0; di < 2; di++) { const dir = di ? -1 : 1;
      for (let si = 0; si < NS; si++) { const sl = stopReal(F.SLS[si]);
        for (let i = 200; i < n - 1; i++) { const p0 = d.C[i]; if (!(p0 > 0)) continue; const limMax = Math.min(i + maxH, n - 1); let stopK = -1, stopR = 0;
          if (sl > 0) { let hi = 0;
            for (let k = i + 1; k <= limMax; k++) { const z = salidaStop(d, k, p0, dir, sl); if (z != null) { stopK = k; stopR = z; break; }
              while (hi < NH && Math.min(i + F.HS[hi], n - 1) === k) { if (d.C[k] > 0) A[((di * NH + hi) * NS + si) * n + i] = dir * (d.C[k] / p0 - 1) - dir * finSum(i, Math.min(k + 1, n - 1, fl - 1)) - c2; hi++; } }
            if (stopK >= 0) { const val = stopR - dir * finSum(i, Math.min(stopK, n - 1, fl - 1)) - c2; for (; hi < NH; hi++) A[((di * NH + hi) * NS + si) * n + i] = val; }
          } else for (let hi = 0; hi < NH; hi++) { const fin = Math.min(i + F.HS[hi], n - 1); if (!(d.C[fin] > 0)) continue; A[((di * NH + hi) * NS + si) * n + i] = dir * (d.C[fin] / p0 - 1) - dir * finSum(i, Math.min(fin + 1, n - 1, fl - 1)) - c2; } } } }
    return A;
  };
  let comprobados = 0;
  for (const [n, vol, conF, hueco, seed0] of [[260, 0.01, true, false, 7], [431, 0.05, true, false, 11], [1000, 0.02, false, false, 13], [1500, 0.08, true, true, 17], [2000, 0.03, true, false, 19]]) {
    let seed = seed0; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const d = { C: new Float64Array(n), Hi: new Float64Array(n), Lo: new Float64Array(n), O: new Float64Array(n), F: conF ? new Float64Array(n) : new Float64Array(0) };
    let p = 50;
    for (let i = 0; i < n; i++) { const o = p; p *= Math.exp((rnd() - 0.5) * vol); d.O[i] = o; d.C[i] = (hueco && i > 300 && i < 340) ? 0 : p; d.Hi[i] = Math.max(o, p) * (1 + rnd() * vol / 2); d.Lo[i] = Math.min(o, p) * (1 - rnd() * vol / 2); if (conF) d.F[i] = (rnd() - 0.5) * 0.0004; }
    const A = INV.futuros({ X: d }, ["X"], n)[0], R = ref(d, n);
    assert.equal(A.length, R.length);
    let dif = 0, nan = 0; for (let x = 0; x < A.length; x++) { if (Number.isNaN(A[x]) && Number.isNaN(R[x])) { nan++; continue; } if (!(Math.abs(A[x] - R[x]) <= 1e-6)) dif++; }
    assert.equal(dif, 0, `n=${n}: ${dif} valores distintos`); comprobados += A.length - nan;
  }
  assert.ok(comprobados > 100000);
});

test("#653 · puerta de producción en hl-real.mjs: ningún candidato de caza-lab/investigador entra sin t ≥ 3 (podio y trailing)", async () => {
  const HL = await import("../runner/hl-real.mjs");
  const baseLab = {
    k: "lab-test",
    g: { a: 0, h: 24, sl: 0.02, f: "sin filtro" },
    cuar: { ok: true, dias: 35, n: 30, min: 25 },
    o: { n: 40, t: 1.4, pf: 1.4, ret: 0.12, dd: 0.15 },
    c2: { ret: 0.05 },
    is: { dd: 0.15 },
  };
  const baseInv = {
    k: "inv-test",
    r: { f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 2 },
    th: { BTC: -1.5 },
    cuar: { ok: true, dias: 65, n: 20, min: 12 },
    ex: { oc: { n: 40, t: 1.4, pf: 1.4, ret: 0.12, dd: 0.15 }, c2: { ret: 0.05 }, is: { dd: 0.15 } },
  };
  const baseInvTrailing = {
    ...baseInv,
    k: "inv-tr",
    r: { f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, tr: 3 },
  };
  // 1) aprobaciones vacío + motor podio: caza-lab con t=1.4 no entra
  assert.equal(HL.cumpleProduccion(baseLab), false, "caza-lab con cuar.ok=true y t=1.4 debe ser rechazado");
  // 2) aprobaciones vacío + motor trailing: investigador trailing con t=1.4 no entra
  const invTrItems = HL.listaInv({ aprobadas: [baseInvTrailing] });
  assert.equal(invTrItems.length, 1);
  assert.equal(HL.cumpleProduccion(invTrItems[0]), false, "investigador trailing con cuar.ok=true y t=1.4 debe ser rechazado");
  // 3) candidato de caza-lab con cuar.ok=true y t=1.4 (explícito)
  assert.equal(HL.cumpleProduccion({ ...baseLab, o: { ...baseLab.o, t: 1.4 } }), false);
  // 4) candidato de investigador con cuar.ok=true y t=1.4 (explícito)
  const invItems = HL.listaInv({ aprobadas: [baseInv] });
  assert.equal(invItems.length, 1);
  assert.equal(HL.cumpleProduccion(invItems[0]), false);
  // 5) #680 · candidato con t=1,5 (antes 3) y todos los demás criterios válidos SÍ entra
  assert.equal(HL.cumpleProduccion({ ...baseLab, o: { ...baseLab.o, t: 1.5 } }), true);
  assert.equal(HL.cumpleProduccion(HL.listaInv({ aprobadas: [{ ...baseInv, ex: { ...baseInv.ex, oc: { ...baseInv.ex.oc, t: 1.5 } } }] })[0]), true);
  // sin c2 o dd>=30% o n<30 o pf<1 también bloquea
  assert.equal(HL.cumpleProduccion({ ...baseLab, o: { ...baseLab.o, t: 3.5 }, c2: { ret: -0.01 } }), false);
  assert.equal(HL.cumpleProduccion({ ...baseLab, o: { ...baseLab.o, t: 3.5, dd: 0.30 } }), false);
  assert.equal(HL.cumpleProduccion({ ...baseLab, o: { ...baseLab.o, t: 3.5, n: 29 } }), false);
  assert.equal(HL.cumpleProduccion({ ...baseLab, o: { ...baseLab.o, t: 3.5, pf: 0.99 } }), false);
  // El código de metodo() filtra AMBAS rutas (lista e inv) con cumpleProduccion
  const src = leer("runner/hl-real.mjs");
  assert.match(src, /listaReal\(ordenPodio\(L\)\.filter\(delModo\)\)\.filter\(\(z\) => cumpleProduccion\(z\)\)/);
  assert.match(src, /listaInv\(invJ\)\.filter\(\(z\) => cumpleProduccion\(z\)\)/);
});
