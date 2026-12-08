// v2.0 · #571 · 2G · resume los controles sintéticos: tasas de falsos positivos (aprobar sin ventaja) y de falsos negativos (no aprobar con ventaja),
// con intervalos de confianza EXACTOS (Clopper-Pearson) y cuántas simulaciones harían falta para demostrar una tasa de falsos positivos < 5 %.
// Uso: node tests/r6/resumen-controles.mjs archivo1.txt [archivo2.txt …]   (líneas «RESULTADO {…}»)
import { readFileSync } from "node:fs";
import { grupoDe } from "./hl-mercados.mjs";

// P(X ≤ k) con X ~ Binomial(n, p)
export function binCdf(k, n, p) { if (k < 0) return 0; if (k >= n) return 1; let s = 0, t = Math.pow(1 - p, n); for (let i = 0; i <= k; i++) { s += t; t = (t * (n - i) / (i + 1)) * (p / (1 - p)); } return Math.min(1, s); }
const biseca = (f, lo = 0, hi = 1) => { for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m)) hi = m; else lo = m; } return (lo + hi) / 2; };
// intervalo exacto al 95 % (dos colas) y cota superior de una cola al 95 %
export function clopper(k, n) { if (!n) return { lo: 0, hi: 1, hi1: 1 };
  const lo = k === 0 ? 0 : biseca((p) => 1 - binCdf(k - 1, n, p) >= 0.025), hi = k === n ? 1 : biseca((p) => binCdf(k, n, p) <= 0.025), hi1 = k === n ? 1 : biseca((p) => binCdf(k, n, p) <= 0.05);
  return { lo, hi, hi1 }; }
// cuántas simulaciones hacen falta para que la cota superior (una cola, 95 %) quede por debajo de 5 %, si la tasa real fuera la observada
export function nNecesario(k, n, objetivo = 0.05) { const p = n ? k / n : 0; if (p >= objetivo) return null; for (let m = 10; m <= 100000; m = Math.ceil(m * 1.05)) { const km = Math.round(p * m); if (clopper(km, m).hi1 < objetivo) return m; } return null; }
const pc = (x) => (x * 100).toFixed(1).replace(".", ",") + " %";

export function resume(lineas) { const R = lineas.map((l) => { try { return JSON.parse(l.replace(/^.*?RESULTADO /, "")); } catch (e) { return null; } }).filter((x) => x && x.tipo), T = {};
  for (const x of R) { const g = grupoDe(x.tipo) || x.grupo; (T[x.tipo] = T[x.tipo] || { grupo: g, n: 0, aprueba: 0, listos: 0, semillas: [] }); const t = T[x.tipo]; t.n++; t.semillas.push(x.seed); if (x.aprobados22 > 0 || x.aprobadosHoy > 0) t.aprueba++; if (x.listos > 0) t.listos++; }
  const filas = Object.entries(T).map(([tipo, t]) => { const ci = clopper(t.aprueba, t.n), cl = clopper(t.listos, t.n); return { tipo, ...t, tasa: t.aprueba / t.n, ci, tasaListos: t.listos / t.n, ciListos: cl }; });
  const sin = filas.filter((f) => f.grupo === "sin ventaja"), con = filas.filter((f) => f.grupo === "con ventaja"), suma = (L, k) => L.reduce((a, f) => a + f[k], 0);
  const fpK = suma(sin, "aprueba"), fpN = suma(sin, "n"), fpL = suma(sin, "listos"), dK = suma(con, "aprueba"), dN = suma(con, "n");
  return { filas, falsosPositivos: { k: fpK, n: fpN, tasa: fpN ? fpK / fpN : null, ci: clopper(fpK, fpN), nNecesario: nNecesario(fpK, fpN), listos: { k: fpL, ci: clopper(fpL, fpN) } },
    potencia: { k: dK, n: dN, tasa: dN ? dK / dN : null, ci: clopper(dK, dN) }, falsosNegativos: { k: dN - dK, n: dN, tasa: dN ? (dN - dK) / dN : null, ci: clopper(dN - dK, dN) } }; }

if (process.argv[1] && process.argv[1].endsWith("resumen-controles.mjs")) { const L = process.argv.slice(2).flatMap((f) => readFileSync(f, "utf8").split("\n")).filter((l) => l.includes("RESULTADO")), S = resume(L);
  for (const f of S.filas.sort((a, b) => a.grupo.localeCompare(b.grupo) || a.tipo.localeCompare(b.tipo))) console.log(`${f.grupo.padEnd(12)} ${f.tipo.padEnd(22)} n=${String(f.n).padStart(3)}  aprueba ${f.aprueba}/${f.n} = ${pc(f.tasa)} [IC95 ${pc(f.ci.lo)} – ${pc(f.ci.hi)}]  · pasan cuarentena ${f.listos}/${f.n}`);
  const F = S.falsosPositivos, P = S.potencia; console.log(`\nFALSOS POSITIVOS (sin ventaja, agregados): ${F.k}/${F.n} = ${pc(F.tasa)} · IC95 ${pc(F.ci.lo)} – ${pc(F.ci.hi)} · cota superior (una cola) ${pc(F.ci.hi1)} · pasan la cuarentena: ${F.listos.k}/${F.n} (cota ${pc(F.listos.ci.hi1)})`);
  console.log(`Simulaciones necesarias para demostrar < 5 % con la tasa observada: ${F.nNecesario ?? "no se puede (la tasa observada ya es ≥ 5 %)"}`);
  console.log(`POTENCIA (con ventaja, agregados): ${P.k}/${P.n} = ${pc(P.tasa)} · IC95 ${pc(P.ci.lo)} – ${pc(P.ci.hi)} · falsos negativos ${pc(S.falsosNegativos.tasa)}`); }
