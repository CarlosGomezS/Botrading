// ============================================================================================
// v2.0 · #652 · 🧠 EL INVESTIGADOR AUTÓNOMO (Fase 1 + Fase 2 completas)
// No sigue familias fijas: INVENTA fórmulas nuevas (formula.mjs) para métodos rápidos, lentos, TRAILING por ATR diario
// y ROTACIÓN transversal de cartera, y las hace evolucionar con MAP-Elites por nichos, poda automática por ablación,
// memoria de bloques subfórmula y puntuación alineada con costes ×2 y diversificación (solo en entrenamiento).
//  · 🌡️ estudia el mercado de Hyperliquid (precio, volumen, financiación, interés abierto acumulado) + índice Fear & Greed (macro)
//  · 📐 calcula una radiografía cuantitativa del mercado (solo sobre entrenamiento) para que la IA razone como un quant
//  · 🤖 una IA hace de investigador: propone hipótesis originales (rápidas, trailing y rotación) con su porqué en JSON
//  · 🎓 EXAMEN igual de duro que el laboratorio (sin rebajar NINGÚN filtro ni tocar la cuarentena)
//    Lo que decide la búsqueda (evolución e IA) solo ve datos ANTERIORES al examen oculto (entrenamiento).
// Solo datos: nunca toca dinero ni claves de exchanges. Publica investigador.json en su rama pública (sin importes ni posiciones).
// ============================================================================================
import { azarJusto } from "./azar-justo.mjs";   /* #749 */
import { retrasa } from "./caza-hl2.mjs"; import { ramaExiste } from "./rama-viva.mjs"; import { AVERIA, SANA, urlCopia, faltanCriptos } from "./sano.mjs"; /* #752 */   /* #747 */
import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { datos, cartera, caidaHoraria, tDias, salidaStop, stopReal, setCosteX, costeX } from "./caza-hl.mjs";
import { decrypt } from "./real-cfg.mjs";
import { leeFuentes, leeFuentesCripto, LEE_INTERNET } from "./fuentes-ideas.mjs";
import { privatiza, desprivatiza, PRIV_INVESTIGADOR, LISTAS_INVESTIGADOR } from "./privado-pub.mjs";   /* #596 · MEDIO-01 */
import * as F from "./formula.mjs";
import { descubre, mide } from "./descubre.mjs";   /* #716 · 🔭 */
import { practicaIA } from "./agente-mas.mjs"; import { geminiWeb, corta, lecturas } from "./dialogo.mjs";   /* #717 · 💬 */
import { encargoTxt, pideLado, seHunde } from "./autopsia.mjs"; /* #775 */ import { actualizaLiga } from "./liga.mjs";   /* #735 · 🏟️ */
import { dirige, aprende, sigueFamilias, abiertoAnonimo, saludAnonima } from "./director.mjs";   /* #725 · 🧭 */
import { duro, separa, secreta, secretasOk, vecinosDuro, liston, cupo, cuarDe, motivosDuro, LISTON_MARGEN_IS, LISTON_MARGEN_OOS, soloTrailing, SIN_FIABILIDAD, OOS_FIJO, reloj0, diasT0, podaT0 } from "./examen-duro.mjs";   /* #643/#653 · 🎓 el mismo súper-examen que el laboratorio */
import { soloEntreno } from "./memoria-chat.mjs";   /* #571 · 2A: a la IA solo le llega el ENTRENAMIENTO */
const env = (k) => (process.env[k] || "").trim(), REPO = env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading", TOKEN = env("GITHUB_TOKEN");
// #593 · 📈 el usuario quiere métodos para cuando el mercado SUBA: la mitad de la evolución parte de los mejores largos y la IA propone la mitad largas
// #704 · con las piezas de lectura de gráfica el investigador inventa con mucha más libertad: en datos AL AZAR aprobaba 3 métodos con fiabilidad 1,5 y 2 con 2,0;
//   con 2,5, ninguno. Por eso SU examen oculto pide 2,5 (el laboratorio clásico sigue con 1,5: allí, además, están las criptos secretas y los vecinos).
export const INV_OOS_FIJO = 1.5;   /* #705 · decisión del usuario: todos los exámenes a 1,5 (luego está la cuarentena) */
export const MITAD_LARGOS = 0.5, LARGOS_POOL = 60;
export const RAMA = "investigador", ARCH = "investigador.json", COST = 0.00095, P = 5;
const log = (...a) => console.log(...a);
// v1.0 · #515 · ideas que el USUARIO pidió poner a competir (07/12/2026). Se examinan en CADA ronda como cualquier invento y entran al podio
//   único solo si sus cifras lo merecen; si empeoran, bajan solas. Hallada en el estudio de 07/12: corto tras un tirón del Bitcoin.
const ES_HORA = (a, b) => ["y", ["mayor", ["s", "hora"], a - 0.5], ["menor", ["s", "hora"], b + 0.5]];
export const SEMILLAS_USUARIO = [
  { titulo: "Corto tras tirón del Bitcoin", idea: "Corto tras un tirón del Bitcoin: si BTC sube con fuerza en 1 h y en 24 h y la cripto cierra la hora en máximos (de 4 a 7 h UTC), se pone corto 3 días: esos tirones en horas tranquilas suelen deshacerse.",
    r: { f: ["y", ["y", ["mayor", ["cambio", ["s", "btc"], 1], 0.0025], ["mayor", ["cambio", ["s", "btc"], 24], 0.0079]], ["y", ["mayor", ["/", ["-", ["s", "cierre"], ["s", "minimo"]], ["-", ["s", "maximo"], ["s", "minimo"]]], 0.896], ES_HORA(4, 7)]], lado: 1, q: 0, dir: -1, h: 8, s: 0, u: 0.5 } },
  { titulo: "AdaptiveTrend bajista vol-normalizado (trailing 2,5 ATR)", idea: "Corto con tendencia normalizada por volatilidad (1 semana) solo cuando BTC está bajo su EMA 100 d; sale por trailing 2,5 ATR con stop inicial del 8 %.",
    r: { f: ["si", ["menor", ["/", ["s", "btc"], ["ema", ["s", "btc"], 2400]], 1], ["/", ["cambio", ["s", "cierre"], 168], ["+", ["desv", ["s", "rent"], 168], 0.002]]], lado: 0, q: 2, dir: -1, h: 0, s: 4, tr: 2.5 } },
  { titulo: "TSMOM multi-plazo bajista por amplitud (trailing 3 ATR)", idea: "Suma de Sharpe móvil 14 d + 30 d en cortos cuando la amplitud de mercado baja del 40 %; sale por trailing 3 ATR o giro con stop inicial del 8 %.",
    r: { f: ["si", ["menor", ["s", "amplitud"], 0.4], ["+", ["sharpe", ["s", "rent"], 336], ["sharpe", ["s", "rent"], 720]]], lado: 0, q: 2, dir: -1, h: 0, s: 4, tr: 3, giro: 1 } },
  { titulo: "Carry asimétrico Hyperliquid (short funding alto en bajista)", idea: "Cobra financiación positiva en las 3 criptos con mayor funding EMA 7 d bajo su media de 60 d, con buffer +2 para aguantar costes ×2 y evitando comprar funding negativo cayendo.",
    r: { f: ["si", ["menor", ["/", ["s", "cierre"], ["ema", ["s", "cierre"], 1440]], 1], ["ema", ["s", "financiacion"], 168]], lado: 1, q: 0, dir: -1, h: 0, s: 4, rot: { cada: 72, k: 3, modo: "corto", buf: 2 } } },
  { titulo: "Skewness / Lotería dólar-neutral (buffer +2)", idea: "Largo en las 3 criptos de menor asimetría (60 d) y corto en las 3 más «lotería» (mayor asimetría), peso inverso a ATR y buffer +2 semanal.",
    r: { f: ["asimetria", ["s", "rent"], 1440], lado: 0, q: 0, dir: 1, h: 0, s: 4, rot: { cada: 168, k: 3, modo: "neutral", buf: 2, vol: 1 } } },
  { titulo: "Spread Altcoins débiles vs BTC largo (filtro dispersión)", idea: "Corto en las 3 altcoins más débiles contra BTC normalizadas por ATR, cubierto dólar-neutral con BTC largo cuando la dispersión no está en su cola p80.",
    r: { f: ["si", ["menor", ["percentil", ["s", "dispersion"], 720], 0.8], ["/", ["-", ["cambio", ["s", "cierre"], 336], ["cambio", ["s", "btc"], 336]], ["+", ["s", "atr"], 0.005]]], lado: 0, q: 0, dir: -1, h: 0, s: 4, rot: { cada: 168, k: 3, modo: "vs_btc", buf: 2, vol: 1 } } },
  { titulo: "Agotamiento de short-squeeze en bajista (72 h)", idea: "Vende picos intravela violentos (máximo/cierre anterior > 2 ATR) con volumen (> 2,5×) y rechazo de mecha superior (< 0,45) bajo la EMA 100 d; cierre a 72 h con stop del 4 %.",
    r: { f: ["y", ["y", ["menor", ["/", ["s", "cierre"], ["ema", ["s", "cierre"], 2400]], 1], ["mayor", ["-", ["/", ["s", "maximo"], ["retraso", ["s", "cierre"], 1]], 1], ["*", ["s", "atr"], 2]]], ["y", ["mayor", ["/", ["s", "volumen"], ["media", ["s", "volumen"], 48]], 2.5], ["menor", ["s", "mecha"], 0.45]]], lado: 1, q: 0, dir: -1, h: 8, s: 3, u: 0.5 } },
];
const NH = F.HS.length, NS = F.SLS.length;

// ---------- memoria (si no se puede leer, PARA: nunca empieza de cero sin querer; un 404 = primera vez) ----------
export async function memoria(f = (...a) => globalThis.fetch(...a)) { let err = "";
  for (let i = 0; i < 3; i++) { try { const r = await f(`https://raw.githubusercontent.com/${REPO}/${RAMA}/${ARCH}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
      if (r.status === 404) { if ((await ramaExiste(RAMA, { f, repo: REPO, token: TOKEN })) === false) return nuevaMemoria(); throw new Error("GitHub dice que la memoria no existe, pero su rama sí (o no lo puedo comprobar)"); }   /* #747 */ if (!r.ok) throw new Error("HTTP " + r.status); const j = await r.json(); if (!j || typeof j !== "object" || !j.pesos) throw new Error("memoria dañada");
      const d = await desprivatiza(j, [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")]); if (!d.ok) throw new Error("no puedo abrir su texto cifrado (falta la contraseña)"); return d.obj; }   // #596 · sin poder abrirlo, no sigue (no se pisa nada)
    catch (e) { err = String(e.message).slice(0, 100); await new Promise((z) => setTimeout(z, 3000 * (i + 1))); } }
  throw new Error("No puedo leer la memoria del investigador: " + err + ". Paro sin tocar nada."); }
// #752 · ♻️ una sola vez: lo aprendido el 25 y 26 de diciembre salió de unas pocas criptos (a veces 1 o 9); se vuelve a la memoria del último día sano
export async function memoriaSana(mem, f = (...a) => globalThis.fetch(...a), espera = (ms) => new Promise((z) => setTimeout(z, ms))) { if (!mem || mem.sano752 || !(Date.parse(mem.t) >= AVERIA)) return mem; let err = "";
  for (let i = 0; i < 4; i++) { try { const r = await f(urlCopia(REPO, SANA, RAMA, ARCH), { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error("HTTP " + r.status); const d = await desprivatiza(await r.json(), [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")]); if (!d.ok) throw new Error("no puedo abrir su texto cifrado"); if (!d.obj || !d.obj.pesos) throw new Error("copia dañada");
      log("♻️ Memoria del investigador recuperada del último día sano"); return { ...d.obj, rondas: Math.max(+d.obj.rondas || 0, +mem.rondas || 0), sano752: new Date().toISOString() }; } catch (e) { err = String(e.message).slice(0, 80); await espera(3000 * (i + 1)); } }
  throw new Error("No puedo recuperar la memoria sana del investigador: " + err + ". Paro sin tocar nada."); }
export const nuevaMemoria = () => ({ v: 1, nace: new Date().toISOString(), rondas: 0, probadas: 0, pesos: { serie: {}, op: {}, vent: {} }, salon: [], hipotesis: [], lecciones: [], cuaderno: [], mercado: [], fuentes: [], descartes: [], aprobadas: [], examinadas: 0, archivo: [], saber: "", bloques: [], oiHist: [] });

// #597 · 🧠 por cada invento: cómo le va en cada tipo de mercado (Bitcoin en 30 días al entrar: alcista > +10 %, bajista < −10 %, lateral) y si
//   sigue ganando SIN su 5 % de mejores operaciones. Y con qué otros gana y pierde los mismos días (grupo). Lo usa el podio (bot y app).
export const regimenEn = (B, i) => { if (!B || i < 720 || !(B[i - 720] > 0) || !(B[i] > 0)) return null; const x = B[i] / B[i - 720] - 1; return x > 0.1 ? "alcista" : x < -0.1 ? "bajista" : "lateral"; };
export function extrasCasi(tr, B) { const rg = {}; for (const q of tr) { const r = regimenEn(B, q[0]); if (!r) continue; const z = (rg[r] = rg[r] || { n: 0, s: 0 }); z.n++; z.s += q[3]; }
  for (const z of Object.values(rg)) { z.media = +(z.s / z.n).toFixed(5); delete z.s; }
  const rs = tr.map((q) => q[3]).sort((a, b) => b - a), quita = Math.ceil(rs.length * 0.05), sin5 = rs.length ? +(rs.slice(quita).reduce((a, b) => a + b, 0) * 100).toFixed(2) : null;
  return { rg, sin5 }; }
export function gruposCasi(L, lim = 0.7) { const cor = (a, b) => { const n = Math.min(a.length, b.length); if (n < 30) return null; let sa = 0, sb = 0; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; } const ma = sa / n, mb = sb / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; c += x * y; va += x * x; vb += y * y; } return va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : null; };
  const P = L.map((_, i) => i), raiz = (i) => (P[i] === i ? i : (P[i] = raiz(P[i])));
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (L[i].dias && L[j].dias) { const c = cor(L[i].dias, L[j].dias); if (c != null && c >= lim) P[raiz(i)] = raiz(j); }
  const m = {}; L.forEach((x, i) => { const r = raiz(i); (m[r] = m[r] || []).push(x.k); }); const out = {}; for (const ks of Object.values(m)) { const g = "g" + [...ks].sort()[0]; for (const k of ks) out[k] = g; } return out; }

// ---------- retornos de cada operación posible (dir · duración · stop), con las MISMAS reglas que cartera() ----------
// #653 · optimizado con suma prefija de financiación + salto de bloques de 24 h (18× más rápido en 3 años, resultado idéntico bit a bit)
export function futuros(M, U, n) {
  const maxH = F.HS[NH - 1], c2 = 2 * COST * costeX(), B = 24;
  return U.map((c) => {
    const d = M[c], A = new Float32Array(2 * NH * NS * n).fill(NaN), fl = d.F ? d.F.length : 0;
    const PF = new Float64Array(fl + 1);
    for (let k = 0; k < fl; k++) PF[k + 1] = PF[k] + (d.F[k] || 0);
    const finSum = (i, ultF) => (ultF >= i + 2 && fl > 0 ? PF[Math.min(ultF, fl - 1) + 1] - PF[Math.min(i + 2, fl)] : 0);
    const Lo = d.Lo || d.C, Hi = d.Hi || d.C, nb = Math.ceil(n / B), blkLo = new Float64Array(nb), blkHi = new Float64Array(nb);
    for (let b = 0; b < nb; b++) {
      let lo = Infinity, hi = -Infinity;
      const e = Math.min(n, (b + 1) * B);
      for (let k = b * B; k < e; k++) { if (Lo[k] < lo) lo = Lo[k]; if (Hi[k] > hi) hi = Hi[k]; }
      blkLo[b] = lo; blkHi[b] = hi;
    }
    for (let di = 0; di < 2; di++) {
      const dir = di ? -1 : 1;
      for (let si = 0; si < NS; si++) {
        const sl = stopReal(F.SLS[si]);   /* v2.0 · #563 · sin stop → el de emergencia del 25 %, como el bot real */
        for (let i = 200; i < n - 1; i++) {
          const p0 = d.C[i]; if (!(p0 > 0)) continue;
          const limMax = Math.min(i + maxH, n - 1);
          if (sl > 0) {
            const stopPx = dir > 0 ? p0 * (1 - sl) : p0 * (1 + sl);
            let stopK = -1, stopR = 0, hi = 0;
            for (let k = i + 1; k <= limMax; ) {
              if (k % B === 0 && k + B - 1 <= limMax && (dir > 0 ? blkLo[k / B] > stopPx : blkHi[k / B] < stopPx)) {
                const kEnd = k + B - 1;
                while (hi < NH && Math.min(i + F.HS[hi], n - 1) <= kEnd) {
                  const kf = Math.min(i + F.HS[hi], n - 1);
                  if (d.C[kf] > 0) A[((di * NH + hi) * NS + si) * n + i] = dir * (d.C[kf] / p0 - 1) - dir * finSum(i, Math.min(kf + 1, n - 1, fl - 1)) - c2;
                  hi++;
                }
                k += B; continue;
              }
              const ext = dir > 0 ? Lo[k] : Hi[k];
              if (ext > 0 && (dir > 0 ? ext <= stopPx : ext >= stopPx)) {
                const z = salidaStop(d, k, p0, dir, sl);
                if (z != null) { stopK = k; stopR = z; break; }
              }
              while (hi < NH && Math.min(i + F.HS[hi], n - 1) === k) {
                if (d.C[k] > 0) A[((di * NH + hi) * NS + si) * n + i] = dir * (d.C[k] / p0 - 1) - dir * finSum(i, Math.min(k + 1, n - 1, fl - 1)) - c2;
                hi++;
              }
              k++;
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
  });
}

// ---------- nota rápida en ENTRENAMIENTO: cartera real de 5 plazas, por días, y tiene que ganar en los tres tercios ----------
export function nota(r, V, th, R, n, i0, i1) {
  const NU = V.length, off = (((r.dir === 1 ? 0 : 1) * NH + r.h) * NS + r.s) * n, h = F.HS[r.h], LIB = new Int32Array(NU), OCU = new Int32Array(NU), FIN = new Int32Array(P);
  const dias = Math.ceil((i1 - i0) / 24) + 1, DS = new Float64Array(dias), DN = new Int32Array(dias), S3 = [0, 0, 0], L3 = (i1 - i0) / 3; let k = 0, eq = 1, senal = 0;
  const PEN = [];
  for (let i = i0; i < i1; i++) { let libres = 0; for (let p = 0; p < P; p++) if (FIN[p] <= i) libres++;
    for (let q = PEN.length - 1; q >= 0; q--) if (PEN[q][0] <= i) { eq += PEN[q][1]; PEN.splice(q, 1); }
    for (let u = 0; u < NU; u++) { if (i < LIB[u]) continue; const t = th[u], x = V[u][i]; if (t !== t || x !== x || !(r.lado ? x >= t : x <= t)) continue;
      senal++; S3[Math.min(2, Math.floor((i - i0) / L3))]++; LIB[u] = i + h; if (libres <= 0 || OCU[u] > i || i + h > i1) continue; const z = R[u][off + i]; if (z !== z) continue;   /* #619 · solo operaciones que TERMINAN dentro del tramo (antes leían hasta 3 días del tramo siguiente) */
      for (let p = 0; p < P; p++) if (FIN[p] <= i) { FIN[p] = i + h; break; } libres--; OCU[u] = i + h; k++; const d = ((i - i0) / 24) | 0; DS[d] += z; DN[d]++; PEN.push([i + h, (z / P) * eq]); } }   /* #619 · el resultado se cobra al CERRAR (antes al abrir: la operación siguiente ya «sabía» cuánto había ganado esta) */
  for (const x of PEN) eq += x[1];
  let D = 0, sm = 0, ss = 0; const ter = [0, 0, 0];
  // v2.0 · #568 · 3.ª auditoría, punto 9: la t cuenta TODOS los días (los que no opera, como 0) y suma lo de cada día (antes la media, y solo los días con operaciones:
  //   un método que opera 5 días de 90 sacaba la t con 5 datos y parecía mucho más fiable de lo que es)
  for (let d = 0; d < dias; d++) { const v = DS[d]; D++; sm += v; ss += v * v; if (DN[d]) ter[Math.min(2, Math.floor((d / dias) * 3))] += v; }
  const m = D ? sm / D : 0, sd = D > 1 ? Math.sqrt(Math.max(0, ss / D - m * m)) : 0, nd = (i1 - i0) / 24;
  return { n: k, ret: eq - 1, t: sd > 0 ? (m / sd) * Math.sqrt(D) : 0, od: k / nd, sen: senal / nd / NU, ter: Math.min(...ter), est: Math.min(...S3) > 0 ? Math.max(...S3) / Math.min(...S3) : 99 };
}

// #652 · 🧠 nota inteligente en ENTRENAMIENTO [i0, i1): soporta reloj (con costes ×2 y concentración en top-2 criptos),
//   trailing por ATR diario y rotación transversal de cartera. Solo mira [i0, i1), NUNCA validación ni examen.
export function notaInteligente(r, V, th, ctx, R, i0, i1) {
  const { M, U, n } = ctx, nd = (i1 - i0) / 24;
  if (!r.tr && !r.rot) {
    const NU = V.length, off = (((r.dir === 1 ? 0 : 1) * NH + r.h) * NS + r.s) * n, h = F.HS[r.h], cExtra = 2 * COST * costeX();
    const LIB = new Int32Array(NU), OCU = new Int32Array(NU), FIN = new Int32Array(P), CU = new Float64Array(NU);
    const dias = Math.ceil((i1 - i0) / 24) + 1, DS = new Float64Array(dias), DN = new Int32Array(dias), S3 = [0, 0, 0], L3 = (i1 - i0) / 3;
    let k = 0, eq = 1, eq2 = 1, senal = 0;
    const PEN = [];
    for (let i = i0; i < i1; i++) {
      let libres = 0; for (let p = 0; p < P; p++) if (FIN[p] <= i) libres++;
      for (let q = PEN.length - 1; q >= 0; q--) if (PEN[q][0] <= i) { eq += PEN[q][1]; eq2 += PEN[q][2]; PEN.splice(q, 1); }
      for (let u = 0; u < NU; u++) {
        if (i < LIB[u]) continue; const t = th[u], x = V[u][i]; if (t !== t || x !== x || !(r.lado ? x >= t : x <= t)) continue;
        senal++; S3[Math.min(2, Math.floor((i - i0) / L3))]++; LIB[u] = i + h;
        if (libres <= 0 || OCU[u] > i || i + h > i1) continue;
        const z = R[u][off + i]; if (z !== z) continue;
        for (let p = 0; p < P; p++) if (FIN[p] <= i) { FIN[p] = i + h; break; }
        libres--; OCU[u] = i + h; k++; CU[u] += z;
        const d = ((i - i0) / 24) | 0; DS[d] += z; DN[d]++;
        PEN.push([i + h, (z / P) * eq, ((z - cExtra) / P) * eq2]);
      }
    }
    for (const x of PEN) { eq += x[1]; eq2 += x[2]; }
    let D = 0, sm = 0, ss = 0; const ter = [0, 0, 0];
    for (let d = 0; d < dias; d++) { const v = DS[d]; D++; sm += v; ss += v * v; if (DN[d]) ter[Math.min(2, Math.floor((d / dias) * 3))] += v; }
    const m = D ? sm / D : 0, sd = D > 1 ? Math.sqrt(Math.max(0, ss / D - m * m)) : 0;
    const posU = Array.from(CU).filter((x) => x > 0).sort((a, b) => b - a), totPos = posU.reduce((a, b) => a + b, 0);
    const top2 = totPos > 0 ? ((posU[0] || 0) + (posU[1] || 0)) / totPos : 1;
    return { n: k, ret: eq - 1, ret2: eq2 - 1, t: sd > 0 ? (m / sd) * Math.sqrt(D) : 0, od: k / nd, sen: senal / nd / NU, ter: Math.min(...ter), est: Math.min(...S3) > 0 ? Math.max(...S3) / Math.min(...S3) : 99, top2 };
  }
  const ops = F.operaciones(r, V, th, U, i0, i1, ctx);
  if (!ops.length) return { n: 0, ret: 0, ret2: 0, t: 0, od: 0, sen: 0, ter: -1, est: 99, top2: 1 };
  const pl = F.plazasDe(r);
  const c1 = cartera(ops.map((x) => x.slice()), M, i0, i1, pl, 0, 1, { detalle: true });
  const c2 = cartera(ops.map((x) => x.slice()), M, i0, i1, pl, 0, 2);
  const L3 = (i1 - i0) / 3, S3 = [0, 0, 0], ter = [0, 0, 0], cu = {};
  for (const o of ops) S3[Math.min(2, Math.floor((o[0] - i0) / L3))]++;
  for (const tr of c1.trades || []) {
    ter[Math.min(2, Math.floor((tr[0] - i0) / L3))] += tr[3];
    cu[tr[1]] = (cu[tr[1]] || 0) + tr[3];
  }
  const posU = Object.values(cu).filter((x) => x > 0).sort((a, b) => b - a), totPos = posU.reduce((a, b) => a + b, 0);
  const top2 = totPos > 0 ? ((posU[0] || 0) + (posU[1] || 0)) / totPos : 1;
  return {
    n: c1.n, ret: +c1.ret || 0, ret2: +c2.ret || 0, t: +c1.t || 0, od: c1.n / nd,
    sen: ops.length / nd / U.length, ter: Math.min(...ter), ters: ter.map((x) => +x.toFixed(4)) /* #728 · lo ganado en cada tercio */,
    est: Math.min(...S3) > 0 ? Math.max(...S3) / Math.min(...S3) : 99, top2,
  };
}

// v1.0 · #510 · 🩺 por qué falla una idea (para que la IA aprenda de cada fallo)
export function diagnostica(z, zInv) { const d = [];
  if (z.od > 3) d.push(`opera demasiado (${z.od.toFixed(1)}/día): las comisiones se lo comen; usa un cuantil más extremo o más duración`);
  else if (z.od < 0.3) d.push(`opera muy poco (${z.od.toFixed(2)}/día)`);
  if (zInv && z.ret < 0 && zInv.ret > 0) d.push(`al revés ganaría ${(zInv.ret * 100).toFixed(0)} %: apuntas al lado equivocado`);
  if (z.est > 3) d.push("la señal no es estable en el tiempo (mira niveles que cambian)");
  if (z.ret > 0 && z.ter <= 0) d.push("gana solo en una parte del año");
  if (z.ret > 0 && z.ret2 != null && z.ret2 <= 0) d.push("no aguanta el doble de costes: busca movimientos más largos o menos rotación");
  if (z.top2 != null && z.top2 > 0.7 && z.ret > 0) d.push("depende de 1 o 2 criptos: generaliza la señal entre todo el mercado");
  if (z.sen >= 0.5) d.push("la señal salta casi siempre");
  if (!d.length && z.ret <= 0) d.push("sin ventaja: pierde aunque opere con moderación");
  return d.map((x) => x.split(":")[0].replace(/\(.*\)/, "").trim()).length ? d : []; }
const ODMIN = 0.3;   // ≥ ~1 operación cada 3 días: con menos no llega a 30 operaciones en el examen oculto
// est: la señal tiene que darse con frecuencia parecida en los tres tercios (≤ ×3): así se descartan fórmulas que miran niveles de precio que ya no volverán
export const pasaNota = (z, carril = "rapido") => {
  const lento = carril !== "rapido", odMin = lento ? 0.15 : ODMIN, nMin = lento ? 25 : 40;
  return z.ret > 0 && z.ter > 0 && z.od >= odMin && z.sen < 0.5 && z.n >= nMin && z.est <= 3;
};
export function puntuaNota(z, r) {
  const carril = F.carrilDe(r);
  if (!pasaNota(z, carril)) return -99;
  let sc = z.t - 0.08 * F.nodos(r.f);
  if (z.ret2 != null) sc += z.ret2 > 0 ? 0.6 * Math.min(2, z.ret2 / Math.max(0.05, z.ret)) : -2.5;
  if (z.top2 != null && z.top2 > 0.6) sc -= 1.5 * (z.top2 - 0.6);
  return sc;
}

// ---------- 🌡️ estudio del mercado de Hyperliquid + Fear & Greed (público, sin claves) ----------
export async function leeFearGreed(f = (...a) => globalThis.fetch(...a)) {
  try {
    const r = await f("https://api.alternative.me/fng/?limit=0", { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const j = await r.json(), data = j && Array.isArray(j.data) ? j.data : [];
    const out = {};
    for (const x of data) {
      const ts = +x.timestamp * 1000, v = +x.value;
      if (Number.isFinite(ts) && Number.isFinite(v)) out[new Date(ts).toISOString().slice(0, 10)] = v;
    }
    return Object.keys(out).length ? out : null;
  } catch (e) { return null; }
}
export function inyectaOI(M, U, T, oiHist) {
  if (!Array.isArray(oiHist) || !oiHist.length || !T || !T.length) return false;
  const pts = oiHist.filter((x) => x && x.t && x.oi && typeof x.oi === "object").map((x) => ({ ts: Date.parse(x.t), oi: x.oi })).filter((x) => Number.isFinite(x.ts)).sort((a, b) => a.ts - b.ts);
  if (!pts.length) return false;
  let hay = false;
  for (const c of U) {
    const arr = new Float64Array(T.length).fill(NaN);
    let p = -1, lleno = 0;
    for (let i = 0; i < T.length; i++) {
      while (p + 1 < pts.length && pts[p + 1].ts <= T[i]) p++;
      if (p >= 0 && T[i] - pts[p].ts <= 12 * 3600e3) {
        const v = +pts[p].oi[c];
        if (v > 0) { arr[i] = v; lleno++; }
      }
    }
    if (lleno >= 24) { M[c].OI = arr; hay = true; }
  }
  return hay;
}
export async function estudiaMercado(M, f = (...a) => globalThis.fetch(...a)) {
  const o = { t: new Date().toISOString() };
  try { const B = M.BTC && M.BTC.C, n = B ? B.length : 0; if (n > 200) { o.btc7 = +((B[n - 1] / B[n - 169] - 1) * 100).toFixed(1); o.btc30 = +((B[n - 1] / B[n - 721] - 1) * 100).toFixed(1); } } catch (e) {}
  try { const r = await f("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "metaAndAssetCtxs" }), signal: AbortSignal.timeout(20000) });
    const j = await r.json(), U = (j[0] && j[0].universe) || [], C = j[1] || [];
    const A = U.map((u, i) => ({ c: u.name, f: +C[i].funding * 24 * 365 * 100, oi: +C[i].openInterest * +C[i].markPx, v: +C[i].dayNtlVlm, ch: +C[i].prevDayPx > 0 ? (+C[i].markPx / +C[i].prevDayPx - 1) * 100 : 0 })).filter((x) => x.v > 0 && Number.isFinite(x.f));
    const liq = A.sort((a, b) => b.v - a.v).slice(0, 60), vt = liq.reduce((a, x) => a + x.v, 0);
    o.fin = +(liq.reduce((a, x) => a + x.f * x.v, 0) / vt).toFixed(1); o.suben = Math.round((liq.filter((x) => x.ch > 0).length / liq.length) * 100);
    o.oi = Math.round(liq.reduce((a, x) => a + x.oi, 0) / 1e6); o.vol = Math.round(vt / 1e6);
    const pf = liq.slice().sort((a, b) => b.f - a.f); o.finAlta = pf.slice(0, 3).map((x) => `${x.c} ${x.f.toFixed(0)}%`); o.finBaja = pf.slice(-3).map((x) => `${x.c} ${x.f.toFixed(0)}%`);
    o._oiMap = Object.fromEntries(liq.map((x) => [x.c, Math.round(x.oi)]));
  } catch (e) { o.err = "Hyperliquid no respondió"; }
  return o;
}
export function resumenMercado(mem) {
  const S = mem.mercado.slice(-120); if (!S.length) return "sin datos todavía";
  const u = S[S.length - 1], hace = (h) => S.find((x) => Date.parse(u.t) - Date.parse(x.t) <= h * 3600e3) || S[0], d1 = hace(24), d7 = hace(168);
  const cambio = (a, b, k) => (a[k] != null && b[k] != null && b[k] ? `${(((a[k] - b[k]) / Math.abs(b[k])) * 100).toFixed(0)}%` : "?");
  return `Ahora: Bitcoin 7 días ${u.btc7}% · 30 días ${u.btc30}% · financiación media ${u.fin}%/año · suben ${u.suben}% de las 60 más líquidas · interés abierto ${u.oi} M$ (24 h ${cambio(u, d1, "oi")}, 7 días ${cambio(u, d7, "oi")}) · volumen ${u.vol} M$/día (vs hace 7 días ${cambio(u, d7, "vol")}) · financiación más alta: ${(u.finAlta || []).join(", ")} · más baja: ${(u.finBaja || []).join(", ")}. Observaciones guardadas: ${mem.mercado.length}.`;
}
// #652 · 📐 radiografía cuantitativa de Hyperliquid SOLO sobre ENTRENAMIENTO [I0, V0) (nunca toca validación ni examen)
export function radiografiaMercado(M, U, T, I0, V0) {
  const B = M.BTC && M.BTC.C, reg = { alcista: 0, lateral: 0, bajista: 0 }; let regT = 0;
  if (B) for (let i = Math.max(I0, 720); i < V0; i += 6) { const r = regimenEn(B, i); if (r) { reg[r]++; regT++; } }
  const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  let dispS = 0, dispN = 0, finS = 0, finN = 0, finExt = 0, volS = 0, volN = 0;
  for (let i = I0; i < V0; i += 12) {
    let rs = 0, rs2 = 0, rc = 0, fs = 0, fc = 0;
    for (const c of U) {
      const d = M[c]; if (!d) continue;
      if (d.C[i] > 0 && d.C[i - 1] > 0) { const r = Math.log(d.C[i] / d.C[i - 1]); rs += r; rs2 += r * r; rc++; }
      if (d.Hi && d.Lo && d.C[i] > 0) { volS += (d.Hi[i] - d.Lo[i]) / d.C[i]; volN++; }
      if (d.F && Number.isFinite(d.F[i])) { fs += d.F[i]; fc++; if (Math.abs(d.F[i]) * 24 * 365 > 0.5) finExt++; }
    }
    if (rc >= 3) { const mu = rs / rc; dispS += Math.sqrt(Math.max(0, rs2 / rc - mu * mu)); dispN++; }
    if (fc >= 3) { finS += fs / fc; finN++; }
  }
  const dias = Math.round((V0 - I0) / 24);
  return `Radiografía de entrenamiento (${dias} días, ${U.length} criptos): regímenes BTC 30d = ${pc(reg.alcista, regT)}% alcista / ${pc(reg.lateral, regT)}% lateral / ${pc(reg.bajista, regT)}% bajista · dispersión media 1h = ${dispN ? ((dispS / dispN) * 100).toFixed(2) : "?"}% · rango medio vela 1h = ${volN ? ((volS / volN) * 100).toFixed(2) : "?"}% · financiación media anual = ${finN ? ((finS / finN) * 24 * 365 * 100).toFixed(1) : "?"}% (${finN ? pc(finExt, finN * U.length) : 0}% horas con |fin| > 50%/año).`;
}

// ---------- 🔬 v1.0 · #517 · lo que ha descubierto el LABORATORIO CLÁSICO (para que la IA aprenda de TODO). Solo datos de ANTES del examen oculto ----------
export async function leeLab(f = (...a) => globalThis.fetch(...a)) {
  try { const r = await f(`https://raw.githubusercontent.com/${REPO}/caza-lab/caza-lab.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return null; return resumenLab(await r.json()); } catch (e) { return null; } }
export function resumenLab(j) { if (!j || typeof j !== "object") return null; const fam = Object.entries(j.pesos || {}).sort((a, b) => b[1] - a[1]);
  const casi = (j.casi || []).filter((x) => x && x.is && x.n).sort((a, b) => (+b.is.ret || 0) - (+a.is.ret || 0)).slice(0, 10)
    .map((x) => ({ metodo: String(x.n).split(" · ")[0].slice(0, 120), antes_del_examen: { ret: +((+x.is.ret || 0) * 100).toFixed(1), pf: +(+x.is.pf || 0).toFixed(2), op_dia: +(+x.is.opsDia || 0).toFixed(2) }, dura_h: x.g && x.g.h, stop: x.g && x.g.sl }));
  const enc = [encargoTxt(j.encargo), pideLado(j.ladosN)].filter(Boolean).join(" ");   /* #775 · 🗺️ solo con datos de entrenamiento */
  return { ...(enc ? { encargo_de_hoy: enc } : {}), probadas: j.totalVistas || 0, familias_que_mejor_funcionan: fam.slice(0, 8).map(([k, v]) => `${k} (${(+v).toFixed(2)})`), familias_que_peor: fam.slice(-5).map(([k, v]) => `${k} (${(+v).toFixed(2)})`), mejores_candidatos: casi }; }
// ---------- 📥 v1.0 · #521 · lo que el usuario le ha enseñado (chat «Enseña al laboratorio»): solo ideas y conocimiento, nunca el mensaje ----------
// v2.0 · #562 · 🔒 (auditoría externa, punto 4) el texto que sale del chat se publica en ramas PÚBLICAS (aportes-lab.json, investigador.json):
//   antes de guardarlo se borran direcciones de carteras, correos, cuentas (IBAN), tarjetas/números largos, teléfonos y cantidades de dinero.
//   La conversación completa sigue guardada cifrada; esto solo afecta a la copia pública.
export function redactaPublico(t) { return String(t == null ? "" : t)
  .replace(/0x[0-9a-fA-F]{6,}/g, "[dirección]").replace(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g, (m) => (/\d/.test(m) && /[a-z]/.test(m) && /[A-Z]/.test(m) ? "[dirección]" : m))
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[correo]").replace(/\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){3,7}\b/g, "[cuenta]")
  .replace(/\+\d[\d ]{8,}\d/g, "[teléfono]").replace(/\b\d(?:[ -]?\d){11,}\b/g, "[número]")
  .replace(/(?:[$€£]\s?\d[\d.,]*(?:\s?(?:[kKmM]|mil|millones?)\b)?)|(?:\b\d[\d.,]*\s?(?:[kKmM]\b|mil\b|millones?\b)?\s?(?:\$|€|£|USD[CT]?\b|EUR\b|euros?\b|dólares\b))/g, "[cantidad]"); }
export function limpiaAportes(j) { if (!j || typeof j !== "object") return j; const R = redactaPublico;
  return { ...j, ideas: (Array.isArray(j.ideas) ? j.ideas : []).map((x) => ({ ...x, titulo: R(x && x.titulo), idea: R(x && x.idea) })), saber: (Array.isArray(j.saber) ? j.saber : []).map((x) => ({ ...x, txt: R(x && x.txt) })) }; }
export async function leeAportes(f = (...a) => globalThis.fetch(...a)) {
  try { const r = await f(`https://raw.githubusercontent.com/${REPO}/aportes/aportes-lab.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return null; const dp = await desprivatiza(await r.json(), [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")]), j = dp.ok ? dp.obj : null; /* #748 */ return j && typeof j === "object" ? limpiaAportes(j) : null; } catch (e) { return null; } }
// ---------- 🤖 la IA investigadora (las IA gratuitas que haya; si no hay ninguna, sigue sin ella) ----------
const PREF = [/deepseek.*(v3|chat|r1)/i, /qwen3.*(235|480|max|plus)/i, /kimi-k2/i, /gpt-oss-120b/i, /llama-4.*maverick/i, /glm-4\.[5-9]/i, /nemotron.*(ultra|super)/i, /llama-3\.(1|3).*(405|70)/i, /qwen3/i, /gpt-oss-20b/i];
// #751 · ⛔ no se insiste con una IA que no existe (404) ni con una sin cupo (429: descansa lo que pida, entre 20 s y 10 min). La lista de modelos vale 10 minutos
export const IAS_MAL = new Map(); const LISTAS = new Map(), kIA = (u, m) => u.split("/")[2] + "|" + m;
export const iaDescansa = (u, m, ahora = Date.now()) => (IAS_MAL.get(kIA(u, m)) || 0) > ahora;
export function apuntaMal(u, m, estado, espera = null, ahora = Date.now()) { if ([404, 410].includes(estado)) IAS_MAL.set(kIA(u, m), Infinity); else if (estado === 429) IAS_MAL.set(kIA(u, m), ahora + 1000 * Math.max(20, Math.min(600, Number.isFinite(+espera) && +espera > 0 ? +espera : 60))); }
async function vivos(url, key, filtro = () => true) { const c = LISTAS.get(url); if (c && Date.now() - c.t < 6e5) return c.L.slice(); const L = await vivos0(url, key, filtro); if (L.length) LISTAS.set(url, { t: Date.now(), L }); return L.slice(); }
async function vivos0(url, key, filtro = () => true) { try { const r = await fetch(url, { headers: key ? { Authorization: "Bearer " + key } : {}, signal: AbortSignal.timeout(15000) }); const j = await r.json();
    const sc = (id) => { const i = PREF.findIndex((p) => p.test(id)); return i < 0 ? 99 : i; }; return (j.data || []).map((x) => x.id).filter((id) => id && filtro(id) && sc(id) < 99 && !/vision|audio|guard|embed|tts|whisper/i.test(id)).sort((a, b) => sc(a) - sc(b)).slice(0, 4); } catch (e) { return []; } }
// v1.0 · #512 · las IA a veces devuelven el JSON cortado o con fallos: se repara y, si no, se rescatan las hipótesis una a una
export function jsonSuelto(t) { t = String(t || "").replace(/```(json)?/g, ""); const a = t.indexOf("{"), b = t.lastIndexOf("}"); let s = a >= 0 && b > a ? t.slice(a, b + 1) : "";
  try { return JSON.parse(s); } catch (e) {} try { return JSON.parse(s.replace(/,\s*([}\]])/g, "$1")); } catch (e) {}
  const out = { hipotesis: [] }, re = /\{\s*"(idea|hipotesis|hypothesis)"/g; let m;
  while ((m = re.exec(t))) { let d = 0, j = m.index, str = false; for (; j < t.length; j++) { const ch = t[j]; if (str) { if (ch === "\\") j++; else if (ch === '"') str = false; continue; } if (ch === '"') str = true; else if (ch === "{") d++; else if (ch === "}") { d--; if (!d) break; } }
    let ok = false; try { const o = JSON.parse(t.slice(m.index, j + 1)); if (!Array.isArray(o.hipotesis)) { out.hipotesis.push(o); ok = true; } } catch (e) {} re.lastIndex = ok ? j : m.index + 1; }
  for (const k of ["saber", "mercado"]) { const x = t.match(new RegExp('"' + k + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"')); if (x) try { out[k] = JSON.parse('"' + x[1] + '"'); } catch (e) {} }
  const l = t.match(/"lecciones"\s*:\s*(\[[^\]]*\])/); if (l) try { out.lecciones = JSON.parse(l[1]); } catch (e) {}
  return out.hipotesis.length || out.saber ? out : null; }
async function pregunta(url, key, modelos, prompt, extra = {}, mt = 7000, corta = null) {
  for (const m of modelos) { if (corta && corta.aborted) return null; if (iaDescansa(url, m)) continue; try { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, ...extra }, signal: corta ? AbortSignal.any([AbortSignal.timeout(150000), corta]) : AbortSignal.timeout(150000),
        body: JSON.stringify({ model: m, temperature: 0.9, max_tokens: mt, messages: [{ role: "system", content: "Eres un investigador cuantitativo excepcional. Responde SOLO con un objeto JSON válido." }, { role: "user", content: prompt }] }) });
      if (!r.ok) { apuntaMal(url, m, r.status, r.headers && r.headers.get ? r.headers.get("retry-after") : null); log(`IA ${m}: HTTP ${r.status}`); continue; } const j = await r.json(), t = ((((j.choices || [])[0] || {}).message || {}).content || "").replace(/<think>[\s\S]*?<\/think>/g, "");
      const js = jsonSuelto(t); if (!js) { log(`IA ${m}: respuesta sin JSON aprovechable`); continue; } return { modelo: m, json: js }; } catch (e) { log(`IA ${m}: ${String(e.message).slice(0, 60)}`); } }
  return null; }
// v1.0 · #545 · Groq gratis cuenta la pregunta Y la respuesta máxima pedida en su límite de ~8.000 tokens por minuto: antes se pedían
//   ~4.000 de pregunta + 7.000 de respuesta y daba «saturado» (429) siempre. Ahora va una pregunta más corta y una respuesta máxima que caben.
export const GROQ_CHARS = 12000, GROQ_MAXTOK = 4000;   /* #653 · cabe la gramática #652 + transcripción de voz y sigue < 8.000 tok/min */
// #619 · ✂️ si el texto no cabe en Groq se recorta por EN MEDIO (el material largo), nunca el final: ahí van el formato JSON obligatorio, las reglas
//   y la memoria. Antes se cortaba el final y Groq contestaba sin saber qué formato usar.
export const recortaMedio = (t, max = GROQ_CHARS) => { const s = String(t || ""); if (s.length <= max) return s; const marca = "\n[… texto recortado …]\n", cab = Math.floor((max - marca.length) * 0.4); return s.slice(0, cab) + marca + s.slice(s.length - (max - marca.length - cab)); };
// v1.0 · #545 · 🆕 IA de reserva SOLO para el chat «Enseña al laboratorio» (o.reserva): Cloudflare Workers AI, gratis y sin tarjeta. (#546: SambaNova quitada, ya no es gratis)
//   Tienen cupo diario pequeño, así que no las gasta el investigador: el chat tiene prioridad.
export const CF_MODELOS = ["@cf/openai/gpt-oss-120b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/qwen/qwen3.8-27b", "@cf/qwen/qwen3-30b-a3b-fp8"];
// v1.0 · #547 · ⚡ con o.vale (el chat): en cuanto una IA da una respuesta buena se espera solo o.gracia (20 s) por si otra da una mejor,
//   y las que siguen pensando se cortan. Antes se esperaba a TODAS (una lenta podía tardar 4 minutos más aunque las otras ya hubieran contestado).
export async function consultaIA(prompt, o = {}) {
  const G = env("GROQ_KEY"), O = env("OPENROUTER_KEY"), N = env("NVIDIA_KEY"), Z = env("ZAI_KEY"), T = [], ab = o.vale ? new AbortController() : null, sg = ab ? ab.signal : null;
  // v2.0 · #584 · o.solo = ["groq", "nvidia", …]: solo esos proveedores (el selector de modelo del chat). Sin o.solo, todos como siempre.
  const usa = (k) => !Array.isArray(o.solo) || o.solo.includes(k);
  if (o.reserva && usa("cloudflare")) { const CA = env("CF_ACCOUNT_ID"), CT = env("CF_AI_TOKEN");
    if (CA && CT && /^[a-f0-9]{32}$/i.test(CA)) T.push(pregunta(`https://api.cloudflare.com/client/v4/accounts/${CA}/ai/v1/chat/completions`, CT, CF_MODELOS, prompt, {}, 6000, sg)); }
  if (usa("groq") && G) T.push(vivos("https://api.groq.com/openai/v1/models", G).then((ms) => pregunta("https://api.groq.com/openai/v1/chat/completions", G, ms.length ? ms : ["openai/gpt-oss-120b"], recortaMedio(prompt), {}, GROQ_MAXTOK, sg)));
  if (usa("openrouter") && O) T.push(vivos("https://openrouter.ai/api/v1/models", "", (id) => /:free$/.test(id)).then((ms) => pregunta("https://openrouter.ai/api/v1/chat/completions", O, ms.length ? ms : ["openrouter/auto"], prompt, { "HTTP-Referer": "https://github.com/" + REPO, "X-Title": "CriptoBot" }, 7000, sg)));
  if (usa("nvidia") && N) T.push(vivos("https://integrate.api.nvidia.com/v1/models", N).then((ms) => (ms.length ? pregunta("https://integrate.api.nvidia.com/v1/chat/completions", N, ms, prompt, {}, 7000, sg) : null)));
  if (usa("zai") && Z) T.push(pregunta("https://api.z.ai/api/paas/v4/chat/completions", Z, ["glm-4.7-flash", "glm-4.5-flash"], prompt, {}, 7000, sg));
  if (!T.length) return [];
  if (o.vale) return await new Promise((ok) => { const R = []; let n = T.length, tg = null, hecho = false;
    const fin = () => { if (hecho) return; hecho = true; clearTimeout(tg); clearTimeout(t0); ab.abort(); ok(R.slice()); }, t0 = setTimeout(fin, 280000);
    for (const p of T) Promise.resolve(p).catch(() => null).then((x) => { if (hecho) return; if (x && x.json) { R.push(x); if (!tg && o.vale(x)) tg = setTimeout(fin, o.gracia ?? 20000); } if (--n === 0) fin(); }); });
  const tope = (p) => { let t; return Promise.race([p, new Promise((ok) => { t = setTimeout(() => ok(null), 280000); })]).finally(() => clearTimeout(t)); };   // #545 · el reloj se suelta al acabar (antes dejaba el proceso vivo 280 s)
  return (await Promise.all(T.map((p) => tope(p).catch(() => null)))).filter((x) => x && x.json);
}
// v1.0 · #510 · 📊 resumen de TODO su archivo de hipótesis (desde el primer día): cuántas, cuántas ganan y en qué fallan más
export function resumenArchivo(A) { if (!A || !A.length) return "todavía ninguna";
  const c = {}; for (const x of A) for (const d of x.dg || []) c[d] = (c[d] || 0) + 1; const gan = A.filter((x) => x.ok).length;
  return `${A.length} hipótesis en total desde el principio; ${gan} ganaban en entrenamiento. Fallos más repetidos: ${Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} (${v})`).join("; ") || "-"}.`; }
// v2.0 · #562 · (auditoría externa, punto 1) las «casi» que ve la IA se eligen SOLO por su resultado antes del examen (is): mem.casi está
//   ordenada por los últimos 6 meses, que incluyen los 90 días ocultos, y eso decidía en parte qué 6 le llegaban.
export const casiParaIA = (L) => (Array.isArray(L) ? L : []).filter((c) => c && c.is && Number.isFinite(+c.is.ret)).slice().sort((p, q) => (+q.is.ret) - (+p.is.ret)).slice(0, 6);
// v2.0 · #571 · 2A · 🔒 LA IA YA NO VE NADA DE LA VALIDACIÓN (ni sus cifras, ni qué fórmulas la pasaron, ni su orden) NI DEL EXAMEN:
export const FRASE_PROHIBIDA_IA = /validaci|examen|oculto|aprob|cuarentena|suspend|podio/i;
export function limpiaMemoriaIA(mem, log = () => {}) { if (!mem || mem.limpio2A) return 0; let q = 0;
  const L0 = Array.isArray(mem.lecciones) ? mem.lecciones : []; mem.lecciones = L0.filter((l) => !FRASE_PROHIBIDA_IA.test(String(l))); q += L0.length - mem.lecciones.length;
  if (typeof mem.saber === "string" && mem.saber) { const fr = mem.saber.split(/(?<=[.!?;\n])\s*/), ok = fr.filter((f) => !FRASE_PROHIBIDA_IA.test(f)); q += fr.length - ok.length; mem.saber = ok.join(" ").replace(/\s+/g, " ").trim(); }
  mem.limpio2A = 1; if (q) log(`🔒 Memoria de la IA: quitadas ${q} frases que hablaban de validación o examen (las escribió cuando aún los veía)`); return q; }
export const entrenoParaIA = (L) => (Array.isArray(L) ? L : []).filter((x) => x && x.r && x.tr && Number.isFinite(+x.tr.t)).slice().sort((a, b) => (+b.tr.t) - (+a.tr.t) || String(a.k).localeCompare(String(b.k))).slice(0, 12).map((x) => ({ receta: x.r, en_palabras: x.nom, entrenamiento: { ret: x.tr.ret, od: x.tr.od, t: x.tr.t } }));
// #783 · 📭 qué series no tienen (o casi no tienen) historia en los datos con los que investiga la IA: se le dice ANTES de empezar, para que no gaste pasos en medir 0 momentos
export function sinHistoria(ctx, I0, V0) { const flojas = []; for (const s of F.SERIES) { let hay = 0, tot = 0; try { const V = F.calcula(["s", s], ctx), L = ctx.U.slice(0, 12); for (let j = 0; j < L.length; j++) { const a = V && V[j]; for (let i = I0; i < V0; i += 24) { tot++; if (a && Number.isFinite(a[i])) hay++; } } } catch (e) { continue; } if (tot && hay / tot < 0.25) flojas.push({ s, parte: hay / tot }); } return flojas; }
export const avisoSeries = (L) => `\n  · OJO: los nombres de SERIE (atr, mecha, oi…) no son operaciones: se escriben ["s","atr"] y luego se les aplica una, p. ej. ["percentil",["s","atr"],168].${(L || []).length ? `\n  · 📭 SERIES QUE HOY NO SIRVEN: ${L.map((x) => `"${x.s}" (${x.parte > 0 ? `solo hay datos del ${Math.max(1, Math.round(x.parte * 100))} % del tiempo` : "aún no hay datos en tu historia"})`).join(", ")}. No las uses en medidas ni recetas: saldrían 0 momentos.` : ""}`;
export const gramaticaIA = (quita = []) => `GRAMÁTICA de fórmulas (JSON):
  · ["s",SERIE] con SERIE en ${JSON.stringify(F.SERIES.filter((x) => !quita.includes(x)))} ("atr"=volatilidad 24h, "mecha"=posición cierre en vela [0..1], "vol_usd"=volumen en $, "mercado"=media 1h del mercado, "amplitud"=fracción de criptos sobre EMA100, "dispersion"=desviación entre criptos, "eth_btc"=fuerza relativa ETH vs BTC 24h, "fin_mercado"=financiación media, "fng"=Fear & Greed macro si hay datos${quita.includes("oi") ? "" : `, "oi"=interés abierto si hay datos`})
  · [OP,x,VENTANA] con OP en ${JSON.stringify(F.OP1W)} ("percentil"=percentil rodante [0..1], "corr_btc"=correlación rodante con BTC, "asimetria"=skewness rodante, "sharpe"=media/desv*sqrt(w); 👁️ LECTURA DE GRÁFICA (#704): "estructura"=+1 máximos y mínimos cada vez más altos, −1 cada vez más bajos [−1..1], "dist_resist"=(precio − última resistencia)/precio (>0 la ha roto; úsalo con "maximo"), "dist_soporte"=(precio − último soporte)/precio (<0 lo ha roto; úsalo con "minimo"), "toques"=cuántos giros de la ventana están a <1 % del precio (zona fuerte), "pendiente"=pendiente de la regresión del log-precio en la ventana, "canal"=posición en el canal de regresión en desviaciones [−6..6], "compresion"=rango reciente ÷ rango de la ventana (<0,3 = triángulo/bandera)) y VENTANA en ${JSON.stringify(F.VENT)} (horas, hasta 100 días = 2400 h)
  · [OP,x] con OP en ${JSON.stringify(F.OP1)} ("rango"=posición entre criptos 0..1, "z_mercado"=z-score transversal entre criptos)
  · [OP,a,b] con OP en ${JSON.stringify(F.OP2)} ("mayor"/"menor" dan 1 o 0, "y" da 1 si ambos >0, "si" devuelve b si a>0 y si no vacía la señal — ideal como filtro de régimen) · números. Máximo ${F.MAX_NODOS} piezas.`;   /* #717 · la misma para la conversación con las IA */
// #722 · de qué habla una fórmula sin mirar números ni orden: dos variantes de la misma idea dan lo mismo
export const esqueleto = (nom) => { const t = String(nom || ""); return (/^CORTO/.test(t) ? "C:" : "L:") + [...new Set((t.split(/ está | ≥ | ≤ | · /)[0].toLowerCase().match(/[a-záéíóúñ_]{2,}/g) || []).filter((w) => !["largo", "corto", "cuando", "si", "mayor", "menor", "ema", "media"].includes(w)).map((w) => w.replace(/h$/, "")))].sort().join(","); };
export function promptIA(mem, fuentes, mercadoTxt, vuelta = null, sinWeb = false, radioTxt = "") {
  const top = entrenoParaIA(mem.entreno);
  const hip = (mem.archivo || []).slice(0, 30).map((h) => ({ idea: h.idea, resultado: soloEntreno(h.res), diagnostico: h.dg }));
  return `Investigas estrategias autónomas para futuros perpetuos de Hyperliquid (velas de 1 hora). Cartera de 5 plazas (rotación neutral o vs_btc escala a 2·k); costes reales 0,19 % por operación (ida y vuelta) más financiación.
${mem.lab && mem.lab.encargo_de_hoy ? "🎯 ENCARGO DE HOY: " + mem.lab.encargo_de_hoy + " Dedica a esto al menos la mitad de tus hipótesis.\n" : ""}Tu trabajo: inventar hipótesis NUEVAS y originales desde cero (sin depender de familias predefinidas) que sobrevivan con datos futuros y costes dobles. Piensa como un trader cuantitativo profesional: liquidez y flujos de perpetuos, carry/financiación asimétrico en Hyperliquid, squeezes, amplitud y dispersión del mercado, rotaciones altcoins vs BTC, momentum normalizado por volatilidad (sharpe), asimetría de retornos, compresión/expansión de volatilidad, regímenes bajistas y laterales…
${gramaticaIA()}
3 TIPOS DE RECETA QUE PUEDES INVENTAR:
  1) CLÁSICA (reloj rápido o swing): {"f": fórmula, "lado": 1 o 0, "q": índice en ${JSON.stringify(F.QS)}, "dir": 1 o -1, "h": índice en ${JSON.stringify(F.HS)} (horas), "s": índice de stop ${JSON.stringify(F.SLS)}}
  2) 🐢 TRAILING POR ATR DIARIO (sin reloj, deja correr tendencias): {"f": fórmula, "lado": 1 o 0, "q": índice en ${JSON.stringify(F.QS)}, "dir": 1 o -1, "tr": 2, 2.5, 3 o 4, "s": stop inicial opcional 0..4, "giro": 1 opcional para cerrar si la fórmula gira}
  3) 🔁 ROTACIÓN TRANSVERSAL DE CARTERA (compra top-K y/o vende bottom-K cada N horas): {"f": fórmula, "lado": 1 (mayores primero) o 0 (menores primero), "s": índice de stop, "rot": {"cada": 24|72|168|336|720, "k": 2|3|5, "modo": "largo"|"corto"|"neutral"|"vs_btc", "buf": 0|1|2 opcional (histéresis para bajar comisiones), "vol": 1 opcional (peso 1/ATR)}}
  Nota cuantitativa para mercado bajista/lateral: "vs_btc" vende corto K altcoins y compra BTC con peso K (neutral en dólares); en bajista usa puertas de régimen como ["menor",["s","amplitud"],0.35], ["menor",["/",["s","btc"],["ema",["s","btc"],2400]],1] o ["menor",["percentil",["s","dispersion"],720],0.8].
Ejemplo con régimen y trailing: {"f":["si",["mayor",["s","amplitud"],0.55],["z_mercado",["cambio",["s","cierre"],168]]],"lado":1,"q":6,"dir":1,"tr":3}
REGLA OBLIGATORIA (se descarta sin probar lo que no la cumpla): la fórmula final tiene que ser un número SIN UNIDADES. Valen: cambio, z, percentil, corr_btc, asimetria, sharpe, estructura, dist_resist, dist_soporte, toques, pendiente, canal, compresion, rango, z_mercado, financiacion, atr, mecha, mercado, amplitud, dispersion, eth_btc, fin_mercado, fng, hora, rent, y cocientes de la MISMA magnitud (precio/EMA, vol_usd/media). NO valen: el precio, volumen, vol_usd, oi o Bitcoin «a pelo», ni sumar magnitudes distintas.
MERCADO DE HYPERLIQUID (lo que has observado): ${mercadoTxt}${radioTxt ? `\nRADIOGRAFÍA CUANTITATIVA (solo entrenamiento): ${radioTxt}` : ""}
TUS MEJORES FÓRMULAS HASTA AHORA (solo ENTRENAMIENTO; el resto es secreto y no lo verás): ${JSON.stringify(top)}
LO QUE HA DESCUBIERTO EL LABORATORIO CLÁSICO (solo referencia de entrenamiento; INVENTA ideas NUEVAS que él no tiene): ${mem.lab ? JSON.stringify(mem.lab) : "sin datos"}
${mem.realAnon && mem.realAnon.txt && mem.realAnon.txt.length ? `LO QUE HA PASADO CON DINERO REAL (operaciones de verdad del bot; resumen sin criptos ni cantidades). Es la mejor pista que tienes: propón ideas que eviten los errores que ves aquí y aprovechen lo que funciona (pero recuerda que con pocas operaciones puede ser suerte): ${mem.realAnon.txt.join(" ")}
` : ""}LO QUE TE HA ENSEÑADO EL USUARIO (de noticias, webs, vídeos y capturas que te ha pasado; estúdialo y convierte en fórmulas las ideas que tengan sentido). OJO: las «notas_sin_verificar» las resumió otra IA y NO están comprobadas con datos; son pistas, no hechos: ${mem.aportes ? JSON.stringify(mem.aportes) : "nada todavía"}
TU LIBRO DE CONOCIMIENTO (lo escribiste tú; es tu memoria a largo plazo): ${mem.saber || "(vacío: es tu primera vez)"}
TU ARCHIVO COMPLETO: ${resumenArchivo(mem.archivo)}
TUS ÚLTIMAS HIPÓTESIS, SU RESULTADO Y POR QUÉ FALLARON: ${JSON.stringify(hip)}
TUS LECCIONES: ${JSON.stringify(mem.lecciones.slice(0, 15))}${vuelta ? `
⚡ RESULTADOS DE TU PRIMERA TANDA DE HOY (recién probadas; «pulida» = la mejor variante que encontró el motor alrededor de tu idea): ${JSON.stringify(vuelta)}
Ahora: corrige lo que falló (usa los diagnósticos), mejora lo que funcionó y prueba alguna idea nueva.` : ""}
${sinWeb ? "NO LEES INTERNET: aprendes SOLO de los datos de Hyperliquid (precios, volumen, financiación, interés abierto, estructura transversal) y de lo que te pasa el usuario." : `LO QUE HAS LEÍDO (estudios y blogs recientes): ${JSON.stringify(fuentes.slice(0, 10).map((x) => ({ t: x.titulo, r: (x.resumen || "").slice(0, 220) })))}`}
${soloTrailing() ? "🐢 REGLA DEL USUARIO, POR ENCIMA DE TODO LO DEMÁS: SOLO SE ADMITEN RECETAS DE TRAILING (tipo 2, con \"tr\"), largas y cortas. Ignora los tipos 1 y 3 y cualquier petición de rápidas o rotaciones: las 10 hipótesis llevan \"tr\", la mitad largas (dir 1) y la mitad cortas (dir -1).\n" : ""}Responde SOLO este JSON: {"hipotesis":[{"idea":"qué ventaja crees que hay y por qué (1-2 frases)","receta":{...}}] (10 hipótesis distintas: al menos 5 LARGAS o neutrales, incluyendo al menos 3 de TRAILING con "tr" y al menos 2 de ROTACIÓN con "rot" —prueba "neutral" y "vs_btc" con "buf" y "vol"—, más rápidas/swing y al menos 2 pensadas para mercado bajista/lateral), "lecciones":["3 a 5 lecciones nuevas, cortas, de lo que ves en tus resultados"], "mercado":"1 frase sobre qué está pasando en Hyperliquid y qué tipo de estrategia podría funcionar ahora"${vuelta ? `, "saber":"REESCRIBE tu libro de conocimiento completo (máx. 3500 caracteres): todo lo que sabes que funciona y lo que no, con cifras, qué piezas, modos (rápido, trailing, rotación) y duraciones dan mejor resultado, qué ideas quedan por probar. No pierdas nada importante de la versión anterior."` : ""}}`;
}

// ---------- examen final (solo para las 5 mejores de validación de cada ronda; una vez por fórmula) ----------
// v1.0 · #511 · también para un 👥 EQUIPO de inventos distintos: sus operaciones juntas en la misma cartera de 5 plazas (mismo examen, nada se rebaja)
export function opsDe(rs, Vs, ctx, I0, V0) { const m = new Map();
  rs.forEach((r, j) => { const th = F.umbralesR(Vs[j], r, I0, V0); for (const o of F.operaciones(r, Vs[j], th, ctx.U, I0, ctx.n - 1, ctx)) { const k = o[0] + "|" + o[1]; if (!m.has(k)) m.set(k, o); } });
  return [...m.values()].sort((a, b) => a[0] - b[0] || ctx.U.indexOf(a[1]) - ctx.U.indexOf(b[1])); }
// #610 · 🌈 a validación van IDEAS DISTINTAS: si dos fórmulas operan casi los mismos días y monedas en ENTRENAMIENTO (> lim de sus operaciones),
//   solo pasa la mejor. Antes iban las 60 mejores de entrenamiento, que solían ser 60 copias de una misma idea (o pasaban todas o ninguna).
//   Solo mira entrenamiento: no ve la validación ni el examen.
export function distintas(L, opsFn, max = 60, lim = 0.5) { const out = [], usadas = [];
  for (const it of L) { if (out.length >= max) break; let S; try { S = new Set(opsFn(it)); } catch (e) { continue; } if (!S.size) continue;
    if (usadas.some((U2) => { let c = 0; for (const x of S) if (U2.has(x)) c++; return c > lim * Math.min(S.size, U2.size); })) continue; usadas.push(S); out.push(it); }
  return out; }
export const INV_IS_T = 2.5, INV_OOS_T = 1.5, INV_DD = 0.3;   /* #653 · los mismos que el laboratorio clásico (IS_T, OOS_T y la caída del 30 %) */
const vecinosDe = (x) => {
  if (x.rot) {
    const ic = F.ROTS.indexOf(x.rot.cada), ik = F.ROT_KS.indexOf(x.rot.k), out = [];
    if (ic > 0) out.push({ ...x, rot: { ...x.rot, cada: F.ROTS[ic - 1] } });
    if (ic < F.ROTS.length - 1) out.push({ ...x, rot: { ...x.rot, cada: F.ROTS[ic + 1] } });
    if (ik > 0) out.push({ ...x, rot: { ...x.rot, k: F.ROT_KS[ik - 1] } });
    if (ik < F.ROT_KS.length - 1) out.push({ ...x, rot: { ...x.rot, k: F.ROT_KS[ik + 1] } });
    if (x.rot.buf > 0) {
      const ib = F.ROT_BUFS.indexOf(x.rot.buf);
      if (ib > 0) out.push({ ...x, rot: { ...x.rot, buf: F.ROT_BUFS[ib - 1] } });
      if (ib < F.ROT_BUFS.length - 1) out.push({ ...x, rot: { ...x.rot, buf: F.ROT_BUFS[ib + 1] } });
    }
    return out.map(F.valida).filter(Boolean);
  }
  if (x.tr > 0) {
    const it = F.TRS.indexOf(x.tr), mods = [
      x.u !== undefined ? { ...x, u: x.u * 0.9 } : x.q > 0 ? { ...x, q: x.q - 1 } : null,
      x.u !== undefined ? { ...x, u: x.u * 1.1 } : x.q < F.QS.length - 1 ? { ...x, q: x.q + 1 } : null,
      it > 0 ? { ...x, tr: F.TRS[it - 1] } : null,
      it < F.TRS.length - 1 ? { ...x, tr: F.TRS[it + 1] } : null,
    ];
    return mods.filter(Boolean).map(F.valida).filter(Boolean);
  }
  return [
    x.u !== undefined ? { ...x, u: x.u * 0.9 } : { ...x, q: x.q - 1 },
    x.u !== undefined ? { ...x, u: x.u * 1.1 } : { ...x, q: x.q + 1 },
    { ...x, h: x.h - 1 },
    { ...x, h: x.h + 1 },
  ].map((v) => (v.q >= 0 && v.q < F.QS.length && v.h >= 0 && v.h < F.HS.length ? F.valida(v) : null)).filter(Boolean);
};
export function examen(rx, ctx, R0, w, rnd) {
  const rs = Array.isArray(rx) ? rx : [rx], r = rs[0], { M, U, n } = ctx, { I0, CUT } = w, Vs = rs.map((x) => F.calcula(x.f, ctx)), V = Vs[0], o = opsDe(rs, Vs, ctx, I0, w.V0);
  // #643/#658 · 🎓 antes del examen, SIN las criptos secretas (vis); el examen oculto: los 90 días de todas + las secretas. Tamaño (esc) del entrenamiento y plazas según receta.
  const pl = Math.max(P, ...rs.map(F.plazasDe));
  // #712 · 🔁 (auditoría externa, punto 2) una ROTACIÓN elige comparando criptos entre sí: se rota aparte entre las visibles y entre las secretas. Antes se rotaba con
  //   todas y luego se repartían las operaciones: la elección ya había visto las secretas y en «vs_btc» el largo de BTC se quedaba solo en un lado.
  //   Si hay tan pocas secretas que no se puede rotar entre ellas, se examinan con las operaciones repartidas (nunca un examen vacío).
  const rota = (vv) => vv.some((x) => x.rot), solo = (vv, fn) => { const ix = U.map((c, u) => (fn(c) ? u : -1)).filter((u) => u >= 0); return ix.length ? opsDe(vv, Vs.map((V1) => ix.map((u) => V1[u])), { ...ctx, U: ix.map((u) => U[u]) }, I0, w.V0) : []; };
  const partes = (vv, ops) => { const sp = separa(ops); if (!rota(vv)) return sp; const conBtc = vv.some((x) => x.rot && x.rot.modo === "vs_btc"), vis = solo(vv, (c) => !secreta(c)), sec = solo(vv, (c) => secreta(c) || (conBtc && c === "BTC")); return { vis: vis.length ? vis : sp.vis, sec: sec.length ? sec : sp.sec }; };
  const { vis, sec } = partes(rs, o), lento = Math.max(...rs.map((x) => (x.tr > 0 ? 168 : x.rot ? x.rot.cada : F.HS[x.h] || 0))) >= 48, muyLento = rs.every((x) => x.tr > 0 || (x.rot && x.rot.cada >= 168) || (F.HS[x.h] || 0) >= 336), D = duro(vis.map((x) => x.slice()), M, I0, CUT, { plazas: pl, sl: 0, lento, f: { cartera, caidaHoraria } }), esc = D.esc, LI = (w && w.lis) || { is: INV_IS_T, oos: INV_OOS_T };
  const cp = (a, b, cm = 1, ops = o, det = false) => cartera(ops.map((x) => x.slice()), M, a, b, pl, 0, cm, { esc, detalle: det });
  const is = cp(I0, CUT, 1, vis), oc = cp(CUT, n - 1, 1, o, muyLento), c2 = cp(CUT, n - 1, 2), L = Math.floor((CUT - I0) / 4), tramos = [0, 1, 2, 3].filter((k) => cp(I0 + k * L, I0 + (k + 1) * L, 1, vis).ret > 0).length, zs = cp(I0, CUT, 1, sec, muyLento), secz = { n: zs.n, ret: +(+zs.ret).toFixed(4), pf: +(+zs.pf).toFixed(2) };
  // #653 · igual que caza-lab (#648): en métodos muy lentos/trailing/rotación, el contraste de n y t del examen junta las dos mitades ocultas (90 d + secretas)
  if (muyLento) { const rsJ = [...(oc.trades || []), ...(zs.trades || [])].map((t) => +t[3]).filter(Number.isFinite), kJ = rsJ.length, mJ = kJ ? rsJ.reduce((a, b) => a + b, 0) / kJ : 0, sdJ = kJ > 1 ? Math.sqrt(rsJ.reduce((a, b) => a + (b - mJ) ** 2, 0) / (kJ - 1)) : 0; oc.n = kJ; { const dJ = [...(oc.dias || []), ...(zs.dias || [])]; oc.t = sdJ > 0 ? +Math.min((mJ / sdJ) * Math.sqrt(kJ), tDias(dJ, dJ.length)).toFixed(3) : 0; } }   /* #713 · por operación y por DÍA: la más baja */
  // #749 · 🎲 la prueba JUSTA contra el azar, la misma del laboratorio (antes: monedas al azar, sin su stop de verdad y cada operación por su lado)
  const ev = o.filter((x) => x[0] >= CUT), aj = azarJusto({ M, T: ctx.T, n, corte: CUT, X: {}, FILTROS: {}, separa }, rs.length > 1 ? { eq: rs.map((x) => ({ tr: x.tr })) } : { tr: r.tr }, { ops0: o }, { N: 400, semilla: Math.floor(rnd() * 1e6) }), pct = aj ? aj.gana : 0;
  // vecinos: TODOS los miembros con el cuantil, duración, trailing o rotación de al lado tienen que seguir ganando en el examen
  const vList = rs.length === 1 ? vecinosDe(rs[0]).map((v) => [v]) : [0, 1, 2, 3].map((k) => rs.map((x) => vecinosDe(x)[k] || null)).filter((vv) => vv.every(Boolean));
  const vs = vList.map((vv) => { const ov = opsDe(vv, Vs, ctx, I0, w.V0), plV = Math.max(P, ...vv.map(F.plazasDe)); return { ex: cartera(ov.map((x) => x.slice()), M, CUT, n - 1, plV, 0, 1, { esc }).ret > 0, is: cartera(partes(vv, ov).vis.map((x) => x.slice()), M, I0, CUT, plV, 0, 2, { esc }).ret }; });
  const vecinos = vs.length ? vs.filter((x) => x.ex).length / vs.length : 0, vecIs = vecinosDuro(vs.map((x) => x.is));   /* #643 · y ≥ 70 % ganan antes del examen con costes ×2 */
  // #619 · 🎓 el MISMO listón que el laboratorio clásico (auditoría externa, crítico 11): fiabilidad antes del examen t ≥ 4 y en el examen t ≥ 3,
  //   caída máxima antes del examen (hora a hora) menor del 30 %, y en el examen también tiene que ganar entrando UNA HORA TARDE con el doble de costes.
  const ddIs = Math.max(Math.abs(+is.dd || 0), caidaHoraria(vis.map((x) => x.slice()), M, I0, CUT, pl, 0, 1, esc)), tarde = cartera(retrasa(ev), M, CUT, n - 1, pl, 0, 2, { esc });
  const aprueba = is.ret > 0 && is.pf >= 1.2 && is.t >= LI.is && oc.n >= 30 && oc.t >= LI.oos && oc.ret > 0 && oc.pf >= 1 && c2.ret > 0 && pct >= 0.95 && vecinos >= 0.75 && vecIs && tramos >= 3 && ddIs < INV_DD && tarde.ret > 0 && D.ok && secretasOk(secz);
  // #610 · 🔎 POR QUÉ suspende (solo se apunta en el registro y en un contador; nunca se enseña a la IA). Las condiciones son exactamente las de «aprueba»
  const fallos = [[!(is.ret > 0), "pierde antes del examen"], [!(is.pf >= 1.2), "antes del examen gana poco más de lo que pierde"], [!(is.t >= LI.is), "antes del examen no es fiable"], [!(ddIs < INV_DD), "antes del examen llega a caer demasiado"], [!(tarde.ret > 0), "no aguanta entrar una hora tarde"], [!(tramos >= 3), "no gana en 3 de 4 trozos de la historia"],
    [!(oc.n >= 30), "pocas operaciones en el examen"], [!(oc.ret > 0), "pierde en el examen"], [!(oc.pf >= 1), "en el examen pierde más de lo que gana"], [!(oc.t >= LI.oos), "en el examen no es fiable"],
    [!(c2.ret > 0), "no aguanta el doble de coste"], [!(pct >= 0.95), "no gana al azar"], [!(vecinos >= 0.75), "frágil: sus vecinos no ganan"], [!(vecIs), "frágil: sus vecinos no ganan antes del examen con costes dobles"], [!(D.ok), "no pasa el súper-examen de antes del examen"], [!(secretasOk(secz)), "pierde en las criptos secretas"]].filter((x) => x[0]).map((x) => x[1]).concat(motivosDuro(D));
  const res = (z) => ({ ret: +(z.ret * 100).toFixed(1), pf: +(+z.pf).toFixed(2), n: z.n, od: +(+z.opsDia).toFixed(2), t: +(+z.t).toFixed(2) });
  return { aprueba, is: res(is), oc: res(oc), c2: +(c2.ret * 100).toFixed(1), dd: +(ddIs * 100).toFixed(1), tarde: +(tarde.ret * 100).toFixed(1), azar: Math.round(pct * 100), vecinos: Math.round(vecinos * 100), tramos, fallos, esc, duro: D, sec: secz, calmar: D.calmar };
}

export function umbralesDe(r, ctx, i0, i1) { if (r.rot) return {}; const V = F.calcula(r.f, ctx), th = F.umbralesR(V, r, i0, i1), o = {}; ctx.U.forEach((c, u) => { if (th[u] === th[u]) o[c] = +th[u].toPrecision(8); }); return o; }
const gDe = (r) => (r.tr > 0 ? { h: 0, sl: F.SLS[r.s] || 0, tr: r.tr, ...(r.giro ? { giro: 1 } : {}) } : r.rot ? { h: r.rot.cada, sl: F.SLS[r.s], rot: r.rot } : { h: F.HS[r.h], sl: F.SLS[r.s] });
export const CUAR_DIAS = 30   /* #632 · 30 días (antes 21), lo pidió el usuario: más estricto */, CUAR_RITMO = 0.4, CUAR_PF = 1.1;   /* #568 · como el laboratorio (caza-lab.mjs) */
export function cuarentena(a, ctx) { const { M, U, n, T } = ctx, rs = (a.rs || [a.r]).map(F.valida), ths = a.ths || [a.th]; if (!rs.length || rs.some((x) => !x) || ths.length !== rs.length || rs.some((r, j) => !r.rot && !ths[j])) return { ok: false, motivo: "receta no válida" };
  const pl = Math.max(P, ...rs.map(F.plazasDe));
  const hMax = Math.max(...rs.map((r) => (r.tr > 0 ? 168 : r.rot ? r.rot.cada : F.HS[r.h] || 0))), CQ = cuarDe(hMax >= 48), esc = a.ex && +a.ex.esc > 0 ? +a.ex.esc : 1;   /* #643 · 🧊 filtro 5: rápidos 30 días y ≥ 25 operaciones; lentos/trailing 60 y ≥ 12; con su tamaño */
  const d0 = Date.parse(a.desde), i0 = T.findIndex((t) => t >= d0), dias = i0 < 0 ? 0 : (n - 1 - i0) / 24; if (i0 < 0 || dias < CQ.dias) return { ok: false, pendiente: true, dias: Math.floor(dias), dmin: CQ.dias };
  const m = new Map(); rs.forEach((r, j) => { const V = F.calcula(r.f, ctx), tj = ths[j] || {}, th = r.rot ? U.map(() => 0) : U.map((c) => (Number.isFinite(tj[c]) ? tj[c] : NaN)); for (const o of F.operaciones(r, V, th, U, i0, n - 1, ctx)) { const k = o[0] + "|" + o[1]; if (!m.has(k)) m.set(k, o); } });
  const opsC = [...m.values()].sort((p, q) => p[0] - q[0] || U.indexOf(p[1]) - U.indexOf(q[1]));
  const z = cartera(opsC.map((x) => x.slice()), M, i0, n - 1, pl, 0, 1, { esc });
  // v2.0 · #568 · 3.ª auditoría, punto 10: la misma exigencia que la cuarentena del laboratorio (antes bastaban 5 operaciones y PF ≥ 1)
  const min = Math.max(CQ.n, hMax >= 48 ? 15 : 20, Math.round(CUAR_RITMO * (+(a.tr && a.tr.od) || 0) * Math.max(CUAR_DIAS, dias))), ddMax = 0.2;   /* caída máxima en la cuarentena: 20 % */
  const ddH = Math.max(Math.abs(+z.dd || 0), caidaHoraria(opsC.map((x) => x.slice()), M, i0, n - 1, pl, 0, 1, esc));   /* #619 · la caída hora a hora (antes solo al cerrar) */
  return { ok: z.ret > 0 && z.pf >= CUAR_PF && z.n >= min && ddH <= ddMax, dias: Math.floor(dias), dmin: CQ.dias, ret: +(z.ret * 100).toFixed(1), n: z.n, min, t: new Date().toISOString() }; }
// ---------- una ronda completa ----------
// #597 · 💵 APRENDER DE TU DINERO REAL (con tu permiso): el investigador lee el estado CIFRADO del bot (con tu contraseña), y a la IA solo le pasa un
//   RESUMEN de porcentajes y recuentos: ni criptos, ni importes, ni fechas. También mide tus costes reales (comisión + deslizamiento): si son mayores
//   que los del laboratorio, el laboratorio se endurece solo (nunca al revés).
export async function leeReal(f = (...a) => globalThis.fetch(...a), rama = "hl-real") { const ps = [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")].filter(Boolean); if (!ps.length) return null;
  try { const r = await f(`https://raw.githubusercontent.com/${REPO}/${rama}/${rama}.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return null; const j = await r.json(); if (!j || !j.enc) return null;
    for (const p of ps) { try { return JSON.parse(await decrypt(j, p)); } catch (e) {} } } catch (e) {} return null; }
export function resumenAnonimo(S) { const A = (S && Array.isArray(S.aprende) ? S.aprende : []).filter((a) => a && a.ret != null), n = A.length, P = (x) => (x >= 0 ? "+" : "") + (x * 100).toFixed(2) + " %", pc = (a, b) => (b ? Math.round((a / b) * 100) + " %" : "—");
  const est = (L) => { const g = L.filter((a) => a.ret > 0).length, m = L.length ? L.reduce((s, a) => s + a.ret, 0) / L.length : 0; return `${L.length} op., aciertan ${pc(g, L.length)}, media ${P(m)}`; }, txt = [];
  if (n < 5) txt.push(`Aún hay muy pocas operaciones reales (${n}): no saques conclusiones fuertes de ellas.`);
  if (n) { txt.push(`En total: ${est(A)} (comisiones y financiación incluidas).`);
    const lados = [["cortos", A.filter((a) => a.l < 0)], ["largos", A.filter((a) => a.l > 0)]].filter(([, L]) => L.length); txt.push("Por lado: " + lados.map(([k, L]) => `${k}: ${est(L)}`).join(" · ") + ".");
    const rgs = ["alcista", "lateral", "bajista"].map((r) => [r, A.filter((a) => a.reg === r)]).filter(([, L]) => L.length); if (rgs.length) txt.push("Según Bitcoin en 30 días al entrar: " + rgs.map(([r, L]) => `${r}: ${est(L)}`).join(" · ") + ".");
    const conB = A.filter((a) => a.btcMov != null), contra = conB.filter((a) => a.btcMov * a.l < -0.01), favor = conB.filter((a) => a.btcMov * a.l > 0.01);
    if (contra.length) txt.push(`Cuando Bitcoin se movió más de un 1 % EN CONTRA mientras estaba abierta: ${est(contra)}.`); if (favor.length) txt.push(`Cuando Bitcoin se movió más de un 1 % A FAVOR: ${est(favor)}.`);
    const G = A.filter((a) => a.ret > 0), L0 = A.filter((a) => !(a.ret > 0)), propia = G.filter((a) => a.coinMov != null && a.btcMov != null && a.coinMov * a.l > a.btcMov * a.l);
    if (G.length) txt.push(`De las ganadoras, ${pc(propia.length, G.length)} ganaron porque la cripto se movió a favor MÁS que Bitcoin; ${pc(G.filter((a) => a.mae > 0.03).length, G.length)} fueron antes más de un 3 % en contra.`);
    if (L0.length) txt.push(`De las perdedoras, ${pc(L0.filter((a) => a.mfe > 0.02).length, L0.length)} llegaron a ir más de un 2 % a favor y lo devolvieron.`);
    const hm = (L) => (L.length ? Math.round(L.reduce((s, a) => s + (+a.h || 0), 0) / L.length) : null); if (G.length && L0.length) txt.push(`Duración media: ganadoras ${hm(G)} h, perdedoras ${hm(L0)} h.`); }
  const sl = (S && Array.isArray(S.slip) ? S.slip : []).filter((x) => x && Number.isFinite(+x.d) && ["señal", "cierra"].includes(x.x)), mS = sl.length ? sl.reduce((s, x) => s + +x.d, 0) / sl.length : null;
  if (mS != null) txt.push(`Deslizamiento real medio entre la señal y tu precio: ${mS.toFixed(3)} % (${sl.length} medidas).`);
  const costeLado = mS != null && sl.length >= 5 ? +(0.00045 + Math.max(0, mS) / 100).toFixed(6) : null; return { n, txt, costeLado }; }
const defDatos = () => datos(() => {});
export async function investiga({ realFn = () => (TOKEN ? leeReal() : null), datosFn = defDatos, iaFn = consultaIA, fuentesFn = leeFuentes, mercadoFn = estudiaMercado, fngFn = null, labFn = leeLab, aportesFn = leeAportes, minutos = +env("INV_MIN") || 40, mem0 = null, rnd = Math.random, webIA = geminiWeb, hablaIA = true, leeFn = leeFuentesCripto, agenteFn = async () => (TOKEN ? leeReal(undefined, "agente") : null), esperaMs = 62000 } = {}) {
  const t0 = Date.now(), mem = mem0 || (await memoriaSana(await memoria())), D = await datosFn(), { M, U } = D, T = D.T, n = T.length;
  if (faltanCriptos(D.resumen)) { log(`🩺 Faltan criptos (${D.resumen.dentro} de ${D.resumen.total}): esta ronda no investigo (aprendería de muy pocas). Espero a que el laboratorio las baje.`); return { mem: null, pocas: 1 }; }   /* #752 */
  limpiaMemoriaIA(mem, log);   /* #571 · 2A */
  if (!mem.lec785) { mem.lecciones = []; mem.lec785 = 1; }   /* #785 · una vez, al empezar: las lecciones viejas las escribieron las IA sin comprobar */
  // #713 · 🐢 solo trailing: fuera de la memoria los inventos que cierran por reloj o por rotación (las lecciones y su libro se quedan)
  if (soloTrailing()) { const tr1 = (x) => x && (Array.isArray(x.rs) ? x.rs.length > 0 && x.rs.every((r) => r && r.tr > 0) : !!(x.r && x.r.tr > 0)); let q = 0; for (const k of ["aprobadas", "casi", "salon", "familias"]) if (Array.isArray(mem[k])) { const L = mem[k].filter(tr1); q += mem[k].length - L.length; mem[k] = L; } if (q) log(`🐢 Solo trailing: quito ${q} inventos de otro tipo`); }
  const AP0 = (Array.isArray(mem.aprobadas) ? mem.aprobadas : []).filter((x) => x && x.k).map((x) => ({ k: x.k, nom: x.nom || (x.r ? F.describe(x.r) : "invento"), r: x.r, eq: x.eq }));   /* #678 · el podio al empezar, para avisar de las salidas */
  const CUT = n - 1 - 90 * 24, V0 = CUT - 90 * 24, I0 = 260, w = { CUT, V0, I0 };
  if (V0 - I0 < 2000) throw new Error("pocos datos para investigar");
  log(`🧠 Investigador · ronda ${mem.rondas + 1} · ${U.length} criptos · ${Math.round(n / 24)} días de velas`);
  // 🌡️ mercado, interés abierto acumulado, Fear & Greed macro y 📚 fuentes
  const mkRaw = await mercadoFn(M).catch(() => ({ t: new Date().toISOString(), err: "sin mercado" }));
  const { _oiMap, ...mk } = mkRaw && typeof mkRaw === "object" ? mkRaw : { t: new Date().toISOString(), err: "sin mercado" };
  mem.mercado = [...mem.mercado, mk].slice(-500);
  mem.oiHist = Array.isArray(mem.oiHist) ? mem.oiHist : [];
  if (_oiMap && Object.keys(_oiMap).length) {
    const oiU = {}; for (const c of U) if (_oiMap[c] > 0) oiU[c] = _oiMap[c];
    if (Object.keys(oiU).length) mem.oiHist = [...mem.oiHist, { t: mk.t, oi: oiU }].slice(-1500);
  }
  const conOi = inyectaOI(M, U, T, mem.oiHist);
  const fng = fngFn ? await fngFn().catch(() => null) : (datosFn === defDatos ? await leeFearGreed() : null);
  const ctx = { M, U, n, T, _pre: new Map(), ...(fng ? { macro: { fng } } : {}) };
  const mercadoTxt = resumenMercado(mem), radioTxt = radiografiaMercado(M, U, T, I0, V0);
  const sinWeb = fuentesFn === leeFuentes && !LEE_INTERNET; if (sinWeb) mem.fuentes = [];   // #591 · solo Hyperliquid y el chat: ni lecturas nuevas ni las de antes
  let fu = []; if (!sinWeb) try { const L = await fuentesFn(); fu = (L.items || []).filter((x) => /crypto|bitcoin|perpetual|funding|futures|momentum|reversal|volatil|liquidity|order.?flow|intraday|high.?frequency|microstructure/i.test(x.titulo + " " + x.resumen)); } catch (e) {}
  const vistos = new Set(mem.fuentes.map((x) => x.link)); for (const x of fu) if (x.link && !vistos.has(x.link)) mem.fuentes.unshift({ fuente: x.fuente, titulo: x.titulo, link: x.link, visto: new Date().toISOString() }); mem.fuentes = mem.fuentes.slice(0, 60);
  try { const lb = await labFn(); if (lb) mem.lab = lb; } catch (e) {}
  let apL = null; try { apL = await aportesFn(); } catch (e) {}
  let realS = null; const conDirectora = hablaIA && soloTrailing() && minutos >= 5;   /* #725 */
  { let RA = null; try { const S = await realFn(); realS = S || null; RA = S ? resumenAnonimo(S) : null; } catch (e) { RA = null; }   // #597 · 💵 lo real
    if (RA) { mem.realAnon = { t: new Date().toISOString(), n: RA.n, txt: RA.txt }; const x = RA.costeLado && RA.costeLado > COST ? setCosteX(RA.costeLado / COST) : setCosteX(1); log(`💵 aprendo de ${RA.n} operaciones reales${x > 1 ? ` · tus costes reales son mayores que los del laboratorio: costes ×${x.toFixed(2)}` : ""}`); } }
  if (apL) mem.aportes = { notas_sin_verificar: (apL.saber || []).slice(0, 20).map((x) => String(x.txt).slice(0, 300)), ideas_sin_formula: (apL.ideas || []).filter((x) => !x.r).slice(0, 10).map((x) => ({ titulo: x.titulo, idea: String(x.idea).slice(0, 300) })) };
  log(`🌡️ Mercado estudiado (${mem.mercado.length} observaciones${fng ? " · Fear&Greed sí" : ""}${conOi ? " · OI sí" : ""}) · 📚 ${fu.length} lecturas útiles`);
  // datos de retornos para la nota rápida
  const R = futuros(M, U, n), probadas = new Set(), pobl = [], Pz = mem.pesos, cont = { serie: {}, op: {}, vent: {} }, exito = { serie: {}, op: {}, vent: {} };
  const Pgen = { ...Pz, _conFng: !!fng, _conOi: conOi, _bloques: Array.isArray(mem.bloques) ? mem.bloques : [] };
  const largos = [];   // #593 · 📈 cantera de métodos LARGOS: la mitad de la evolución parte de aquí (el listón para aprobar es el mismo)
  const nichos = new Map();   // #652 · 🧬 MAP-Elites por (carril: rapido|largo|trailing|rotacion × dir: L|S|N)
  const nichoDe = (r) => `${F.carrilDe(r)}:${r.rot ? (r.rot.modo === "neutral" ? "N" : r.rot.modo === "vs_btc" ? "B" : r.rot.modo === "corto" ? "S" : "L") : r.dir > 0 ? "L" : "S"}`;
  let conNiveles = 0;   // #619 · 📏
  const evalua = (r, origen, idea) => { if (soloTrailing() && !(r && r.tr > 0)) { r = F.aTrailing(r, rnd); if (!r) return null; } const k = F.clave(r); if (probadas.has(k)) return null; probadas.add(k);
    if (!F.sinNiveles(r.f)) { conNiveles++; return null; }   /* #619 · 📏 las fórmulas que comparan NIVELES de precio (dólares, moneda frente a Bitcoin) ya no se prueban */
    let z; try { const V = F.calcula(r.f, ctx), th = F.umbralesR(V, r, I0, V0); z = notaInteligente(r, V, th, ctx, R, I0, V0); } catch (e) { return null; }
    const carril = F.carrilDe(r), pz = F.piezas(r.f), ok = pasaNota(z, carril);
    for (const g of ["serie", "op", "vent"]) for (const p of new Set(pz[g])) { cont[g][p] = (cont[g][p] || 0) + 1; if (ok) exito[g][p] = (exito[g][p] || 0) + 1; }
    const sc = puntuaNota(z, r), it = { r, k, z, sc, carril, origen, idea };
    if (ok) {
      pobl.push(it); pobl.sort((a, b) => b.sc - a.sc); if (pobl.length > 300) pobl.pop();
      const nk = nichoDe(r), arr = nichos.get(nk) || [];
      arr.push(it); arr.sort((a, b) => b.sc - a.sc); if (arr.length > 35) arr.pop();
      nichos.set(nk, arr);
    }
    if ((r.dir > 0 || (r.rot && r.rot.modo !== "corto")) && z && Number.isFinite(+z.t)) { largos.push(it); largos.sort((a, b) => b.z.t - a.z.t); if (largos.length > LARGOS_POOL) largos.pop(); }   // #593 · los mejores LARGOS (aunque aún no aprueben), para evolucionarlos
    return it; };
  // siembra: salón de la fama + ideas del usuario
  for (const x of mem.salon) { const r = F.valida(x.r); if (r) evalua(r, "salón"); }
  for (const x of SEMILLAS_USUARIO) { const r = F.valida(x.r); if (r) evalua(r, "usuario", x.idea); }
  // 🤖 LA IA DIRIGE: dos vueltas. Propone → se prueba al momento (con diagnóstico y PULIDO alrededor de su idea) → ve los resultados → corrige
  const semillas = [], resIA = [], apGan = []; let modelos = [];
  // v1.0 · #556 · 🏆 RANKING DE TUS IDEAS (solo lo lee la app, en el chat): cifras de cada idea del chat en cada prueba.
  //   Incluye si aprobó el examen oculto, así que NUNCA se pasa a ninguna IA (ni a promptIA ni al chat).
  mem.apInfo = mem.apInfo && typeof mem.apInfo === "object" ? mem.apInfo : {};
  const apI = (k) => (mem.apInfo[k] = mem.apInfo[k] || {}), apExam = (k, ex) => { if (!k || !ex) return; apI(k).ex = { t: new Date().toISOString(), aprueba: !!ex.aprueba, oc: ex.oc ? ex.oc.ret : null, n: ex.oc ? ex.oc.n : null }; };
  const notaDe = (r) => { const V = F.calcula(r.f, ctx), th = F.umbralesR(V, r, I0, V0); return notaInteligente(r, V, th, ctx, R, I0, V0); };
  const rango = (it) => (it.sc > -99 ? it.sc : -100 + Math.max(-1, it.z.ret));
  const pule = (it, ms) => { let mejor = it; const fin2 = Date.now() + ms; while (Date.now() < fin2) { const c = evalua(F.muta(mejor.r, rnd, Pgen), "IA pulida", it.idea); if (c && rango(c) > rango(mejor)) mejor = c; } return mejor; };
  const leeIA = (Rs) => { const out = []; for (const x of Rs) { const J = x.json || {};
      const HL = J.hipotesis || J["hipótesis"] || J.hypotheses || J.ideas || [];
      for (const h0 of Array.isArray(HL) ? HL : []) { const h = h0 && typeof h0 === "object" ? { ...h0, idea: h0.idea || h0.hipotesis || h0.hypothesis || h0.descripcion || "" } : h0; const r = F.ajustaSiNo(F.valida(F.normaliza(h && (h.receta || h.recipe || h.formula_receta || (h.f ? h : null))))); if (!r && h && !globalThis.__INV_MAL) { globalThis.__INV_MAL = 1; log("🤖 ejemplo de receta no válida: " + JSON.stringify(h.receta || h).slice(0, 300)); } const idea = String((h && h.idea) || "").slice(0, 240); if (r) out.push({ r, idea, ia: x.modelo }); }
      for (const l of Array.isArray(J.lecciones) ? J.lecciones : []) { const s = String(l).slice(0, 200); if (s && !mem.lecciones.some((y) => y.slice(0, 50) === s.slice(0, 50))) { mem.lecciones.unshift(s); mem.lecT = [{ t: new Date().toISOString(), txt: s }, ...(Array.isArray(mem.lecT) ? mem.lecT : [])].slice(0, 300); } }   /* #591 · 📅 con su fecha, para verlo por días */
      if (J.mercado) { mem.notaMercado = { t: new Date().toISOString(), txt: String(J.mercado).slice(0, 300), ia: x.modelo }; mem.notasMercado = [mem.notaMercado, ...(Array.isArray(mem.notasMercado) ? mem.notasMercado : [])].slice(0, 200); }
      if (typeof J.saber === "string" && J.saber.length > 200) { const nv = J.saber.slice(0, 4000); if (nv !== mem.saber) mem.saberHist = [{ t: new Date().toISOString(), txt: nv }, ...(Array.isArray(mem.saberHist) ? mem.saberHist : [])].slice(0, 30); mem.saber = nv; } }   /* #591 · 📅 cada versión de su libro, con fecha */
    return out; };
  const prueba = (lista, ms) => lista.map((s) => { const it = evalua(s.r, "IA", s.idea); if (!it) return { s, it: null, niveles: !!(s.r && s.r.f && !F.sinNiveles(s.r.f)) };   /* #621 · distinguir «compara niveles» de «repetida» */
    let inv = null; try { if (!s.r.rot) inv = notaDe({ ...s.r, dir: -s.r.dir }); } catch (e) {} const dg = diagnostica(it.z, inv), pu = pule(it, ms); return { s, it, dg, pu: pu !== it ? pu : null }; });
  let vuelta = null;
  // 📥 v1.0 · #521 · las ideas con fórmula que sacó la IA de tus aportes se examinan una vez (entrenamiento, pulido, validación y, si llegan, examen oculto)
  { mem.apVistos = Array.isArray(mem.apVistos) ? mem.apVistos : [];
    // #548 · una sola vez: las ideas del chat que ya ganaron en entrenamiento pero nunca llegaron a validación se vuelven a examinar (ahora sí se validan)
    if (!mem.ap548) { const AR0 = mem.apRes && typeof mem.apRes === "object" ? mem.apRes : {}, rev = Object.keys(AR0).filter((k) => AR0[k] && AR0[k].gana && !/validación/.test(AR0[k].res || ""));
      mem.apVistos = mem.apVistos.filter((k) => !rev.includes(k)); for (const k of rev) delete AR0[k]; mem.ap548 = 1; if (rev.length) log(`📥 ${rev.length} ideas de tus aportes que ganaban se vuelven a examinar, ahora con validación`); }
    // #560 · una sola vez: las que ganaban en entrenamiento y aún dicen «pendiente de validar» (su validación se perdió del historial) se vuelven a examinar
    if (!mem.ap560) { const AR3 = mem.apRes && typeof mem.apRes === "object" ? mem.apRes : {}, rev4 = Object.keys(AR3).filter((k) => AR3[k] && AR3[k].gana && !/validación/.test(String(AR3[k].res || "")));
      mem.apVistos = mem.apVistos.filter((k) => !rev4.includes(k)); mem.ap560 = 1; if (rev4.length) log(`📥 ${rev4.length} ideas de tus aportes sin resultado de validación se vuelven a examinar`); }
    if (!mem.ap556) { const AR2 = mem.apRes && typeof mem.apRes === "object" ? mem.apRes : {}, rev3 = Object.keys(AR2).filter((k) => /validación \d/.test(String((AR2[k] && AR2[k].res) || "")));
      mem.apVistos = mem.apVistos.filter((k) => !rev3.includes(k)); mem.ap556 = 1; if (rev3.length) log(`📥 ${rev3.length} ideas de tus aportes que pasaron la validación se vuelven a mirar para el ranking del chat`); }
    if (!mem.ap553) { const AR1 = mem.apRes && typeof mem.apRes === "object" ? mem.apRes : {}, rev2 = Object.keys(AR1).filter((k) => { const m = String((AR1[k] && AR1[k].res) || "").match(/validación (-?[\d.]+) %/); return m && +m[1] > 0; });
      mem.apVistos = mem.apVistos.filter((k) => !rev2.includes(k)); for (const k of rev2) delete AR1[k]; mem.ap553 = 1; if (rev2.length) log(`📥 ${rev2.length} ideas de tus aportes que ya pasaron la validación van ahora al examen oculto`); }
    // v1.0 · #542 · cada idea del chat se prueba también en sus VARIANTES SENSATAS, por si la IA la escribió mal: la dirección contraria, sin «abs»
    //   (con su signo, en las dos direcciones) y, si es una condición de sí/no, entrando justo cuando se cumple (u = 0,5)
    const variantes = (r0) => { const out = [r0, ...(r0.rot ? [] : [{ ...r0, dir: -r0.dir }])], sinAbs = (f) => (Array.isArray(f) ? (f[0] === "abs" ? sinAbs(f[1]) : f.map(sinAbs)) : f);
      if (JSON.stringify(r0.f).includes('"abs"')) { const f2 = sinAbs(r0.f); out.push({ ...r0, f: f2 }, ...(r0.rot ? [] : [{ ...r0, f: f2, dir: -r0.dir }])); }
      if (!r0.rot && ["y", "o", "mayor", "menor"].includes(r0.f[0]) && r0.u === undefined) out.push({ ...r0, u: 0.5 }, { ...r0, u: 0.5, dir: -r0.dir });
      return out.map((r) => F.valida(r)).filter(Boolean).filter((r, n, A) => A.findIndex((z) => F.clave(z) === F.clave(r)) === n); };
    // #581 · 📥 TUS IDEAS SIN FÓRMULA ENTRAN SÍ O SÍ
    mem.apSinF = mem.apSinF && typeof mem.apSinF === "object" ? mem.apSinF : {}; mem.apSinFInt = mem.apSinFInt && typeof mem.apSinFInt === "object" ? mem.apSinFInt : {};
    const apExtra = [], sinF = ((apL && apL.ideas) || []).filter((x) => x && !x.r && x.titulo).map((x) => ({ ...x, ks: "sf:" + F.hshTxt(String(x.id || "") + "|" + String(x.titulo)) }))
      .filter((x, i, A) => !(x.ks in mem.apSinF) && A.findIndex((y) => y.ks === x.ks) === i).reverse().slice(0, 4);
    if (sinF.length) { let J = null; try { const AP = await import("./aporta.mjs"), Rs = await iaFn(AP.promptArregla(sinF), { reserva: true, vale: (x) => !!(x && x.json && Array.isArray(x.json.recetas)) }); const b = (Array.isArray(Rs) ? Rs : []).find((x) => x && x.json && Array.isArray(x.json.recetas)); if (b) J = b.json; } catch (e) { log("📥 escribir fórmulas: " + String(e.message).slice(0, 60)); }
      for (const z of (J && J.recetas) || []) { const x = sinF[+z.n]; if (!x || x.r) continue; const r = F.ajustaSiNo(F.valida(F.normaliza(z.receta))); if (r) x.r = r; }
      mem.apRes = mem.apRes && typeof mem.apRes === "object" ? mem.apRes : {}; let ok = 0;
      for (const x of sinF) { if (x.r) { const k = F.clave(x.r); mem.apSinF[x.ks] = k; delete mem.apSinFInt[x.ks]; apExtra.push({ ...x, k }); ok++; continue; }
        const n = (mem.apSinFInt[x.ks] = (mem.apSinFInt[x.ks] || 0) + 1); if (n >= 3) { mem.apSinF[x.ks] = null; delete mem.apSinFInt[x.ks]; mem.apRes[x.ks] = { t: new Date().toISOString(), res: "❌ no se ha podido escribir como fórmula en 3 intentos: usa datos que el laboratorio no tiene (solo precio, volumen, financiación, Bitcoin y la hora)", gana: false }; } }
      log(`📥 ideas de tus aportes sin fórmula: ${ok} de ${sinF.length} escritas como fórmula (se examinan ahora)`); }
    const apP = [...((apL && apL.ideas) || []), ...apExtra].filter((x) => x && x.r && x.k && !mem.apVistos.includes(x.k)).reverse().slice(0, 8)   /* #566 · las MÁS ANTIGUAS primero: ninguna se queda esperando para siempre */
      .flatMap((x) => { const r0 = F.ajustaSiNo(F.valida(x.r));
        if (!r0) { mem.apRes = mem.apRes && typeof mem.apRes === "object" ? mem.apRes : {}; mem.apRes[x.k] = { t: new Date().toISOString(), res: "❌ descartada: la receta no se puede calcular con los datos del laboratorio", gana: false }; mem.apVistos.unshift(x.k); return []; }   /* #566 · antes se quedaba en cola para siempre, sin veredicto */
        return variantes(r0).map((r, n) => ({ r, idea: `📥 ${x.titulo}${n ? " (variante)" : ""}: ${x.idea}`.slice(0, 400), ia: "📥 tu aporte", ap: x.k })); });
    if (apP.length) { semillas.push(...apP); const rAp = prueba(apP, Math.min(20000, (minutos * 60e3 * 0.06) / apP.length)); resIA.push(...rAp);
      for (const x of rAp) for (const c of [x.it, x.pu]) if (c && pasaNota(c.z, c.carril) && !apGan.some((y) => y.k === c.k)) { if (x.s && x.s.ap) c.apK = x.s.ap; apGan.push(c); } mem.apVistos = [...new Set(apP.map((x) => x.ap)), ...mem.apVistos].slice(0, 1000); log(`📥 ${apP.length} ideas de tus aportes examinadas`); } }
  for (let v = 0; v < (conDirectora ? 0 : 2) /* #725 · con la directora sobra la pregunta fija de siempre (y le gastaba el cupo) */ && Date.now() < t0 + minutos * 60e3 * 0.5; v++) {
    let Rs = []; try { Rs = await iaFn(promptIA(mem, fu.length ? fu : mem.fuentes, mercadoTxt, vuelta, sinWeb, radioTxt)); } catch (e) { log("🤖 IA: " + String(e.message).slice(0, 80)); }
    for (const x of Rs) if (!modelos.includes(x.modelo)) modelos.push(x.modelo);
    const nuevas = leeIA(Rs); semillas.push(...nuevas); const res = prueba(nuevas, nuevas.length ? Math.min(25000, (minutos * 60e3 * (soloTrailing() ? 0.05 : 0.12)) / nuevas.length)   /* #718 · menos pulir a ciegas, más leer el mercado */ : 0); resIA.push(...res);
    log(`🤖 IA · vuelta ${v + 1}: ${Rs.length} IA respondieron · ${nuevas.length} hipótesis válidas · ${res.filter((x) => x.it && pasaNota(x.it.z, x.it.carril)).length} ganan tal cual · ${res.filter((x) => x.pu && pasaNota(x.pu.z, x.pu.carril)).length} ganan pulidas`);
    if (!Rs.length) break;
    vuelta = res.filter((x) => x.it).map((x) => ({ idea: x.s.idea, receta: x.s.r, entrenamiento: { ret: +(x.it.z.ret * 100).toFixed(1), ret2: x.it.z.ret2 != null ? +(x.it.z.ret2 * 100).toFixed(1) : null, op_dia: +x.it.z.od.toFixed(2), t: +x.it.z.t.toFixed(2) }, diagnostico: x.dg,
      pulida: x.pu ? { receta: x.pu.r, ret: +(x.pu.z.ret * 100).toFixed(1), op_dia: +x.pu.z.od.toFixed(2), gana: pasaNota(x.pu.z, x.pu.carril) } : null })); }
  mem.lecciones = mem.lecciones.slice(0, 30);
  log(conDirectora ? `🧭 Las ideas nuevas las trae la directora (más abajo) · ${semillas.length} ideas sueltas examinadas` : `🤖 IA investigadora: ${modelos.length ? modelos.join(", ") : "ninguna disponible"} · ${semillas.length} hipótesis válidas`);
  // siembra equilibrada en los 4 carriles: rápido, largo, trailing y rotación
  const carriles = soloTrailing() ? ["trailing"] : ["rapido", "largo", "trailing", "rotacion"];
  for (let k = 0; k < 160; k++) evalua(F.inventa(rnd, Pgen, carriles[k % carriles.length]), "inventada");
  // #716 · 🔭 LEER EL MERCADO: antes de combinar al azar, se busca en el ENTRENAMIENTO qué pasaba justo antes de los movimientos que el trailing gana, y la regla que
  //   sale es una familia nueva. Se examina como cualquier otra y la evolución parte también de ellas. Hasta un tercio del tiempo, con un trailing distinto cada vez.
  const halladas = [], dialogos = []; if (soloTrailing()) { const banco = {}, ordenTr = F.TRS.slice().sort(() => rnd() - 0.5), webFn = (p, web = true) => webIA(p, jsonSuelto, { log, web }), flojas = sinHistoria(ctx, I0, V0), vacias = flojas.map((x) => x.s), gram = gramaticaIA(vacias) + avisoSeries(flojas), DD = { M, U, T, I0, V0 }; let medIA = [], dicho = "", leido = "", items = [];
    const cif = (z) => `${(z.ret * 100).toFixed(0)} % en total${Array.isArray(z.ters) ? ` (gana en ${z.ters.filter((x) => x > 0).length} de 3 épocas)` : ""} con ${z.n} operaciones (${z.od.toFixed(2)} al día), fiabilidad ${z.t.toFixed(1)}, con costes dobles ${((z.ret2 || 0) * 100).toFixed(0)} %`;
    // #718 · tiempo PROPIO para leer el mercado; #725 · una pasada antes de la directora (para que tenga qué mirar) y otra después, con las medidas que ella proponga
    const lee = (tope, desde) => { for (let v = desde; v < desde + 4 && (v === desde || Date.now() < tope); v++) { try {
      const z = descubre(DD, ctx, { rnd, P: { ...Pgen, _medidasIA: medIA.map((x) => x.f) }, banco, tr: ordenTr[v % 4], maxMedidas: (banco.L ? banco.L.length : 0) + 300, ms: Math.max(3000, (tope - Date.now()) * (v === desde ? 0.45 : 0.05)), max: 25 }); let pasan = 0;
      for (const x of z.reglas) { const it = evalua(x.r, "leída en el mercado", x.idea); if (!it) continue; const h = { it, x }; halladas.push(h); for (const tr of F.TRS) if (tr !== x.r.tr) { const o = evalua({ ...x.r, tr }, "leída en el mercado", x.idea); if (o && rango(o) > rango(h.it)) h.it = o; } if (pasaNota(h.it.z, h.it.carril)) pasan++; }
      dicho = `Mi última lectura miró ${z.momentos} momentos con ${z.medidas} medidas: ${z.vistas || 0} situaciones prometedoras y ${z.reglas.length} por encima de la suerte; ${pasan} ganan operando.`;
      log(`🔭 Leo el mercado (${v + 1}): ${z.momentos} momentos × ${z.medidas} medidas inventadas${medIA.length ? ` (${medIA.length} propuestas por la IA)` : ""} · trailing ${z.tr} ATR · ${z.vistas || 0} situaciones prometedoras, ${z.reglas.length} por encima de la suerte (${z.liston}) · ${pasan} ganan operando`); } catch (e) { log("🔭 " + String(e.message).slice(0, 80)); break; } } };
    lee(Date.now() + minutos * 60e3 * 0.16, 0);
    const leido785 = () => { const v = new Set(); return halladas.filter((h) => h.it && h.it.z && h.it.z.t > 0 && !v.has(h.it.k) && v.add(h.it.k)).sort((a, b) => b.it.z.t - a.it.z.t).slice(0, 8).map((h) => `${corta(F.describe(h.it.r), 200)} → ${cif(h.it.z)}`).join(" | "); };
    // #725 · 🧭 LA DIRECTORA: ve el expediente entero, decide ella qué preguntar y a quién, lo comprueba con datos y crea familias. Nada de preguntas escritas de antemano
    if (conDirectora) { try { const w = await leeFn(); items = (w && w.items) || []; leido = lecturas(items); log(`📚 Leo cripto y Hyperliquid para la directora: ${items.length} lecturas útiles${w && w.porFuente ? " · " + Object.entries(w.porFuente).map(([f, c]) => `${f}: ${c.error && !c.utiles ? c.error : c.utiles}`).join(" · ") : ""}`); } catch (e) { log("📚 no he podido leer internet esta vez"); }
      const topeH = Date.now() + minutos * 60e3 * 0.36, w = (o) => Object.entries(o || {}).sort((x, y) => y[1] - x[1]).slice(0, 7).map((x) => x[0]).join(", "), pracA = practicaIA(await agenteFn().catch(() => null), FRASE_PROHIBIDA_IA), previas = (Array.isArray(mem.dialogos) ? mem.dialogos : []).filter((x) => x && x.libre).slice(0, 8);
      const exp = [`MERCADO: ${mercadoTxt}`, radioTxt ? `RADIOGRAFÍA DE LA HISTORIA: ${radioTxt}` : "", `DINERO REAL (sin importes ni nombres): ${((mem.realAnon && mem.realAnon.txt) || ["sin datos"]).join(" ")}`, `LO QUE ESTÁ ABIERTO: ${abiertoAnonimo(realS).join(" ")}`, `ESTADO DE LA APP: ${saludAnonima(realS).join(" ")}`,
        `LABORATORIO CLÁSICO (lo que gana en su historia de entrenamiento): ${mem.lab ? corta(JSON.stringify(mem.lab), 1500) : "sin datos"}`,
        `TU EQUIPO INVENTOR: ${mem.rondas || 0} rondas y ${(+mem.probadas || 0).toLocaleString("es-ES")} fórmulas probadas. ${resumenArchivo(mem.archivo)} ${dicho} ${leido785() ? `LO MEJOR QUE ACABO DE LEER EN EL MERCADO (medido hoy, pártelo, combínalo o busca por qué pasa): ${leido785()}.` : ""} Piezas que más aparecen en lo que gana: ${w(Pz.serie)}; operaciones: ${w(Pz.op)}.`,
        `LO MEJOR QUE TIENE EN ENTRENAMIENTO: ${corta(JSON.stringify(entrenoParaIA(mem.entreno).slice(0, 5).map((x) => ({ en_palabras: corta(x.en_palabras, 160), entrenamiento: x.entrenamiento }))), 1600)}`,
        `FAMILIAS YA INVENTADAS: ${(mem.familias || []).slice(0, 8).map((x) => `${x.nombre || corta(x.nom, 110)} (${x.gana ? "gana" : "no gana"} en entrenamiento)`).join(" | ") || "ninguna"}`,
        `LECCIONES MEDIDAS (firmes, escritas por los números): ${(mem.lecciones || []).filter((x) => /^Medido:/.test(x)).slice(0, 8).map((x) => corta(x, 200)).join(" | ") || "ninguna todavía"}`, `OPINIONES DE OTRAS IA (sin comprobar, no te fíes): ${(mem.lecciones || []).filter((x) => !/^Medido:/.test(x)).slice(0, 5).map((x) => corta(x, 140)).join(" | ") || "ninguna"}`, `LO QUE EL USUARIO HA ENSEÑADO (sin comprobar): ${mem.aportes ? corta(JSON.stringify(mem.aportes), 900) : "nada"}`,
        pracA.length ? `LO QUE EL AGENTE VE AL OPERAR DE VERDAD (problemas prácticos, medidos): ${pracA.join(" ")}` : "",   /* #740 · 🎓 solo ejecución: ni resultados de métodos, ni monedas, ni importes */
        `TUS INVESTIGACIONES ANTERIORES (no las repitas; continúalas solo si tienes algo nuevo): ${previas.map((x) => `${x.tema}: ${x.verdad ? corta(x.verdad, 260) : "sin comprobar"}`).join(" | ") || "ninguna"}`].filter(Boolean).join("\n");
      const espera = async () => { if (Date.now() + esperaMs + 90e3 > topeH) return false; await new Promise((ok) => setTimeout(ok, esperaMs)); return true; };
      const yaVistas = new Map(); try { const D1 = await dirige({ vacias, vecina: (r) => { try { const V = F.calcula(r.f, ctx), th = F.umbralesR(V, r, I0, V0); const z = notaInteligente(r, V, th, ctx, R, I0, V0); return z.n >= 15 ? z.ret : NaN; } catch (e) { return NaN; } }, memo: mem.directora || null, exp, gram, leido: leido.slice(0, 2600), items, iaFn, webFn, log, espera, queda: () => topeH - Date.now(), medir: (q) => { try { return mide(DD, ctx, q, banco, rnd); } catch (e) { return null; } },
          probar: (r, nombre) => { const k0 = F.clave(r); if (yaVistas.has(k0)) return yaVistas.get(k0);   /* si la vuelve a proponer (p. ej. al crear la familia) vale lo ya medido, no «sin operaciones» */ const it = evalua(r, "de la directora", "🧭 " + corta(nombre, 300)) || pobl.find((x) => x && x.k === k0); if (!it) return null; let m = it; for (const tr of F.TRS) if (tr !== r.tr) { const o = evalua({ ...r, tr }, "de la directora", "🧭 " + corta(nombre, 300)); if (o && rango(o) > rango(m)) m = o; } const z = { it: m, gana: pasaNota(m.z, m.carril), nom: F.describe(m.r), t: m.z.ter > 0 ? +m.z.t : Math.min(+m.z.t, +m.z.t / 2) /* #728 · lo que solo ganó en una época vale la mitad: así aprende a buscar lo que aguanta */, txt: cif(m.z) }; yaVistas.set(k0, z); return z; } });
        if (D1) { mem.directora = aprende(mem.directora, D1, { veto: FRASE_PROHIBIDA_IA, lab: mem.lab }); log(`🧠 Memoria de la directora: ${mem.directora.rondas} rondas · ${mem.directora.preg.length} preguntas recordadas · ${mem.directora.hechos.length} mediciones · ${mem.directora.reglas.length} reglas suyas`); for (const x of D1.ias) if (!modelos.includes(x)) modelos.push(x); medIA = D1.medidas; const nomDe = new Map(D1.familias.filter((x) => x.it).map((x) => [x.it.k, x]));
          for (const x of D1.nuevas) { if (halladas.some((h) => h.it.k === x.it.k)) continue; const fa = nomDe.get(x.it.k); if (fa || x.gana) halladas.push({ it: x.it, dudosa: !!(fa && fa.dudosa) /* 😈 no sirve de madre de otras */, x: { idea: fa ? "🧭 " + fa.porque : "🧭 " + corta(x.nombre, 300), nombre: fa ? fa.nombre : undefined, reg: "todos" } }); }
          for (const l of D1.medido || []) if (!FRASE_PROHIBIDA_IA.test(l) && !mem.lecciones.some((y) => y.slice(0, 50) === l.slice(0, 50))) { mem.lecciones.unshift(l); mem.lecT = [{ t: new Date().toISOString(), txt: l }, ...(Array.isArray(mem.lecT) ? mem.lecT : [])].slice(0, 300); } mem.lecciones = mem.lecciones.slice(0, 30);
          dialogos.push({ t: new Date().toISOString(), libre: 1, tema: D1.tema, turnos: D1.turnos, conclusion: D1.conclusion, verdad: D1.verdad, respaldo: D1.respaldo, familias: D1.familias.map(({ it, ag, ...x }) => x), avisos: D1.avisos, ias: D1.ias, acabada: D1.acabada }); } } catch (e) { log("🧭 " + String(e.message).slice(0, 80)); } }
    if (medIA.length || minutos >= 5) lee(Date.now() + minutos * 60e3 * 0.12, 4);
    if (dialogos.length) mem.dialogos = [...dialogos.reverse(), ...(Array.isArray(mem.dialogos) ? mem.dialogos : [])].slice(0, 40); }
  const madresL = () => halladas.filter((h) => h.it.sc > -99 && !h.dudosa).map((h) => h.it);
  // 🧬 evolución MAP-Elites por nichos hasta agotar el tiempo
  const fin = t0 + minutos * 60e3; let gen = 0;
  while (Date.now() < fin) {
    const t = rnd(), nKeys = [...nichos.keys()];
    const deNicho = nKeys.length > 0 && rnd() < 0.65;
    const deL = !deNicho && largos.length > 0 && rnd() < MITAD_LARGOS;
    const mL = madresL(), deM = mL.length > 0 && rnd() < 0.35;   /* #716 · 🔭 */
    const L = deM ? mL : deNicho ? nichos.get(nKeys[Math.floor(rnd() * nKeys.length)]) : deL ? largos : pobl;
    const pa = () => L[Math.floor(Math.pow(rnd(), 2) * Math.min(L.length, 120))];
    const carrilRnd = carriles[Math.floor(rnd() * carriles.length)];
    const r = !L.length || t < 0.25 ? F.inventa(rnd, Pgen, carrilRnd) : t < 0.65 ? F.muta(pa().r, rnd, Pgen) : F.cruza(pa().r, pa().r, rnd);
    evalua(r, deNicho ? "evolución (nichos)" : deL ? "evolución (largos)" : "evolución"); gen++;
    if (gen % 2000 === 0) log(`🧬 ${probadas.size} fórmulas · ${pobl.length} buenas · ${nichos.size} nichos · mejor nota ${pobl[0] ? pobl[0].sc.toFixed(2) : "-"}`);
  }
  // ✂️ #652 · poda automática por ablación: intenta simplificar las 25 mejores de entrenamiento (menos piezas = menos sobreajuste)
  { let podadas = 0;
    const topPoda = [...pobl.slice(0, 15), ...[...nichos.values()].map((a) => a[0]).filter(Boolean)].filter((x, i, A) => A.findIndex((y) => y.k === x.k) === i).slice(0, 25);
    for (const it of topPoda) {
      for (const vr of F.variantesPoda(it.r)) {
        const c = evalua(vr, "poda", it.idea);
        if (c && c.sc >= it.sc * 0.95 && pasaNota(c.z, c.carril)) podadas++;
      }
    }
    if (podadas) log(`✂️ Poda por ablación: ${podadas} variantes más simples mantienen ≥ 95 % de la nota en entrenamiento`); }
  // ✅ validación (3 meses siguientes, todavía antes del examen oculto)
  // #652 · garantiza representación de todos los nichos (rápido, largo, trailing, rotación) además de la población global
  const poolVal = [...pobl];
  for (const arr of nichos.values()) for (const it of arr.slice(0, 6)) if (!poolVal.some((y) => y.k === it.k)) poolVal.push(it);
  poolVal.sort((a, b) => b.sc - a.sc);
  const val = [], ideas = new Set();
  const aValidar = distintas(pobl, (it) => { const V = F.calcula(it.r.f, ctx), th = F.umbralesR(V, it.r, I0, V0); return (it.r.tr || it.r.rot ? F.operaciones(it.r, V, th, U, I0, V0, ctx) : F.operaciones(it.r, V, th, U, I0, V0)).map((x) => x[0] + "|" + x[1]); }, 60);   /* #610 · 🌈 */
  for (const it of poolVal) { if (aValidar.length >= 75) break; if (!aValidar.some((y) => y.k === it.k)) aValidar.push(it); }
  log(`🌈 A validación: ${aValidar.length} ideas distintas (de ${pobl.length} que ganaban en entrenamiento · ${nichos.size} nichos activos)`); for (const it of apGan) if (!aValidar.some((y) => y.k === it.k)) aValidar.push(it);
  // #713 · 🌈 «la misma idea» = misma cripto en los mismos 3 días. Antes se comparaba la hora EXACTA y las variantes que entraban unas horas antes o después pasaban como distintas
  const ovDe = (o) => o.filter((x) => x[0] >= V0 && x[0] < CUT).map((x) => Math.floor(x[0] / 72) + "|" + x[1]);
  for (const it of aValidar) { const V = F.calcula(it.r.f, ctx), th = F.umbralesR(V, it.r, I0, V0), o = F.operaciones(it.r, V, th, U, I0, n - 1, ctx), pl = F.plazasDe(it.r), va = cartera(o.map((x) => x.slice()), M, V0, CUT, pl);
    it.ov = ovDe(o); it.va = { ret: +(va.ret * 100).toFixed(1), pf: +(+va.pf).toFixed(2), n: va.n, od: +(+va.opsDia).toFixed(2), t: +(+va.t).toFixed(2) }; if (va.ret > 0 && va.pf >= 1.2 && va.n >= 15) val.push(it); }
  // #716 · las leídas en el mercado van TODAS a validación (aunque no estén entre las 75 mejores)
  for (const { it } of halladas) { if (it.va || !pasaNota(it.z, it.carril)) continue; const V = F.calcula(it.r.f, ctx), th = F.umbralesR(V, it.r, I0, V0), o = F.operaciones(it.r, V, th, U, I0, n - 1, ctx), va = cartera(o.map((x) => x.slice()), M, V0, CUT, F.plazasDe(it.r)); it.ov = ovDe(o); it.va = { ret: +(va.ret * 100).toFixed(1), pf: +(+va.pf).toFixed(2), n: va.n, od: +(+va.opsDia).toFixed(2), t: +(+va.t).toFixed(2) }; if (va.ret > 0 && va.pf >= 1.2 && va.n >= 15 && !val.includes(it)) val.push(it); }
  // #728 · ⏳ cómo les va a las familias de la directora desde que las inventó (dato de verdad: no existía cuando las creó)
  if (mem.directora) { try { sigueFamilias(mem.directora, (r, t) => { let i = T.findIndex((x) => x >= t); if (i < 0 || i > n - 24) return null; const V = F.calcula(r.f, ctx), th = F.umbralesR(V, r, I0, V0), o = F.operaciones(r, V, th, U, i, n - 1, ctx); const z = cartera(o.map((x) => x.slice()), M, i, n, F.plazasDe(r)); return { ret: z.ret, n: z.n }; }); const q = mem.directora.segui || []; if (q.length) log(`⏳ Sigo ${q.length} familias de la directora desde que nacieron${mem.directora.despues && mem.directora.despues.n ? ` · con más de 21 días: ${mem.directora.despues.n}, siguen ganando ${mem.directora.despues.bien}` : ""}`); } catch (e) { log("⏳ " + String(e.message).slice(0, 80)); } }
  try { const r = await fetch(`https://raw.githubusercontent.com/${REPO}/datos-mercado/estado.json?t=${Date.now()}`, { signal: AbortSignal.timeout(8000) }); if (r.ok) { const e = await r.json(); mem.datosPropios = { desde: String(e.desde).slice(0, 25), horas: +e.horas || 0, criptos: +e.criptos || 0 }; } } catch (e) {}
  { const fm = new Map((Array.isArray(mem.familias) ? mem.familias : []).map((x) => [x.k, x])); for (const { it, x } of halladas) { const ant = fm.get(it.k); fm.set(it.k, { k: it.k, r: it.r, nom: F.describe(it.r).slice(0, 300), nombre: x.nombre || (ant && ant.nombre) || undefined, idea: x.idea, reg: x.reg, t: (ant && ant.t) || new Date().toISOString(), veces: ((ant && ant.veces) || 0) + 1, tr: { ret: +(it.z.ret * 100).toFixed(1), n: it.z.n }, gana: pasaNota(it.z, it.carril), va: it.va || null, vale: val.includes(it) }); }
    mem.familias = [...fm.values()].sort((a, b) => (b.vale ? 1 : 0) - (a.vale ? 1 : 0) || (b.gana ? 1 : 0) - (a.gana ? 1 : 0) || String(b.t).localeCompare(String(a.t))).slice(0, 80); mem.familiasTotal = (+mem.familiasTotal || 0) + halladas.filter((h) => h).length;
    if (halladas.length) log(`🔭 Familias inventadas leyendo el mercado: ${halladas.length} esta ronda · ${halladas.filter((h) => pasaNota(h.it.z, h.it.carril)).length} ganan en entrenamiento · ${halladas.filter((h) => val.includes(h.it)).length} también en validación`); }
  val.sort((a, b) => b.va.t - a.va.t);
  // #643/#653 · 🎓 listón que sube con los intentos con tope cuantitativo realista (IS: 2,5..3,2 · OOS: 1,5..2,0) y cupo de 3 por semana
  w.lis = { is: liston(INV_IS_T, ((+mem.probadas || 0) + probadas.size) / (F.HS.length * F.SLS.length), INV_IS_T + LISTON_MARGEN_IS), oos: liston(INV_OOS_T, (+mem.examinadas || 0) + 1, INV_OOS_T + LISTON_MARGEN_OOS) }; const SEM = Math.floor(Date.now() / (7 * 864e5)); let esperan = 0;
  if (SIN_FIABILIDAD) { w.lis.is = 0; w.lis.oos = INV_OOS_FIJO; }   /* #677 · sin listón de fiabilidad */
  // 🎓 examen oculto: las 5 mejores de validación (de ideas distintas), una sola vez cada fórmula
  // #775 · 🗺️ fuera las que ganan en un mercado y se hunden en otro (entrenamiento + 3 meses de validación; nunca lo oculto)
  { let q = 0; for (let j = val.length - 1; j >= 0; j--) { const it = val[j]; try { const V = F.calcula(it.r.f, ctx), th = F.umbralesR(V, it.r, I0, V0), o = F.operaciones(it.r, V, th, U, I0, n - 1, ctx), z = seHunde(cartera(o.map((x) => x.slice()), M, I0, CUT, F.plazasDe(it.r), 0, 1, { detalle: true }).trades, M.BTC && M.BTC.C); if (z) { val.splice(j, 1); q++; } } catch (e) {} } if (q) log(`🗺️ ${q} ideas fuera: ganaban en un mercado y se hundían en otro`); }
  const desc = new Set(mem.descartes), apr = new Set(mem.aprobadas.map((x) => x.k)), exams = [];
  // #713 · 🌈 tampoco variantes de una idea que YA está aprobada: si acertó por suerte, acertarían todas y llenarían el podio de lo mismo
  const usadas = []; for (const a of mem.aprobadas) for (const r0 of (a.rs || [a.r])) { try { const r = F.valida(r0); if (!r) continue; const V = F.calcula(r.f, ctx); usadas.push(new Set(ovDe(F.operaciones(r, V, F.umbralesR(V, r, I0, V0), U, I0, n - 1, ctx)))); } catch (e) {} }
  for (const it of val) { if (Date.now() > fin + 20 * 60e3) break; if (desc.has(it.k) || apr.has(it.k)) continue;   /* #676 · sin tope de 5 por ronda (decisión del usuario): examina TODOS los válidos; solo para si se acaba el tiempo del trabajo */
    const S = new Set(it.ov || []); if (usadas.some((U2) => { let c = 0; for (const x of S) if (U2.has(x)) c++; return c > 0.5 * Math.min(S.size, U2.size); })) continue;
    if (!apGan.some((y) => y.k === it.k) && !cupo(mem, it.k, SEM)) { esperan++; continue; } usadas.push(S);   /* #643 · 🎟️ cupo (tus ideas del chat no esperan) */
    w.lis.oos = SIN_FIABILIDAD ? INV_OOS_FIJO : liston(INV_OOS_T, (+mem.examinadas || 0) + 1, INV_OOS_T + LISTON_MARGEN_OOS);   /* #676 · el listón sube con cada examinado, también dentro de la ronda */
    const ex = examen(it.r, ctx, R, w, rnd); exams.push({ it, ex }); mem.examinadas = (mem.examinadas || 0) + 1;
    { const ag = apGan.find((y) => y.k === it.k); if (ag) { apExam(ag.apK, ex); log(`📥 una idea de tus aportes pasó la validación y ha hecho el examen oculto: ${ex.aprueba ? "✅ APRUEBA (ahora, cuarentena)" : "no aprueba"}`); } }
    if (ex.aprueba) mem.aprobadas.unshift({ th: umbralesDe(it.r, ctx, I0, V0), k: it.k, r: it.r, g: gDe(it.r), nom: F.describe(it.r), idea: it.idea || null, origen: it.origen, ...(it.apK ? { apK: it.apK } : {}), desde: new Date().toISOString(), tr: { ret: +(it.z.ret * 100).toFixed(1), od: +it.z.od.toFixed(2), t: +it.z.t.toFixed(2) }, va: it.va, ex });
    else mem.descartes.unshift(it.k); }
  // v1.0 · #553 · 📥 las ideas del chat que pasan la validación van SIEMPRE al examen oculto (antes solo las 5 mejores de toda la ronda).
  { const apK = new Set(apGan.map((x) => x.k)), hechos = new Set(exams.map((e) => e.it.k));
    for (const it of val) { if (apK.has(it.k) && it.apK && !hechos.has(it.k) && (desc.has(it.k) || apr.has(it.k))) { const I = apI(it.apK); if (!I.ex) I.ex = { t: new Date().toISOString(), aprueba: apr.has(it.k), oc: null, n: null, antes: 1 }; }   // #556b · ya hizo el examen otra vez: se apunta su resultado sin repetirlo
      if (!apK.has(it.k) || hechos.has(it.k) || desc.has(it.k) || apr.has(it.k)) continue;
      const ex = examen(it.r, ctx, R, w, rnd); exams.push({ it, ex }); hechos.add(it.k); mem.examinadas = (mem.examinadas || 0) + 1;
      if (ex.aprueba) mem.aprobadas.unshift({ th: umbralesDe(it.r, ctx, I0, V0), k: it.k, r: it.r, g: gDe(it.r), nom: F.describe(it.r), idea: it.idea || null, origen: it.origen, ...(it.apK ? { apK: it.apK } : {}), desde: new Date().toISOString(), tr: { ret: +(it.z.ret * 100).toFixed(1), od: +it.z.od.toFixed(2), t: +it.z.t.toFixed(2) }, va: it.va, ex });
      else mem.descartes.unshift(it.k); apExam(it.apK, ex); log(`📥 una idea de tus aportes pasó la validación y ha hecho el examen oculto: ${ex.aprueba ? "✅ APRUEBA (ahora, cuarentena)" : "no aprueba"}`); } }
  // 👥 EQUIPOS de inventos: los mejores de validación que NO se parecen entre sí (comparten < 50 % de operaciones), de 2 a 4.
  { const base = []; for (const it of val) { if (base.length >= 6) break; const S = new Set(it.ov || []); if (base.some((b) => { let c = 0; for (const x of S) if (b.S.has(x)) c++; return c > 0.5 * Math.min(S.size, b.S.size); })) continue; base.push({ it, S }); }
    const combos = []; for (let a = 0; a < base.length; a++) for (let b = a + 1; b < base.length; b++) { combos.push([a, b]); for (let c = b + 1; c < base.length; c++) { combos.push([a, b, c]); for (let d = c + 1; d < base.length; d++) combos.push([a, b, c, d]); } }
    let ne = 0; for (const cb of combos.slice(0, 12)) { const its = cb.map((i) => base[i].it), k = "eq:" + its.map((x) => x.k).sort().join("+"); if (desc.has(k) || apr.has(k)) continue; if (!cupo(mem, k, SEM)) { esperan++; continue; }
      const ex = examen(its.map((x) => x.r), ctx, R, w, rnd); ne++; mem.examinadas = (mem.examinadas || 0) + 1; exams.push({ it: { k, r: its[0].r, eq: its }, ex });
      if (ex.aprueba) mem.aprobadas.unshift({ k, rs: its.map((x) => x.r), ths: its.map((x) => umbralesDe(x.r, ctx, I0, V0)), g: { eq: its.map((x) => gDe(x.r)) }, nom: `👥 Equipo de ${its.length}: ` + its.map((x) => F.describe(x.r)).join(" ‖ "), idea: its.map((x) => x.idea).filter(Boolean).join(" ‖ ") || null, origen: "equipo", desde: new Date().toISOString(), va: null, ex });
      else mem.descartes.unshift(k); }
    if (ne) log(`👥 ${ne} equipos de inventos examinados`); }
  mem.descartes = mem.descartes.slice(0, 5000);
  // 🎲 v1.0 · #515 · CASI DEL INVESTIGADOR para el PODIO ÚNICO del modo especulativo: las mismas cifras que las «casi» del laboratorio
  { const casiI = new Map(), z = (q) => ({ ret: +q.ret, pf: +q.pf, n: q.n, dd: +q.dd, opsDia: +q.opsDia });
    const metricas = (r) => { const V = F.calcula(r.f, ctx), th = F.umbralesR(V, r, I0, V0), o = F.operaciones(r, V, th, U, I0, n - 1, ctx), pl = F.plazasDe(r), cp = (a, b) => cartera(o.map((x) => x.slice()), M, a, b, pl);
      const D0 = cartera(o.map((x) => x.slice()), M, I0, n - 1, pl, 0, 1, { detalle: true }), ex = extrasCasi(D0.trades || [], M.BTC && M.BTC.C);   // #597 · por mercado y sin el 5 % mejor
      return { a: z(cp(I0, n - 1)), b: z(cp(Math.max(I0, n - 1 - 180 * 24), n - 1)), o: z(cp(CUT, n - 1)), is: z(cp(I0, CUT)), th: umbralesDe(r, ctx, I0, V0), g: gDe(r), ...ex, _dias: D0.dias ? Array.from(D0.dias) : null }; };
    const fuente = [...SEMILLAS_USUARIO.map((x) => ({ r: F.valida(x.r), idea: x.idea, titulo: x.titulo, origen: "usuario" })), ...val.slice(0, 15).map((it) => ({ r: it.r, idea: it.idea, origen: it.origen, apK: it.apK })), ...(mem.casi || []).map((c) => ({ r: F.valida(c.r), idea: c.idea, origen: c.origen, apK: c.apK }))];
    for (const x of fuente) { if (!x.r) continue; const k = F.clave(x.r); if (casiI.has(k)) continue; try { casiI.set(k, { k, r: x.r, nom: F.describe(x.r), titulo: x.titulo || (SEMILLAS_USUARIO.find((u) => F.clave(F.valida(u.r) || {}) === k) || {}).titulo || null, idea: x.idea || null, origen: x.origen, ...metricas(x.r), t: new Date().toISOString(), ...(/^📥/.test(String(x.idea || "")) ? { ap: 1 } : {}), ...(x.apK ? { apK: x.apK } : {}) }); }   /* v1.0 · #541 · ap: nace de algo que le pasaste en el chat */ catch (e) { log("casi: " + String(e.message).slice(0, 60)); } }
    mem.casi = [...casiI.values()].filter((c) => c.a.ret > 0 && c.b.ret > 0).sort((p, q) => q.b.ret - p.b.ret).slice(0, 20);
    // #637/#653 · 💶 CARTERA FICTICIA DE 1.000 € + reloj persistente de cuarentena en pruebas (papelT0)
    { const P0 = mem.papel && typeof mem.papel === "object" ? mem.papel : {}, T0hist = { ...(mem.papelT0 && typeof mem.papelT0 === "object" ? mem.papelT0 : {}) };
      for (const [k, v] of Object.entries(P0)) if (v && v.t0 && !T0hist[k]) T0hist[k] = v.t0;
      const Pn = {}, ahora = new Date().toISOString(), ahoraMs = Date.now();
      for (const c of mem.casi) { try {
          const t0p = reloj0(T0hist, c.k, P0[c.k] && P0[c.k].t0, ahora), hC = c.r.tr > 0 ? 168 : c.r.rot ? c.r.rot.cada : F.HS[c.r.h] || 0;
          const dmin = cuarDe(hC >= 48).dias, dias = diasT0(t0p, ahoraMs);
          const i0 = T.findIndex((t) => t >= Date.parse(t0p)); let pp = { t0: t0p, dias, dmin, eur: 1000, ret: 0, n: 0, gan: 0, per: 0, dd: 0, serie: [1000] };
          if (i0 >= 0 && i0 < n - 2) { const V = F.calcula(c.r.f, ctx), th = F.umbralesR(V, c.r, I0, V0), o = F.operaciones(c.r, V, th, U, I0, n - 1, ctx), z = cartera(o.map((x) => x.slice()), M, i0, n - 1, F.plazasDe(c.r), 0, 1, { detalle: true }), serie = [1000]; let e = 1;
            for (const v of z.dias || []) { e *= 1 + v; serie.push(1000 * e); } const fin = 1000 * (1 + z.ret), k = serie[serie.length - 1] > 0 ? fin / serie[serie.length - 1] : 1; for (let q = 1; q < serie.length; q++) serie[q] = +(serie[q] * Math.pow(k, q / (serie.length - 1))).toFixed(2);
            const tr = z.trades || []; pp = { t0: t0p, dias, dmin, eur: +fin.toFixed(2), ret: +(+z.ret).toFixed(4), n: z.n, gan: tr.filter((x) => x[3] > 0).length, per: tr.filter((x) => x[3] <= 0).length, dd: +(+z.dd || 0).toFixed(4), serie: serie.slice(-120) }; }
          c.papel = pp; Pn[c.k] = pp; } catch (e) { log("💶 cartera ficticia: " + String(e.message).slice(0, 60)); } }
      mem.papelT0 = podaT0(T0hist, ahoraMs, 300);
      mem.papel = Pn; mem.casi = mem.casi.filter((c) => !(c.papel && c.papel.eur <= 0)); }
    { const G = gruposCasi(mem.casi.map((c) => ({ k: c.k, dias: c._dias })), 0.7); for (const c of mem.casi) { c.grupo = G[c.k] || undefined; delete c._dias; } const ng = new Set(Object.values(G)).size; if (mem.casi.length) log(`🧬 ${mem.casi.length} inventos del podio = ${ng} ideas distintas (ganan y pierden los mismos días si su correlación diaria ≥ 0,7)`); }   // #597
    if (mem.casi[0]) log(`🎲 ${mem.casi.length} inventos compiten en el podio único · el mejor: ${(mem.casi[0].b.ret * 100).toFixed(1)} % en 6 meses (${mem.casi[0].origen})`); }
  // #735 · 🏟️ LIGA FICTICIA: también las familias inventadas que ganan en su primera prueba (las de la directora incluidas), y siguen aunque salgan de la lista
  try { const TL = Date.now() + 4 * 60e3, nv = [...(mem.aprobadas || []).map((x) => ({ k: x.k, n: x.titulo || (x.r ? F.describe(x.r) : x.nom), de: "podio", x: Array.isArray(x.rs) ? { rs: x.rs } : { r: x.r }, t0: x.papel && x.papel.t0 })), ...(mem.casi || []).map((x) => ({ k: x.k, n: x.titulo || x.nom, de: "invento", x: { r: x.r }, t0: x.papel && x.papel.t0 })), ...(mem.familias || []).filter((x) => x.gana).map((x) => ({ k: x.k, n: x.nom, de: "familia", x: { r: x.r }, t0: x.t })), ...((mem.directora && mem.directora.segui) || []).map((x) => ({ k: x.k, n: F.describe(x.r), de: "familia", x: { r: x.r }, t0: x.t }))];
    const G = actualizaLiga(mem.liga, nv.map((x) => ({ ...x, n: String(x.n || "").slice(0, 220) })), (x, t0) => { const rs = (Array.isArray(x.rs) ? x.rs : [x.r]).map((q) => F.valida(q)), i0 = T.findIndex((t) => t >= t0); if (!rs.length || rs.some((r) => !r) || i0 < 0 || i0 >= n - 2) return null; /* #747 · también los equipos */ const o = rs.flatMap((r) => { const V = F.calcula(r.f, ctx); return F.operaciones(r, V, F.umbralesR(V, r, I0, V0), U, I0, n - 1, ctx); }).sort((a, b) => a[0] - b[0]), z = cartera(o.map((q) => q.slice()), M, i0, n - 1, Math.max(...rs.map(F.plazasDe)), 0, 1, { detalle: true }); /* #797 · la misma cuenta que su cartera ficticia: las señales se siguen desde el principio y solo cuentan las entradas de después (empezando de cero salía +5,4 % donde la otra decía +8,9 %) */ return { ret: z.ret, n: z.n, dd: z.dd, t: z.t, gan: (z.trades || []).filter((q) => q[3] > 0).length }; }, { queda: () => TL - Date.now(), max: 160 });
    mem.liga = G.L; mem.ligaRes = G.res; log(`🏟️ Liga ficticia de inventos: ${G.res.n} carteras · ${G.res.activas} han operado · ${G.res.ganan} ganan · ${G.res.despuntan} despuntan`); } catch (e) { log("🏟️ liga: " + String(e.message).slice(0, 80)); }
  // 🧊 CUARENTENA: un invento aprobado solo puede usarse con dinero real si, 30/60 días DESPUÉS de aprobarse, también ha ganado con esos datos nuevos
  for (const a of mem.aprobadas) a.cuar = cuarentena(a, ctx);
  // 🧠 aprender: pesos de las piezas que más aparecen en fórmulas buenas + memoria de bloques subfórmula (solo ENTRENAMIENTO)
  for (const g of ["serie", "op", "vent"]) { const ks = Object.keys(cont[g]), tasa = (p) => (exito[g][p] || 0) / cont[g][p], media = ks.reduce((a, p) => a + tasa(p), 0) / Math.max(1, ks.length);
    if (media > 0) for (const p of ks) if (cont[g][p] >= 20) Pz[g][p] = +Math.max(0.3, Math.min(3, 0.7 * (Pz[g][p] || 1) + 0.3 * (tasa(p) / media))).toFixed(3); }
  { const bm = new Map((Array.isArray(mem.bloques) ? mem.bloques : []).map((b) => [JSON.stringify(b), b]));
    for (const it of [...pobl.slice(0, 15), ...[...nichos.values()].map((a) => a[0]).filter(Boolean)]) {
      for (const sb of F.subarboles(it.r.f)) { const ks = JSON.stringify(sb); if (!bm.has(ks)) bm.set(ks, sb); }
    }
    mem.bloques = [...bm.values()].slice(-40); }
  // salón de la fama: las mejores de validación (y de entrenamiento si aún no hay)
  const salon = new Map(mem.salon.map((x) => [x.k, x]));
  for (const it of [...val, ...pobl.slice(0, 10)].slice(0, 20)) salon.set(it.k, { k: it.k, r: it.r, nom: F.describe(it.r), origen: it.origen, idea: it.idea || null, tr: { ret: +(it.z.ret * 100).toFixed(1), od: +it.z.od.toFixed(2), t: +it.z.t.toFixed(2) }, va: it.va || null, t: new Date().toISOString() });
  mem.salon = [...salon.values()].sort((a, b) => ((b.va && b.va.t) || -9) - ((a.va && a.va.t) || -9) || b.tr.t - a.tr.t).slice(0, 40);
  // v2.0 · #571 · 2A · 📚 lo único que la IA ve de sus fórmulas: las mejores de ENTRENAMIENTO (elegidas y ordenadas solo por entrenamiento)
  { const ent = new Map((Array.isArray(mem.entreno) ? mem.entreno : []).map((x) => [x.k, x])); for (const it of [...pobl.slice(0, 15), ...[...nichos.values()].map((a) => a[0]).filter(Boolean)]) ent.set(it.k, { k: it.k, r: it.r, nom: F.describe(it.r), tr: { ret: +(it.z.ret * 100).toFixed(1), od: +it.z.od.toFixed(2), t: +it.z.t.toFixed(2) } });
    mem.entreno = [...ent.values()].sort((a, b) => b.tr.t - a.tr.t).slice(0, 40); }
  // resultado de cada hipótesis de la IA (solo entrenamiento y validación: el examen oculto nunca se le cuenta)
  mem.archivo = mem.archivo || [];
  for (const { s, it, dg, pu, niveles } of resIA) { const v = it && (pobl.find((x) => x.k === it.k) || apGan.find((x) => x.k === it.k)), vp = pu && (pobl.find((x) => x.k === pu.k) || apGan.find((x) => x.k === pu.k));
    const res = !it ? (niveles ? "descartada sin probar: compara NIVELES de precio (usa cambios, z, rangos o cocientes de lo mismo, p. ej. precio / su media o precio / VWAP)" : "repetida") : (!pasaNota(it.z, it.carril) ? `no gana en entrenamiento (${(it.z.ret * 100).toFixed(1)} %, ${it.z.od.toFixed(2)} op/día)` : `gana en entrenamiento (${(it.z.ret * 100).toFixed(1)} %, t ${it.z.t.toFixed(2)})` + (v && v.va ? ` · validación ${v.va.ret} %` : ""))
      + (pu ? ` · pulida: ${pasaNota(pu.z, pu.carril) ? "gana" : "no gana"} (${(pu.z.ret * 100).toFixed(1)} %, ${pu.z.od.toFixed(2)} op/día)${vp && vp.va ? ` · validación ${vp.va.ret} %` : ""}` : "");
    if (s.ap && it) { const I = apI(s.ap), mx = (a, b) => (a == null ? b : b == null ? a : Math.max(a, b)), r1 = (x) => +(x * 100).toFixed(1);
      I.t = new Date().toISOString(); I.tr = mx(I.tr, r1(it.z.ret)); if (pu) I.pu = mx(I.pu, r1(pu.z.ret)); const best = pu && pasaNota(pu.z, pu.carril) ? pu : it; if (pasaNota(best.z, best.carril)) I.od = +best.z.od.toFixed(2);
      for (const q of [v, vp]) if (q && q.va) { I.va = mx(I.va, +q.va.ret); if (+q.va.ret === I.va) I.vaN = q.va.n; } }
    mem.hipotesis.unshift({ t: new Date().toISOString(), ia: s.ia, idea: s.idea, nom: F.describe(s.r), r: s.r, res, dg: dg || [], ...(s.ap ? { ap: s.ap, gana: !!(it && (pasaNota(it.z, it.carril) || (pu && pasaNota(pu.z, pu.carril)))) } : {}) });
    mem.archivo.unshift({ t: new Date().toISOString().slice(0, 10), idea: s.idea.slice(0, 160), res: res.slice(0, 160), dg: (dg || []).map((x) => x.split(":")[0].replace(/ \(.*?\)/, "")), ok: !!(it && (pasaNota(it.z, it.carril) || (pu && pasaNota(pu.z, pu.carril)))) }); }
  // 📥 v1.0 · #521 · resultado de cada idea de tus aportes (la app lo enseña en el chat): solo entrenamiento y validación, nunca el examen oculto
  { const AR = mem.apRes && typeof mem.apRes === "object" ? mem.apRes : {}; const nuevos = new Set(); for (const h of mem.hipotesis) if (h.ap && (!AR[h.ap] || (nuevos.has(h.ap) && h.gana && !AR[h.ap].gana) || (/validación/.test(String(h.res)) && !/validación/.test(String(AR[h.ap].res))))) { if (!AR[h.ap]) nuevos.add(h.ap); AR[h.ap] = { t: AR[h.ap] ? AR[h.ap].t : h.t, res: String(h.res).slice(0, 200), gana: !!h.gana || !!(AR[h.ap] && AR[h.ap].gana) }; }
    mem.apRes = Object.fromEntries(Object.entries(AR).sort((p, q) => String(q[1].t).localeCompare(String(p[1].t))).slice(0, 400));
    mem.apInfo = Object.fromEntries(Object.entries(mem.apInfo).filter(([k]) => mem.apRes[k]).slice(0, 400)); }
  mem.hipotesis = mem.hipotesis.slice(0, 80); mem.archivo = mem.archivo.slice(0, 1500);
  if (conNiveles) log(`📏 ${conNiveles} fórmulas descartadas sin probar por comparar niveles de precio (dólares o moneda frente a Bitcoin).`);   // #619
  mem.rondas++; mem.probadas += probadas.size; mem.t = new Date().toISOString();
  const nAp = exams.filter((x) => x.ex.aprueba).length;
  const resNichos = { rapido: 0, largo: 0, trailing: 0, rotacion: 0 };
  for (const [nk, arr] of nichos.entries()) { const c0 = nk.split(":")[0]; if (c0 in resNichos) resNichos[c0] += arr.length; }
  log(`🎓 Súper-examen: ${esperan} esperan turno · examinados esta semana ${mem.cupo ? mem.cupo.ks.length : 0} (sin cupo) · listón t ${w.lis.is} antes / ${w.lis.oos} en el examen`);
  const txt = `Ronda ${mem.rondas}: inventé y probé ${probadas.size} fórmulas; ${pobl.length} ganaban en entrenamiento (${resNichos.rapido} rápidas · ${resNichos.largo} largas · ${resNichos.trailing} trailing · ${resNichos.rotacion} rotación), ${val.length} siguieron ganando en validación y ${exams.length} pasaron al examen oculto (${nAp} aprobadas). ${conDirectora ? (() => { const d = (dialogos || []).find((x) => x && x.libre), f = (d && Array.isArray(d.familias) ? d.familias : []); return d ? `La IA directora creó ${f.length} familias nuevas (${f.filter((x) => x && x.ok).length} ganaban en entrenamiento).` : "La IA directora no pudo investigar en esta ronda (sin cupo)."; })() : `La IA propuso ${semillas.length} hipótesis (${resIA.filter((x) => x.it && pasaNota(x.it.z, x.it.carril)).length} ganaban en entrenamiento).`}`;   /* #745 · antes contaba solo las del sistema viejo y siempre salía 0 */
  mem.cuaderno.unshift({ t: mem.t, txt }); mem.cuaderno = mem.cuaderno.slice(0, 60);
  mem.ultima = { t: mem.t, probadas: probadas.size, buenas: pobl.length, validas: val.length, nichos: resNichos, bloques: mem.bloques.length, examenes: exams.map((x) => ({ nom: x.it.eq ? `👥 Equipo de ${x.it.eq.length}` : F.describe(x.it.r), aprueba: x.ex.aprueba })), ia: modelos, hipotesis: semillas.length, min: +((Date.now() - t0) / 60000).toFixed(1) };
  log("📓 " + txt); for (const x of exams) log(`   ${x.ex.aprueba ? "✅" : "✖"} examen: ${x.it.eq ? "👥 equipo de " + x.it.eq.length : F.describe(x.it.r)}${!x.ex.aprueba && x.ex.fallos && x.ex.fallos.length ? " · falla: " + x.ex.fallos.join(", ") : ""}`);
  { const C = mem.motivosEx && typeof mem.motivosEx === "object" ? mem.motivosEx : {}; for (const x of exams) if (!x.ex.aprueba) for (const f of x.ex.fallos || []) C[f] = (C[f] || 0) + 1; mem.motivosEx = C;   // #610 · contador (no lo ve la IA)
    const top = Object.entries(C).sort((a, b) => b[1] - a[1]).slice(0, 5); if (top.length) log("🔎 Por qué suspenden (desde #610): " + top.map(([k, v]) => `${k} (${v})`).join(" · ")); }
  // v2.0 · #570 · 🗃️ FASE 1: registro de la ronda (entrenamiento + validación marcada como NO independiente; NADA del examen oculto)
  let registro = null; try { const z2 = (z) => z && { ret: +(+z.ret || 0).toFixed(4), t: +(+z.t || 0).toFixed(2), od: +(+z.od || 0).toFixed(3), n: +z.n || 0 };
    const piezas = pobl.slice(0, 10).map((it) => { const f = it.r.f, hijos = Array.isArray(f) && ["y", "+", "-", "*", "/", "si"].includes(f[0]) ? f.slice(1).filter(Array.isArray) : [];
      return { k: it.k, nom: F.describe(it.r).slice(0, 200), completa: z2(it.z), partes: hijos.map((h) => { const r = F.ajustaSiNo(F.valida({ ...it.r, f: h, ...(it.r.rot ? {} : { u: undefined }) })); if (!r) return { parte: JSON.stringify(h).slice(0, 120), z: null }; let z = null; try { z = z2(notaDe(r)); } catch (e) {} return { parte: F.describe(r).slice(0, 160), z }; }) }; });
    const vk = new Map(aValidar.map((x) => [x.k, x.va]));
    registro = { t: new Date().toISOString(), id: String(mem.rondas), origen: "investigador", versiones: (await import("./registro.mjs")).versiones({ procedimiento: "autonomo-v2", datos: (await import("./registro.mjs")).huellaDatos({ T, M, U }), periodos: { entrenamiento: [new Date(T[I0]).toISOString(), new Date(T[V0]).toISOString()], validacion: [new Date(T[V0]).toISOString(), new Date(T[CUT]).toISOString()] } }),
      resumen: { probadas: probadas.size, ganan_entrenamiento: pobl.length, nichos: resNichos, siguen_en_validacion: val.length, al_examen: exams.length, nota: "la validación del investigador NO es independiente: su IA ve los resultados de validación de su «salón»; el examen oculto no se registra aquí" },
      filas: pobl.map((it) => ({ k: it.k, nom: F.describe(it.r).slice(0, 200), carril: it.carril, origen: it.origen, idea: it.idea ? String(it.idea).slice(0, 160) : undefined, entrenamiento: z2(it.z), ...(vk.has(it.k) ? { validacion: vk.get(it.k), validacionNoIndependiente: true } : {}) })), piezas }; } catch (e) { log("🗃️ registro del investigador: " + String(e.message).slice(0, 80)); }
  const kAhora = new Set((mem.aprobadas || []).map((x) => x && x.k).filter(Boolean)), salenAprobadas = AP0.filter((x) => !kAhora.has(x.k));   /* #678 */
  return { mem, nuevasAprobadas: exams.filter((x) => x.ex.aprueba).map((x) => x.it), salenAprobadas, registro };
}

const sh = (c) => execSync(c, { stdio: "pipe", encoding: "utf8", maxBuffer: 1 << 28 });
async function guarda(mem) {
  if (!TOKEN) { writeFileSync(ARCH, JSON.stringify(mem)); log("Ejecución local: guardado en " + ARCH); return; }
  const pub = path.join(process.cwd(), ".pubinv"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, ARCH), JSON.stringify(await privatiza(mem, env("REAL_VIEW_PASS"), { campos: PRIV_INVESTIGADOR, listas: LISTAS_INVESTIGADOR })));   // #596 · MEDIO-01 · el texto libre, CIFRADO
  const g = (c) => sh(`git -C "${pub}" ${c}`); g(`init -q -b ${RAMA}`); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add " + ARCH); g(`commit -q -m "investigador ${mem.t}"`);
  for (let i = 0; i < 4; i++) { try { g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git ${RAMA}`); log("🧠 Memoria del investigador guardada."); return; } catch (e) { await new Promise((r) => setTimeout(r, 4000)); } }
  throw new Error("No he podido guardar la memoria del investigador");
}
// #654 · 🔔 texto de aviso por Telegram cuando un invento del investigador entra al podio (clásico o trailing)
export function textoAvisoPodioInv(nuevasAprobadas) {
  if (!Array.isArray(nuevasAprobadas) || !nuevasAprobadas.length) return null;
  const esTr = (x) => !!(x && ((x.r && +x.r.tr > 0) || (Array.isArray(x.eq) && x.eq.some((y) => y && y.r && +y.r.tr > 0))));
  const esLento = (x) => esTr(x) || !!(x && x.r && ((x.r.rot && +x.r.rot.cada >= 48) || (F.HS[x.r.h] || 0) >= 48));
  const lineas = nuevasAprobadas.map((x) => {
    const podio = esTr(x) ? "🐢 Podio trailing" : "🏆 Podio clásico";
    const nom = x.eq ? `👥 equipo de ${x.eq.length} inventos` : F.describe(x.r);
    const dmin = esLento(x) ? 60 : 30;
    return `• [${podio}] ${nom} (🧊 cuarentena: ${dmin} días)`;
  });
  return `🧠 El investigador ha metido un método NUEVO en el podio:\n${lineas.join("\n")}\nSi el laboratorio no tiene ninguno y es el n.º 1 con fiabilidad ≥ 1,5, el dinero real lo sigue ya (sin esperar a la cuarentena).`;
}
// #678 · 🔔 aviso cuando un invento SALE del podio (en cada ronda se vuelve a examinar con datos nuevos y puede dejar de aprobar)
export function textoSalidaPodioInv(salen) {
  if (!Array.isArray(salen) || !salen.length) return null;
  const esTr = (x) => !!(x && ((x.r && +x.r.tr > 0) || (Array.isArray(x.eq) && x.eq.some((y) => y && y.r && +y.r.tr > 0))));
  return `🧠 Sale del podio del investigador:\n${salen.map((x) => `• [${esTr(x) ? "🐢 Podio trailing" : "🏆 Podio clásico"}] ${x.eq ? `👥 equipo de ${x.eq.length} inventos` : x.nom || (x.r ? F.describe(x.r) : "invento")}`).join("\n")}\nYa no aprueba con los datos de hoy.`;
}
if (process.argv[1] && process.argv[1].endsWith("investigador.mjs")) investiga().then(async ({ mem, nuevasAprobadas, salenAprobadas, registro }) => { if (!mem) return;   /* #752 */ await guarda(mem); if (registro) { try { await (await import("./registro.mjs")).guardaRegistro("investigador", registro); } catch (e) { console.log("🗃️ registro: " + String(e.message).slice(0, 80)); } }
  const msg = [textoAvisoPodioInv(nuevasAprobadas), textoSalidaPodioInv(salenAprobadas)].filter(Boolean).join("\n\n"); if (msg) {   /* #678 · entradas y salidas */ try { const { tg } = await import("./avisos.mjs"); await tg(msg); } catch (e) {} } })
  .catch((e) => { console.log("Error: " + String(e.message).split("\n")[0].slice(0, 160)); process.exit(1); });
