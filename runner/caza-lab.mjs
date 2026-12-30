// v361 · 🧠 LABORATORIO DE CRIPTO DE MUCHAS OPERACIONES (Hyperliquid, solo datos). Aprende SOLO, sin ninguna IA externa:
//  · MEMORIA: guarda lo que ha probado (y cómo le fue) en caza-lab.json, en su propia rama; nunca repite una combinación ya probada.
//  · PESOS POR FAMILIA (aprendizaje por refuerzo sencillo, «bandido»): las familias de señales que más se acercan a aprobar se prueban más.
//  · MUTACIONES: cambia un poco las mejores «casi» (otro filtro, otra salida, otro stop, otra señal de confirmación).
//  · COMBINACIONES DE 2 SEÑALES: una señal decide y otra la confirma (las dos en el mismo sentido en las últimas horas).
//  · IDEAS NUEVAS: lee cada vez fuentes públicas de estudios de trading (arXiv, Alpha Architect, Quantpedia) y, por palabras clave, sube el
//    peso de las familias de las que más se publica.
// Examen (v365): ≥ 4 operaciones al día (v455: o ~2 por semana si es un método LENTO, de 2 a 7 días por operación); gana en la historia completa hasta hoy, en los últimos 6 meses y en ≥60 % de 16 tramos al azar (la mitad acaban hoy), con
// comisión + deslizamiento + financiación reales de Hyperliquid, caída < 30 % y factor de beneficio ≥ 1,15 / 1,10. v458: y al menos una de 2 variantes vecinas también gana.
import { azarJusto } from "./azar-justo.mjs";   /* #749 */ import { faltanCriptos, averiado, recuperaLab, otraOportunidad } from "./sano.mjs";   /* #752 */
import { datos, cartera, caidaHoraria, tDias, CACHE_RAMA, CACHE_ARCH } from "./caza-hl.mjs";
import { senales, FILTROS, salidaTr, salidaReal, corteProhibido, cara, PARIDAD, pesoVol, retrasa, rehace, OBJ_VOL, atrDiario, TRS, contextoFiltros } from "./caza-hl2.mjs";
import { execSync } from "node:child_process";
import { writeFileSync, rmSync, mkdirSync } from "node:fs";
import path from "node:path";
import { leeFuentes, LEE_INTERNET } from "./fuentes-ideas.mjs";
import * as QN from "./investigacion.mjs";
import { versiones, huellaDatos } from "./registro.mjs";
import * as EXS from "./examen.mjs";
import { leeMuertas, montaMuertas, examenMuertas } from "./muertas.mjs";   /* #769 · 💀 */
import { duro, separa, secreta, secretasOk, vecinosDuro, liston, cupo, eligeExamen, EX_RONDA, cuarDe, calmar, motivosDuro, LISTON_MARGEN_IS, LISTON_MARGEN_OOS, SIN_FIABILIDAD, OOS_FIJO, reloj0, diasT0, podaT0, soloTrailing, esTodoTr } from "./examen-duro.mjs";   /* #643/#653 · 🎓 súper-examen */
import { mira, autopsiaLiga, ponMapa, mapa, mercadoEn, encargo } from "./autopsia.mjs"; import { actualizaLiga, liston as listonLiga } from "./liga.mjs"; import * as ESC from "./escuela.mjs"; import * as EF from "./escuela-fuentes.mjs"; import * as TRIO from "./trio.mjs";   /* #735 · 🏟️ */
import * as HIP from "./hipotesis.mjs";   /* #576 · hipótesis formales preregistradas */   /* #571 · 2A: solo para la huella de las estrategias que se congelan */
const env = (k) => (process.env[k] || "").trim(), REPO = env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading", TOKEN = env("GITHUB_TOKEN");
const RAMA = "caza-lab", ARCH = "caza-lab.json", PRUEBAS = +env("CAZA_N") || 1500;
const CLAVES = { "RSI rebote": /mean.?revers|reversal|oversold|overbought|\bRSI\b/i, "Bollinger rebote": /mean.?revers|bollinger|reversal/i, "Bollinger ruptura": /breakout|bollinger|squeeze/i, "Donchian ruptura": /breakout|trend.?follow|donchian|turtle/i, "Cruce de medias": /moving.?average|trend.?follow|crossover/i, MACD: /\bMACD\b|trend.?follow|momentum/i, "VWAP rebote": /\bVWAP\b|intraday|execution/i, "Ruptura de volatilidad": /volatility|breakout|range/i, "Volatilidad, contra": /volatility|reversal/i, "Pico de volumen": /volume|order.?flow|liquidity/i, "Pico de volumen, contra": /volume|liquidity|reversal/i, "Sesión (hora UTC), a favor": /intraday|time.?of.?day|seasonal|overnight|session/i, "Sesión (hora UTC), contra": /intraday|time.?of.?day|seasonal|overnight|reversal/i, Supertrend: /trend.?follow|momentum|ATR/i, "Arbitraje contra BTC": /pairs|stat.*arb|cointegrat|relative.?value|cross.?section/i, "Financiación extrema, contra": /funding|carry|basis|perpetual|futures/i, "TSMOM multi-plazo + Donchian (diario)": /tsmom|time.?series.?momentum|trend.?follow|donchian/i, "Short Carry Hyperliquid (asimétrico)": /funding|carry|perpetual|short/i, "Funding negativo en caída (flujo HL)": /funding|hyperliquid|carry|short/i, "AdaptiveTrend H6 (MOM normalizado)": /adaptivetrend|trend.?follow|trailing|ATR|momentum/i, "Agotamiento de short-squeeze (corto bajista)": /squeeze|liquidation|capitulation|bear/i };
const sh = (c) => execSync(c, { stdio: "pipe", encoding: "utf8", maxBuffer: 1 << 28 });
const hs = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
// v465 · 🧠 MEMORIA PERMANENTE de lo ya probado: un mapa de bits de 2^24 posiciones (2 MB) en su propio archivo; nunca se olvida nada.
//   (Con muchísimas combinaciones, alguna nueva puede darse por vista sin serlo, pero NUNCA se repite una ya probada.)
const BITS = 1 << 24, VIS_ARCH = "caza-vistas.bin", bitDe = (k) => (parseInt(k, 36) >>> 0) & (BITS - 1);
// v466 · 🧠 la memoria tiene tres estados: leída bien · no existe todavía (solo la primera vez) · no se puede leer o está dañada → el laboratorio se PARA
//   (nunca sigue con una memoria vacía ni la sobrescribe con ella)
export const deps = { fetch: (...a) => globalThis.fetch(...a), espera: (ms) => new Promise((r) => setTimeout(r, ms)) };
export async function memoriaVistas(primeraVez) { const B = Buffer.alloc(BITS / 8); let err = "";
  for (let i = 0; i < 3; i++) { try { const r = await deps.fetch(`https://raw.githubusercontent.com/${REPO}/${RAMA}/${VIS_ARCH}?t=${Date.now()}`, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) { if (primeraVez) return B; throw new Error("la memoria de combinaciones probadas ha desaparecido (404)"); }
      if (!r.ok) throw new Error("HTTP " + r.status); const a = Buffer.from(await r.arrayBuffer()); if (a.length !== B.length) throw new Error(`memoria dañada (${a.length} bytes)`); a.copy(B); return B; }
    catch (e) { err = String(e.message).slice(0, 80); if (/desaparecido|dañada/.test(err)) break; await deps.espera(3000 * (i + 1)); } }
  throw new Error("No puedo leer la memoria de combinaciones probadas: " + err + ". Paro el laboratorio sin tocar nada."); }
const vista = (B, k) => (B[bitDe(k) >> 3] >> (bitDe(k) & 7)) & 1, marca = (B, k) => { B[bitDe(k) >> 3] |= 1 << (bitDe(k) & 7); };
// v466 · igual con la memoria principal (podio, aprobadas…): si no se puede leer, NO se empieza de cero (se perdería el podio que usa el bot real)
export async function memoria() { let err = ""; for (let i = 0; i < 3; i++) { try { const r = await deps.fetch(`https://raw.githubusercontent.com/${REPO}/${RAMA}/${ARCH}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
      if (r.status === 404) { if (process.env.LAB_INICIAR === "1") return null; throw new Error("la memoria del laboratorio ha desaparecido (404); para empezar de cero a propósito, lánzalo con LAB_INICIAR=1"); }   // v467 · un 404 inesperado PARA el laboratorio
      if (!r.ok) throw new Error("HTTP " + r.status); const j = await r.json(); if (!j || typeof j !== "object" || !Array.isArray(j.aprobadas)) throw new Error("memoria dañada"); return j; }
    catch (e) { err = String(e.message).slice(0, 120); if (/desaparecido/.test(err)) break; await deps.espera(3000 * (i + 1)); } }
  throw new Error("No puedo leer la memoria del laboratorio: " + err + ". Paro sin tocar nada."); }
async function ideas(prev) {
  const vistas = new Set((prev || []).map((x) => x.link)), out = (prev || []).slice();
  // v1.0 · fuentes, filtro de ruido y mezcla compartidos (fuentes-ideas.mjs); las familias se deducen del título Y el resumen
  if (!LEE_INTERNET) return [];   // #591 · solo Hyperliquid (y el chat): ni se leen ni se usan las lecturas de internet de antes
  let L = { items: [] }; try { L = await leeFuentes(); globalThis.__CAZA_FUENTES = L.porFuente; } catch (e) {}
  for (const it of L.items) { if (!it.link || vistas.has(it.link)) continue; vistas.add(it.link); const txt = it.titulo + " " + it.resumen;
    const fams = Object.entries(CLAVES).filter(([, re]) => re.test(txt)).map(([f]) => f); out.unshift({ fuente: it.fuente, tit: it.titulo.slice(0, 200), link: it.link, fecha: it.fecha || new Date().toISOString(), fams, visto: new Date().toISOString() }); }
  return out.slice(0, 200);
}
// v466 · 16 tramos al azar de 30 a 180 días entre la hora 260 y el corte (la mitad acaban justo en el corte); NUNCA entran en los 90 días ocultos
// v1.0 · 🧬 PODIO DE IDEAS DISTINTAS: en el escaparate, la mejor versión de cada idea de fondo; las variantes siguen en «aprobadas» (segundo plano).
//   Una segunda variante de la misma idea solo entra si es MUY superior a la mejor idea distinta (nota ≥ esa + max(0,05; 50 %)), y nunca más de 2 iguales.
//   El n.º 1 es siempre el mejor de todos (no cambia). El bot real sigue leyendo «aprobadas» como siempre: esto no le afecta.
// #613 · 🌈 «CASI» VARIADAS: antes 47 de las 60 eran la misma idea (misma señal de confirmación y mismo filtro → abren las mismas operaciones)
//   y la app solo podía enseñar una. Ahora, como mucho CASI_POR_FAMILIA de cada familia (señal que confirma —o la principal si no hay— + filtro).
//   Es solo la forma de la fórmula: no mira ningún resultado (ni de antes ni del examen); el orden sigue siendo la nota de antes del examen.
export const CASI_POR_FAMILIA = 3;
// #646 · 🐢 la lista de candidatos («casi») tiene 30 puestos para los que cierran por reloj y 30 para los de trailing (pedido del usuario, 17/12/2026).
//   Para ORDENAR la lista, un método lento ya no lleva la media nota por operar poco (solo cambia el orden de la lista; el examen es el mismo).
export const CASI_CLASICO = 30, CASI_TR = 30, AZAR_MIN = 0.95;   /* #714 */
// #648 · ⏳ OPERACIONES LARGAS (pedido del usuario, 18/12/2026: «ya no busco movimientos rápidos… como mucho que duren 1 mes»): los métodos nuevos
//   duran de 1 día a 30 días (2 semanas = 336 h, 1 mes = 720 h); los de trailing, como mucho 30 días. Los de antes (de 1 a 16 h) se siguen
//   examinando igual, pero ya no se inventan nuevos así.
export const SAL_LAB = [24, 48, 72, 120, 168, 336, 720], MAX_DUR = 720;
export const SALIDAS_POR_SENAL = 35;   /* #647 · #648 · 7 duraciones × 5 stops por cada señal de entrada (ver SAL y STP) */
export const notaCasi = (x) => { const g = (x && x.g) || {}, lentoG = (y) => y && (+y.h >= 48 || +y.tr > 0), len = Array.isArray(g.eq) ? g.eq.every(lentoG) : lentoG(g), od = +(x && x.is && x.is.opsDia) || 0; return (+(x && x.nota) || 0) * (len && od < 0.25 ? 2 : 1); };
export const familiaCasi = (x) => { const g = (x && x.g) || {}; return Array.isArray(g.eq) ? "eq:" + g.eq.map((y) => (y && (y.b ?? y.a)) + "|" + (y && y.f || "")).sort().join("+") : (g.b != null ? "b" + g.b : "a" + g.a) + "|" + (g.f || ""); };
export function variadas(L, max = 60, porFam = CASI_POR_FAMILIA) { const c = {}, out = []; for (const x of L) { if (out.length >= max) break; const f = familiaCasi(x); if ((c[f] = (c[f] || 0) + 1) > porFam) continue; out.push(x); } return out; }
// #613 · 🔎 por qué no aprueba una «casi» (solo para el registro y la app; ninguna decisión lo usa)
// #782 · 🎓 el motivo que se enseña: el de hoy; si hoy no se sabe, el último que se supo mientras siga pasando lo de antes del examen. No decide nada
export const ESPERA_TXT = `espera su turno: cada ronda se examinan los ${EX_RONDA} más fiables`;   /* #793 */
export const motivoExamen = (x, hoy) => hoy || (x && x.antes && x.antes.listo && x.examen) || null;
export const soloParecido = (x) => /^aprueba, pero/.test(String((x && x.examen) || ""));   /* #784 · aprobó y solo se quedó fuera por parecerse a otro: no ha gastado su examen, se vuelve a mirar */
export const motivosNoAprueba = (r, vecOk = true) => [[!r.okA, "no gana con fuerza en toda la historia"], [!r.okB, "inestable o floja en los últimos 6 meses"], [!(r.o && r.o.ret > 0), "pierde en el examen oculto"],
  [!(r.c2 && r.c2.ret > 0), "no aguanta el doble de coste"], [r.okS === false, "podría ser suerte"], [r.o && r.o.retTarde != null && !(r.o.retTarde > 0), "no aguanta entrar una hora tarde"], [!vecOk, "frágil: sus vecinos no ganan"], [!!r.sec && !secretasOk(r.sec), "pierde en las criptos secretas"], [!!r.mu && !r.mu.ok, "no aguanta al incluir las criptos retiradas"]].filter((x) => x[0]).map((x) => x[1]).concat(motivosDuro(r.duro));   /* #643 */
// #745 · 👯 dos métodos son «el mismo» si dan casi las mismas ENTRADAS (misma moneda, mismo lado, mismo día). Solo mira entradas, nunca resultados
export const PARECIDO_MAX = 0.6;
// #769 · 💀 lo que se guarda y enseña del examen con las criptos retiradas
export const muDe = (r) => (r && r.mu ? { n: r.mu.n, ok: r.mu.ok, calmar: r.mu.calmar, vivas: r.duro && r.duro.vivas, ret: r.mu.ret, dd: r.mu.dd } : undefined);
// #784 · 👯 parecido, pero mejor (pedido del usuario, 28/12: «aunque se parezcan, si saca buen porcentaje extra tiene que entrar»): solo cierra el paso uno que esté DE VERDAD en el podio
//   (no uno que espera nota) y al que el nuevo no le saque un 20 % de Calmar. Quien pasa se enfrenta igual a la prueba del azar y a la nota contra la suerte; luego se queda el mejor de los dos.
export const EXTRA_PARECIDO = 1.2;
export const calmarNuevo = (r) => { const a = +((r && r.duro && r.duro.calmar) || 0), b = r && r.mu && Number.isFinite(+r.mu.calmar) ? +r.mu.calmar : a; return Math.min(a, b); };
export const cierraPaso = (y, enPodio, cal) => !!(y && enPodio.has(y.k) && !(cal > EXTRA_PARECIDO * Math.max(+y.calmar || 0, 1e-9)));
export const huellaOps = (ops) => new Set((ops || []).map((o) => Math.floor(o[0] / 24) + "|" + o[1] + "|" + o[2]));
export function solape(a, b) { if (!a || !b || a.size < 20 || b.size < 20) return 0; const [p, q] = a.size < b.size ? [a, b] : [b, a]; let s = 0; for (const x of p) if (q.has(x)) s++; return s / p.size; }
// se queda el mejor colocado de cada grupo; «fijos» (el que sigue el dinero) nunca sale
export function sinRepetidos(L, huella, fijos = [], max = PARECIDO_MAX) { const F = new Set(fijos.filter(Boolean)), ok = L.filter((x) => F.has(x.k)), fuera = []; for (const x of L) { if (F.has(x.k)) continue; const y = ok.find((z) => !(F.has(z.k) && L.indexOf(x) < L.indexOf(z)) /* #784 · si va por delante del que sigue el dinero, no sale por parecérsele */ && solape(huella(x), huella(z)) >= max); if (y) fuera.push({ x, y, s: solape(huella(x), huella(y)) }); else ok.push(x); } const S = new Set(ok); return { L: L.filter((x) => S.has(x)), fuera }; }
export const ideaDe = (x) => String((x && x.n) || "").split(" · ")[0].replace(/\s*\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
export function podioDiverso(L, k = 3, maxIgual = 2) {
  const out = [], cuenta = {}, resto = (L || []).slice(), nota = (x) => (Number.isFinite(+x.nota) ? +x.nota : -9);
  while (out.length < k && resto.length) {
    const iN = resto.findIndex((x) => !cuenta[ideaDe(x)]), iR = resto.findIndex((x) => cuenta[ideaDe(x)] && cuenta[ideaDe(x)] < maxIgual);
    let i = iN; if (iR >= 0 && (iN < 0 ? false : iR < iN && nota(resto[iR]) >= nota(resto[iN]) + Math.max(0.05, 0.5 * Math.abs(nota(resto[iN]))))) i = iR;
    if (i < 0) break; const x = resto.splice(i, 1)[0], id = ideaDe(x); cuenta[id] = (cuenta[id] || 0) + 1; out.push({ ...x, idea: id, ...(cuenta[id] > 1 ? { variante: 1 } : {}) });
  }
  return out;
}
export const resumenIdeas = (L) => { const c = {}; for (const x of L || []) c[ideaDe(x)] = (c[ideaDe(x)] || 0) + 1; return { distintas: Object.keys(c).length, total: (L || []).length, porIdea: c }; };
// v1.0 · R7 · PROVISIONAL (decisión del usuario): mientras NINGÚN método haya pasado la cuarentena, el dinero real sigue al n.º 1 del podio.
//   · se mantiene el provisional anterior mientras siga aprobado; si deja de aprobar, pasa a serlo el n.º 1 actual
//   · en cuanto uno pase de verdad la cuarentena, no hay provisional (hl-real.mjs → listaReal sigue a ese)
//   · sin aprobados, no hay provisional (no se opera)
//   Marca en cada aprobado cuar.provisional/cuar.exento y devuelve la clave elegida (o null).
// v2.0 · #562 · 🧊 CADUCIDAD DEL PROVISIONAL (auditoría externa, punto 3): antes un provisional seguía llevando dinero mientras siguiera aprobado,
//   aunque suspendiera su propia cuarentena. Ahora PIERDE el permiso (y no lo recupera) si, con 21 días cumplidos y las operaciones mínimas,
//   no pasa la cuarentena, o si llega a 42 días sin pasarla. Entonces se elige otro aprobado (o ninguno).
export const provFalla = (x) => { const c = x && x.cuar; if (!c || c.ok === true) return false; const d = +c.dias || 0, D = +c.dmin || CUAR_DIAS; return d >= 2 * D || (d >= D && (+c.n || 0) >= (+c.min || Infinity)); };
// v2.0 · #568 · 🪜 PROVISIONAL ESTABLE (3.ª auditoría, punto 11; decisión del usuario «haz todo»): un n.º 1 nuevo tiene que AGUANTAR ARRIBA 2 rondas seguidas
//   antes de llevar el dinero; mientras, se sigue con el provisional anterior si sigue valiendo (o con ninguno). Así un adelantamiento de una sola ronda
//   no mezcla métodos en la cartera. primeroAnt = el n.º 1 de la ronda anterior (undefined = sin esta regla); info.top = el n.º 1 de esta ronda.
export function eligeProvisional(aprobadas, anterior, exentos = [], fallidos = [], primeroAnt, info = {}) {
  const A = Array.isArray(aprobadas) ? aprobadas : [], hayReal = A.some((x) => x && x.cuar && x.cuar.ok === true), F = new Set(fallidos);
  for (const x of A) if (x && x.k && !F.has(x.k) && provFalla(x)) F.add(x.k);
  const P = A.filter((x) => x && !F.has(x.k));
  let k = null; const top = P.length ? (podioDiverso(P, 3)[0] || P[0]).k : null; info.top = top;
  if (!hayReal && top) { if (primeroAnt === undefined || top === anterior || top === primeroAnt) k = top; else if (anterior && P.some((x) => x.k === anterior)) k = anterior; }   /* v2.0 · #565 · decisión del usuario: el MEJOR DEL MOMENTO (el n.º 1 del podio de cada ronda), ya no se queda con el anterior */
  if (Array.isArray(fallidos)) for (const kk of F) if (!fallidos.includes(kk)) fallidos.push(kk);
  for (const x of A) { if (!x || !x.cuar) continue; delete x.cuar.provisional; if (!exentos.includes(x.k)) delete x.cuar.exento; if (x.k === k) { x.cuar.provisional = true; x.cuar.exento = true; } }
  return k;
}
export function calidadIS(x, corte) { const z = x && x.is; if (!z || !Number.isFinite(+z.ret)) return -9; const an = Math.pow(Math.max(0.0001, 1 + z.ret), 365 / Math.max(30, (corte - 260) / 24)) - 1; return an - 0.8 * Math.abs(z.dd || 0); }
// v477 · 🧊 CUARENTENA CON EXIGENCIA PROPIA (no solo un reloj de 21 días): además de ganar, tiene que
//   · operar a un ritmo parecido al suyo: al menos el 40 % de las operaciones que haría a su ritmo histórico (mínimo 8, o 4 si es de los lentos)
//   · ganar más de lo que pierde: factor de beneficio ≥ 1,1
//   · no caer más que en su peor caída histórica (con un suelo del 10 %)
export const CUAR_DIAS = 30   /* #632 · 30 días (antes 21), lo pidió el usuario: más estricto */, CUAR_RITMO = 0.4, CUAR_PF = 1.1;
// v1.0 · R6-5 · umbrales contra el azar (comprobados con datos de puro azar: no aprueba nada)
// v1.0 · #496 · 👥 equipos a probar (sin mirar el examen oculto): los mejores 2, 3… 6 seguidos y combinaciones fijas de la lista (sin azar: misma lista → mismos equipos)
export const EQ_N = 40;
export function equiposDe(pool, max = EQ_N) { const P = (pool || []).filter(Boolean), out = [], vis = new Set(), mete = (ix) => { const s = [...new Set(ix)].filter((i) => i < P.length).sort((a, b) => a - b); if (s.length < 2) return; const k = s.join(","); if (vis.has(k) || out.length >= max) return; vis.add(k); out.push(s.map((i) => P[i])); };
  for (let m = 2; m <= Math.min(6, P.length); m++) mete([...Array(m).keys()]);
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) mete([i, j]);
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (let l = j + 1; l < P.length; l++) mete([i, j, l]);
  return out; }
// #794 · 👥 PAREJAS QUE SE COMPLEMENTAN (permiso del usuario, 29/12): uno que casi solo abre largos con otro que casi solo abre cortos. El lado de cada uno se mide SOLO con sus
//   operaciones de antes del examen (y sin las criptos secretas). Antes se probaban siempre las mismas 40 combinaciones: casi todas estaban ya vistas y quedaban de 0 a 17 nuevas.
export const LADO_MIN = 0.7, LADO_OPS = 20, EQ_LADO = 12, EQ_LISTA = 400;
export function ladoDe(ops, corte) { let l = 0, n = 0; for (const o of separa(ops || []).vis) if (o[0] < corte) { n++; if (o[2] > 0) l++; } return n < LADO_OPS ? 0 : l / n >= LADO_MIN ? 1 : 1 - l / n >= LADO_MIN ? -1 : 0; }
export function parejasOpuestas(pool, lados, max = EQ_LADO) { const L = [], C = []; (pool || []).forEach((g, i) => { if (lados[i] > 0 && L.length < max) L.push(g); else if (lados[i] < 0 && C.length < max) C.push(g); }); const out = []; for (let s = 0; s < L.length + C.length - 1; s++) for (let i = 0; i <= s; i++) if (i < L.length && s - i < C.length) out.push([L[i], C[s - i]]); return out; }
// #795 · 🗄️ RESERVA: los mejores métodos de cada lado (subir / bajar), aunque las «casi» se llenen del otro. Se eligen con datos de ANTES del examen; uno por idea
export function reservaLados(previa, nuevos, max = EQ_LADO) { const m = new Map(); for (const x of [...(previa || []), ...(nuevos || [])]) { if (!x || !x.g || !(x.l === 1 || x.l === -1)) continue; const id = x.l + "|" + ideaDe(x), y = m.get(id); if (!y || (+x.q || 0) > (+y.q || 0)) m.set(id, x); } const S = [...m.values()].sort((a, b) => (+b.q || 0) - (+a.q || 0) || (ideaDe(a) < ideaDe(b) ? -1 : 1)); return [1, -1].flatMap((l) => S.filter((x) => x.l === l).slice(0, max)); }
// (histórico) v2.0 · #574 · 2C · 🎯 CALIBRADO CON MERCADOS DE CONTROL (230 simulaciones independientes, referencias/571/controles-2C-calibracion.txt):
//   con t ≥ 2 en el examen y t ≥ 3 antes, en mercados SIN ventaja aprobaba algo el 5,6 % de las veces (cota 9,6 %); con t ≥ 3 y t ≥ 4, 0 de 160
//   (cota 1,9 %), perdiendo solo 2 de 39 detecciones de ventajas reales. Solo se endurece: nunca se relaja.
//   #653: con el súper-examen completo (tortura + secretas + vecinos + 1 h tarde + azar 95 %) esos 3 / 4 resultaron inalcanzables (0 aprobados en 3 años
//   reales) y 2,5 / 1,5 ya dan 0 % de falsos positivos en 40 mercados de puro azar; por eso se recalibra aquí, con prueba de regresión en calibracion-653.
// #653 · 🎯 CALIBRADO con el súper-examen completo (40 mercados de puro azar = 0 % falsos positivos con 2,5 / 1,5 + tortura + secretas + vecinos + 1 h tarde)
export const OOS_N = 30, OOS_T = 1.5, IS_T = 2.5;
// v2.0 · #573 · 2D · cada operación, una hora más tarde (misma duración; la que ya no cabe en los datos se descarta)
// #732 · 🎲 ver ganaAlAzar. Devuelve { gana: parte de las veces que el método supera al azar, real, azar, n, grupos } o null si hay muy pocas operaciones
// #789 · la primera ronda con el filtro del bot (volumen y financiación) y el azar justo, los del podio repiten el examen entero, sin margen ni permanencia. Una sola vez
export const repiteExamen = (M0) => !!(PARIDAD.caras && M0 && !M0.filtro789);
export { azarJusto };   /* #749 · en azar-justo.mjs: la misma prueba para el laboratorio y para el investigador */
// #747 · 🔒 del investigador solo entran inventos elegidos con ENTRENAMIENTO y VALIDACIÓN (las familias que ganan en las dos y su salón). «aprobadas» y «casi» se eligen
//   mirando meses que incluyen el examen oculto: si se usaran como piezas, el examen ya no sería una prueba a ciegas. (Lo bueno de «casi» también está en el salón.)
/* #773 · 🐛 los que YA aprobó el investigador van los primeros: antes no llegaban aquí (solo sus familias y su salón), así que nunca se examinaban con las criptos retiradas ni tenían nota contra la suerte, y sin ella no pueden llevar dinero */
export const inventosLimpios = (j) => [...(Array.isArray(j && j.aprobadas) ? j.aprobadas.flatMap((z) => (z && Array.isArray(z.rs) ? z.rs.map((r) => ({ r })) : z && z.r ? [{ r: z.r }] : [])) : []), ...(Array.isArray(j && j.familias) ? j.familias.filter((z) => z && z.gana && z.vale) : []), ...(Array.isArray(j && j.salon) ? j.salon : [])].filter((z) => z && z.r && !/"(fng|oi)"/.test(JSON.stringify(z.r.f || 0)));   /* #749 · miedo/codicia e interés abierto: ni el laboratorio ni el bot los tienen en vivo para una familia */
export { retrasa };   /* #747 · la de caza-hl2.mjs, la misma en los tres sitios */
// #685/#686 · orden estable: se parte del orden anterior (los nuevos detrás) y uno solo adelanta al de delante si su valor es ≥ «adelanta» veces el suyo.
//   #686 · «probados en vivo» primero (tier 0): los que llevan su cuarentena GANANDO con su cartera de 1.000 € suben por delante del resto.
export function ordenEstable(L, prevIdx, adelanta = 1.2, val = (x) => +x.calmar || 0, tier = () => 1) { const pos = (x) => (prevIdx && prevIdx.has(claveOE(x)) ? prevIdx.get(claveOE(x)) : 1e6);
  const B = L.slice().sort((a, b) => tier(a) - tier(b) || pos(a) - pos(b) || val(b) - val(a));
  for (let i = 1; i < B.length; i++) for (let j = i; j > 0 && tier(B[j]) === tier(B[j - 1]) && val(B[j]) > adelanta * Math.max(val(B[j - 1]), 1e-9); j--) [B[j - 1], B[j]] = [B[j], B[j - 1]];
  return B; }
const claveOE = (x) => String((x && (x.k || x.n)) || "");
// #686 · probado en vivo: cuarentena superada (laboratorio: 30 días rápidos / 60 lentos ganando) o, en candidatos, 30 días de cartera ficticia ganando con ≥ 3 operaciones
export const probadoVivo = (x) => !!(x && ((x.cuar && x.cuar.ok === true) || (x.papel && +x.papel.dias >= 30 && +x.papel.n >= 3 && +x.papel.eur > 1000)));
export const SIN_LISTON_IS = true;   /* #669 · fuera el listón de fiabilidad antes del examen; siguen el súper-examen, el examen oculto (t ≥ listón OOS), las secretas y la cuarentena */
export const significativo = (is, oos, L = { is: IS_T, oos: OOS_T }) => !!(is && oos && +oos.n >= OOS_N && +oos.t >= L.oos && +is.t >= L.is);   /* #643 · L: el listón que sube con los intentos (examen-duro.mjs · liston) */
export function minCuar(g, is, dias) { const base = g && (g.h >= 48 || g.tr > 0) ? 15 : 20,   /* v1.0 · R6-5 · antes 4 y 8: con tan pocas, 21 días de suerte bastaban */ od = is && Number.isFinite(+is.opsDia) ? +is.opsDia : 0; return Math.max(base, Math.round(CUAR_RITMO * od * Math.max(CUAR_DIAS, dias || 0))); }
export function ddMaxCuar(is) { return +Math.max(0.1, Math.abs(+(is && is.dd) || 0)).toFixed(4); }
// #633 · un «casi» que en su cartera ficticia ya lleva ≥ 10 operaciones y pierde, va al final de la lista (orden estable para el resto)
// #636 · ¿sale por trailing? (un equipo, si alguno de sus miembros lo hace)
export const esTr = (g) => !!g && (+g.tr > 0 || (Array.isArray(g.eq) && g.eq.some((y) => y && +y.tr > 0)));
// #750 · 🎲 criba por la nota contra la suerte. Vale la de esta ronda; si no se ha podido calcular, la última que tuvo; sin ninguna, espera (nunca entra sin nota)
export const NOTA_MIN = 0.10;
// #750 · la exigencia sale de lo distintos que son los resultados probados. Si muchos métodos ganan DE VERDAD esa diferencia se dispara y suspendería a todos (también a los buenos):
//   como mucho, el doble de la que daría el puro azar (1 / días). En el mercado real del 24/12 era 1,1 veces, así que ahí el tope no cambia nada.
// #783 · 🎲 NOTA ESTABLE (permiso del usuario, 28/12): la exigencia contra la suerte se calcula con lo probado en MUCHAS rondas, pesando cada una por sus pruebas. Antes salía solo
//   de la ronda en curso: la nota del n.º 1 bailaba en un mismo día y una ronda cortada (pocas pruebas, muy parecidas) la inflaba y podía colar métodos en el podio que sigue el
//   dinero real. Sin pruebas suficientes no se calcula nada nuevo: valen las notas de antes, y quien no tenga nota espera.
export const VAR_RONDAS = 60, VAR_MIN = 3000;
export function apuntaVar(H, x) { const L = (Array.isArray(H) ? H : []).filter((y) => y && +y.n > 0 && +y.v > 0 && +y.r > 0); if (x && +x.n > 0 && +x.v > 0 && +x.r > 0) L.push({ t: x.t, n: Math.round(+x.n), v: +(+x.v).toExponential(4), r: +(+x.r).toFixed(5) }); return L.slice(-VAR_RONDAS); }
export function varEstable(H, nIdeas) { const L = apuntaVar(H), n = L.reduce((a, y) => a + y.n, 0); if (!(n >= VAR_MIN) || !(nIdeas >= 1)) return null; const m = (k) => L.reduce((a, y) => a + y.n * y[k], 0) / n; return { varSR: m("v"), nP: Math.max(1, Math.round(nIdeas * Math.min(1, m("r")))), rondas: L.length, pruebas: n }; }
export const topeVar = (v, dias) => Math.min(v, 2 / Math.max(30, dias));
export function porNota(L, ahora, antes, min = NOTA_MIN) { const dentro = [], espera = []; for (const x of L || []) { if (!x) continue; const s = (ahora && ahora[x.k]) || (antes && antes[x.k]) || null, d = s && s.dsr != null ? +s.dsr : NaN; if (s) x.notaS = s; (d >= min ? dentro : espera).push(x); } return { dentro, espera }; }
// #654/#678 · 🔔 texto de aviso por Telegram cuando un método ENTRA o SALE del podio clásico o del podio de trailing
export function avisoEntradaPodio(M0, out) {
  const num = (v, d = 1) => (Number.isFinite(+v) ? (+v).toFixed(d).replace(".", ",") : "?");
  const bloques = [];
  for (const [campo, tit] of [["podio", "🏆 Podio clásico (laboratorio)"], ["podioTr", "🐢 Podio trailing (laboratorio)"]]) {
    const ant = new Set(((M0 && M0[campo]) || []).map((x) => x && x.k).filter(Boolean));
    const nuevos = ((out && out[campo]) || []).map((x, i) => ({ x, i })).filter(({ x }) => x && x.k && !ant.has(x.k));
    const ahora = new Set(((out && out[campo]) || []).map((x) => x && x.k).filter(Boolean)), salen = ((M0 && M0[campo]) || []).filter((x) => x && x.k && !ahora.has(x.k));   /* #678 · también las SALIDAS */
    for (const x of salen) bloques.push(`${tit}: ❌ sale del podio\n${x.n || "método"}\n${Array.isArray(out.repetidos) && out.repetidos.includes(x.k) ? "Seguía aprobando, pero daba casi las mismas señales que otro mejor colocado." : (out.esperaNota || []).some((y) => y && y.k === x.k) ? "Sigue aprobando el examen, pero su nota contra la suerte no llega al 10 %. Queda en espera y vuelve si llega." : (out.aprobadas || []).some((y) => y && y.k === x.k) ? "Sigue aprobado, pero ahora otros van por delante." : "Ya no aprueba con los datos de hoy."}`);
    for (const { x, i } of nuevos) {
      const b = x.b || {}, dmin = (x.cuar && +x.cuar.dmin) || (esTr(x.g) ? 60 : 30), dias = x.cuar && Number.isFinite(+x.cuar.dias) ? Math.floor(+x.cuar.dias) : 0;
      const cuarTxt = x.cuar && x.cuar.ok ? "✅ Cuarentena superada" : `🧊 Cuarentena: día ${dias} de ${dmin}`;
      bloques.push(`${tit}: nuevo método en el puesto ${i + 1}.º\n${x.n}\nÚltimos 6 meses: ${num(b.ret * 100)} % · ${num(b.opsDia)} op/día · caída máx. ${num(Math.abs(+b.dd || 0) * 100)} % · ${cuarTxt}`);
    }
  }
  if (!bloques.length) return null;
  if (!bloques.some((b) => b.includes("nuevo método"))) return bloques.join("\n\n");
  return bloques.join("\n\n") + "\n\nSi es el n.º 1 de su podio y su fiabilidad en el examen es ≥ 1,5, el dinero real lo sigue ya (sin esperar a la cuarentena; decisión del usuario). Mientras, su cuarentena con dinero ficticio sigue contando.";
}
export const malP = (x) => (x && x.papel && x.papel.n >= 10 && x.papel.ret < 0 ? 1 : 0);
export function cuarPasa(dias, z, min, ddMax, dMin = CUAR_DIAS) { return !!(z && dias >= dMin && z.n >= min && z.ret > 0 && +z.pf >= CUAR_PF && Math.abs(+z.dd || 0) <= ddMax); }
// v478 · la caída de la cuarentena se mide también HORA A HORA (con lo abierto valorado a precio de cada hora), igual que en los exámenes:
//   una operación que cae un 40 % y luego acaba ganando cuenta como caída del 40 %.
export function cuarZ(ops, M, i0, n, sl, f = { cartera, caidaHoraria }, esc = 1) { if (!(i0 >= 0 && i0 < n - 1)) return { n: 0, ret: 0, pf: 0, dd: 0 }; const z = f.cartera(ops, M, i0, n - 1, 5, sl, 1, { esc }); let dh = 0; try { dh = f.caidaHoraria(ops, M, i0, n - 1, 5, sl, 1, esc) || 0; } catch (e) { dh = 1; } return { ...z, dd: Math.max(Math.abs(+z.dd || 0), Math.abs(+dh || 0)) }; }
// v1.0 · G5-1.4 · los tramos se sortean UNA VEZ POR SEMANA (semilla de la semana), no en cada ronda: antes, cada 3 h un sorteo nuevo podía echar
//   por pura mala suerte a un método bueno en plena cuarentena de 21 días (168 sorteos). Así, como mucho 3 sorteos en la cuarentena.
export const semanaDe = (t = Date.now()) => Math.floor(t / (7 * 864e5));
export function azarFijo(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function tramosAlAzar(corte, rnd = azarFijo(semanaDe())) { const T = []; for (let q = 0; q < 16; q++) { const len = Math.max(24, Math.min(Math.round((30 + rnd() * 150) * 24), corte - 260 - 24)), fin = q < 8 ? corte : 260 + len + Math.floor(rnd() * Math.max(1, corte - 260 - len)); T.push([Math.max(260, fin - len), Math.min(fin, corte)]); } return T; }
export const PESO_MAX = 5;
export const iaEnUso = (M0) => [...((M0 && M0.aprobadas) || []), ...((M0 && M0.esperaNota) || []), ...((M0 && M0.casi) || []), ...((M0 && M0.podio) || [])].some((x) => x && x.g && (x.g.ia || x.g.iab || (Array.isArray(x.g.eq) && x.g.eq.some((y) => y && (y.ia || y.iab)))));   /* v1.0 · #496 · también dentro de un 👥 equipo */
export async function lab(log = console.log) {
  const RONDA0 = Date.now(), LIMITE = Date.now() + (+env("CAZA_MIN") || 55) * 60e3;
  // v2.0 · #562 · 🎲 azar CON SEMILLA (auditoría externa, punto 6): qué combinaciones se prueban ya no depende de Math.random. Cada ronda usa
  //   la semilla de su hora (sigue explorando cosas distintas cada vez) y se puede fijar con CAZA_SEMILLA para repetir exactamente una ronda.
  const rndL = azarFijo(+env("CAZA_SEMILLA") || Math.floor(RONDA0 / 36e5));   // v1.0 · ⏱️ hasta cuándo se examinan combinaciones nuevas (luego: reexamen del podio y guardar)
  let M0 = (await memoria()) || {}, VISTAS_SANAS = null;
  // #752 · ♻️ una sola vez: la memoria del 25 y 26 de diciembre salió de unas pocas criptos; se vuelve a la del último día sano y todo se examina otra vez con todas
  if (averiado(M0)) { const z = await recuperaLab(M0, { f: deps.fetch, repo: REPO, rama: RAMA, arch: ARCH, vistasArch: VIS_ARCH, bytes: BITS / 8, espera: deps.espera }); M0 = z.M; VISTAS_SANAS = z.B; log(`♻️ Memoria recuperada del último día sano: ${M0.aprobadas.length} métodos aprobados vuelven a examinarse con todas las criptos`); }
  { const z = otraOportunidad(M0); M0 = z.M; if (z.n) log(`🔁 ${z.n} métodos aprobados con pocas criptos se examinan otra vez, ahora con todas`); }   /* #755 */
  // v456 · 🧊 CUARENTENA: un método que aprueba pasa 21 días en ficticio (precios reales, sin dinero) antes de poder usarse con dinero real.
  //   Exento: el que ya estaba operando con dinero real cuando se creó la cuarentena (el n.º 1 del podio en ese momento).
  const exentos = Array.isArray(M0.exentos) ? M0.exentos : ["q411nb"];
  // v1.0 · PROVISIONAL (decisión del usuario, 19/11/2026): mientras ningún método haya pasado la cuarentena, el dinero real sigue a este
  //   (el n.º 1 de ese día). En cuanto uno la pase, el bot real deja el provisional y sigue a ese (hl-real.mjs → listaReal)
  // v1.0 · R7 · el provisional ya NO es un método fijo (antes «xlxypc»: al dejar de aprobar, Hyperliquid se quedó sin método): es el n.º 1 del podio,
  //   y se mantiene mientras siga aprobado (no cambia cada 3 h por pequeñas diferencias de orden). Se elige más abajo (eligeProvisional).
  const provisionales = [];
  const CASI_IDX0 = new Map((Array.isArray(M0.casi) ? M0.casi : []).map((x, i) => [claveOE(x), i]));   /* #686 · orden de los candidatos de la ronda anterior */
  const mem = { probadas: M0.probadas || {}, pesos: M0.limpio466 && (!soloTrailing() || M0.soloTr) ? M0.pesos || {} : {},   /* #713 · los pesos se aprendieron casi todos cerrando por reloj: se reinician una vez */   /* v466 · los pesos de familia se reinician una vez (venían de notas contaminadas) */ casi: (M0.casi || []).filter((x) => x && x.is && x.v >= 466 && (!soloTrailing() || esTodoTr(x.g))),   /* v466 · se descartan las anteriores: su nota usaba tramos que tocaban los 90 días ocultos */   /* v465 · se descartan las «casi» antiguas (se eligieron viendo los 90 días ocultos) */ aprobadas: [...(M0.aprobadas || []), ...(soloTrailing() && Array.isArray(M0.esperaNota) ? M0.esperaNota.filter((x) => x && x.k && !(M0.aprobadas || []).some((y) => y && y.k === x.k)) : [])   /* #750 · los que esperan nota se vuelven a examinar como los demás */].filter((x) => !soloTrailing() || (x && esTodoTr(x.g))), rondas: (M0.rondas || 0) + 1, hist: M0.hist || [] };
  // #643/#653 · 🎓 listón que sube con los intentos con tope cuantitativo realista (IS: 2,5..3,2 · OOS: 1,5..2,0)
  //   #643: antes del examen, con TODAS las combinaciones probadas; en el examen, con todos los métodos que lo han hecho (cupo)
  //   #647 · intentos EFECTIVOS: las 50 salidas posibles de una misma señal no son 50 pruebas independientes, son casi la misma apuesta; se cuenta cada señal una vez.
  mem.varS = Array.isArray(M0.varS) ? M0.varS : (() => { const p = M0.analisis && M0.analisis.pruebas; return p ? apuntaVar([], { t: M0.t, n: p.estaRonda, v: p.varianzaSharpe, r: p.nEfectivoUsado / p.ideasDistintasAcumuladas }) : []; })();   /* #783 · 🎲 */
  mem.cupo = M0.cupo || null; mem.examinados = +M0.examinados || 0;
  const LIS = { is: liston(IS_T, ((+M0.totalVistas || Object.keys(M0.probadas || {}).length) + 1) / SALIDAS_POR_SENAL, IS_T + LISTON_MARGEN_IS), oos: liston(OOS_T, mem.examinados + 1, OOS_T + LISTON_MARGEN_OOS) };
  if (SIN_FIABILIDAD) { LIS.is = 0; LIS.oos = OOS_FIJO; }   /* #677 · sin listón de fiabilidad: decide si GANA en el examen */
  const ID = await ideas(M0.ideas); const recientes = ID.filter((x) => Date.now() - Date.parse(x.visto) < 30 * 864e5), menc = {}; for (const x of recientes) for (const f of x.fams) menc[f] = (menc[f] || 0) + 1;
  log(`🧠 Ronda ${mem.rondas} · memoria: ${Object.keys(mem.probadas).length} combinaciones ya probadas · ideas nuevas leídas: ${ID.length - (M0.ideas || []).length}`);
  const D = await datos((m) => { if (!/velas de 1 h/.test(m)) log(m); }), { T, M, U } = D, n = T.length, corte = Math.floor(n * 0.6), mitad = Math.floor((corte + n) / 2);
  // v466 · 🔒 los tramos al azar acaban como muy tarde en el CORTE (antes de los 90 días ocultos): así nada de la nota que guía la búsqueda los ve
  log(`🌐 Criptos de Hyperliquid examinadas: ${U.length}`);
  // #752 · 🩺 con pocas criptos no se examina ni se aprueba nada (el podio lleva dinero real): solo se guarda lo descargado y se avisa
  if (!deps.informe && faltanCriptos(D.resumen)) { log(`🩺 Faltan criptos (${D.resumen.dentro} de ${D.resumen.total}): esta ronda solo guarda los precios. El podio no se toca.`); return { soloDatos: 1, resumen: D.resumen, __cache: D.cache }; }
  const CORTE_OCULTO = Math.max(300, n - 1 - 90 * 24);
  const TRAMOS = tramosAlAzar(CORTE_OCULTO, +env("CAZA_SEMILLA") ? azarFijo(+env("CAZA_SEMILLA") * 7919 + 1) : undefined);   /* v2.0 · #563 · con CAZA_SEMILLA también los tramos son fijos (antes seguían la semana) */   // v1.0 · G5-1.4 · los de esta SEMANA (antes, nuevos en cada ronda)
  const X = contextoFiltros(M, U, T);   /* #670/#671 · mismo contexto causal que hl-real.mjs (BTC 200h/100d, volatilidad, amplitud 20d y dispersión p80) */
  const S = senales(D), FXM = await import("./formula.mjs");
  // v366 · 🤖 recetas del ayudante IA (Gemini): se añaden como señales extra; tienen que aprobar el mismo examen que todas
  let IA = [], iaLeida = false; try { const RX = await import("./ia-receta.mjs"); const j = await (await fetch(`https://raw.githubusercontent.com/${REPO}/ia-lab/ia-lab.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) })).json(); const FNk = Object.keys(FILTROS);
    IA = (((j && j.cripto && j.cripto.recetas) || []).map((r) => RX.validaReceta(r, FNk)).filter(Boolean)).slice(0, 200); for (const r of IA) S.push({ fam: "🤖 IA", p: { ia: r.id, n: r.nombre }, fn: RX.senalReceta(r), ia: r }); iaLeida = true; } catch (e) { IA = []; }
  // v1.0 · G5-1.1 · si NO se han podido leer las recetas de la IA y hay métodos suyos en la memoria, esta ronda no sigue: se habrían borrado del podio
  //   y de la cuarentena (con su fecha) por un simple fallo de descarga
  if (!iaLeida && iaEnUso(M0)) throw new Error("no he podido leer las recetas de la IA y hay métodos suyos aprobados: esta ronda no toca nada");
  if (IA.length) log(`🤖 Recetas del ayudante IA: ${IA.length}`);
  // #704 · 🧠→📚 FAMILIAS INVENTADAS: las mejores fórmulas que ha inventado el investigador entran aquí como familias nuevas; el laboratorio las combina
  //   con filtros, confirmaciones, duraciones y trailing como las demás. Su receta (con el umbral fijado en entrenamiento) viaja dentro del método.
  { const FX = FXM; const add = (r0) => { const r = FX.fijaUmbral(FX.valida(r0) || null, M, U, T, corte, (c) => !secreta(c)); if (!r) return null; const id = "fx_" + FX.hshTxt(JSON.stringify([r.f, r.u, r.lado, r.dir]));
      if (S.some((x) => x.fx && x.fx.id === id)) return id; S.push({ fam: "🧠 Invento", p: { fx: id }, fx: { id, r, n: FX.nombreInvento(r) }, fn: FX.senalFormula(r, M, U, T) }); return id; };
    let nInv = 0; for (const x of [...((M0 && M0.aprobadas) || []), ...((M0 && M0.esperaNota) || []), ...((M0 && M0.casi) || []), ...((M0 && M0.podio) || []), ...((M0 && M0.podioTr) || []), ...((M0 && M0.retirados) || []), ...((M0 && Array.isArray(M0.liga) ? M0.liga : []).map((z) => z && z.x)), ...Object.values((M0 && M0.trio && M0.trio.met) || {}).map((z) => z && z.x) /* #782 */]) /* #749 · también las de la liga y los retirados: si no, se quedaban sin poder medirse */ for (const y of [x && x.g, ...((x && x.g && Array.isArray(x.g.eq)) ? x.g.eq : [])]) { if (y && y.fx && y.fx.r) add(y.fx.r); if (y && y.fxb && y.fxb.r) add(y.fxb.r); }
    try { const j = await (await fetch(`https://raw.githubusercontent.com/${REPO}/investigador/investigador.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) })).json(); const vistos = new Set();
      for (const x of inventosLimpios(j)) { const r = x && x.r; if (!r || r.rot || nInv >= (soloTrailing() ? 60 : 30)) continue; const k = JSON.stringify(r.f); if (vistos.has(k)) continue; vistos.add(k); if (add(r)) nInv++; } } catch (e) { log("  (no he podido leer los inventos del investigador esta ronda)"); }
    const nF = S.filter((x) => x.fx).length; if (nF) log(`🧠 Familias inventadas por el investigador: ${nF} (pruebo sus combinaciones como las clásicas)`); }
  const iaIdx = new Map(S.map((x, j) => [x.ia ? x.ia.id : null, j]).filter(([k]) => k));
  const fxIdx = new Map(S.map((x, j) => [x.fx ? x.fx.id : null, j]).filter(([k]) => k));   /* #704 */
  const fixG = (g) => { if (!g) return null; if (Array.isArray(g.eq)) { const eq = g.eq.map(fixG1); return eq.every(Boolean) ? { ...g, eq } : null; } return fixG1(g); };   /* v1.0 · #496 · 👥 un equipo vale si valen TODOS sus miembros */
  const fixG1 = (g) => { if (!g) return null; const z = { ...g }; if (z.ia) { const j = iaIdx.get(z.ia); if (j == null) return null; z.a = j; } else if (z.fx) { const j = fxIdx.get(z.fx.id); if (j == null) return null; z.a = j; } else if (S[z.a] && (S[z.a].ia || S[z.a].fx)) return null; if (z.iab) { const j = iaIdx.get(z.iab); if (j == null) return null; z.b = j; } else if (z.fxb) { const j = fxIdx.get(z.fxb.id); if (j == null) return null; z.b = j; } else if (z.b != null && S[z.b] && S[z.b].fx) return null; return z; };   /* #704 · también los inventos (por su id, nunca por posición) */   /* #621 · si falta su receta de confirmación, el método ya no es el mismo: se descarta (antes seguía sin ella, con su misma fecha y cuarentena) */
  const marcaIA = (g) => { if (S[g.a] && S[g.a].ia) g.ia = S[g.a].ia.id; else delete g.ia; if (g.b != null && S[g.b] && S[g.b].ia) g.iab = S[g.b].ia.id; else delete g.iab; if (S[g.a] && S[g.a].fx) g.fx = S[g.a].fx; else delete g.fx; if (g.b != null && S[g.b] && S[g.b].fx) g.fxb = S[g.b].fx; else delete g.fxb; return g; };   /* #704 · la receta del invento viaja en el método */
  // #716 · 🔭 SOLO FAMILIAS INVENTADAS (decisión del usuario 22/12: «no puede ser predefinidas»): lo nuevo se busca únicamente con lo que inventan el investigador y la IA.
  //   Las escritas a mano siguen en la lista solo para que los métodos YA aprobados con ellas se puedan seguir examinando. Si hay menos de 5 inventos, esta ronda usa todas.
  const inventada = (j) => !!(S[j] && (S[j].fx || S[j].ia)), soloInv = soloTrailing() && S.filter((x) => x.fx || x.ia).length >= 5;
  if (soloInv) { const inv1 = (y) => !!(y && (y.fx || y.ia) && (y.b == null || y.fxb || y.iab)), q0 = mem.casi.length; mem.casi = mem.casi.filter((x) => (Array.isArray(x.g.eq) ? x.g.eq.every(inv1) : inv1(x.g))); log(`🔭 Busco solo con familias inventadas (${S.filter((x) => x.fx || x.ia).length})${q0 > mem.casi.length ? ` · quito ${q0 - mem.casi.length} candidatos de familias escritas a mano` : ""}`); }
  const FAM = [...new Set(S.filter((s, j) => !soloInv || inventada(j)).map((s) => s.fam))], cache = new Map(), sig = (j) => { if (!cache.has(j)) { const o = {}; for (const c of U) { try { o[c] = S[j].fn(M[c], T, M.BTC); } catch (e) { o[c] = new Int8Array(n); } } cache.set(j, o); if (cache.size > 40) cache.delete(cache.keys().next().value); } return cache.get(j); };
  // peso de cada familia: lo cerca que se ha quedado de aprobar (mejor factor de beneficio en la prueba) + empujón por ideas recientes
  const peso = (f) => Math.min(PESO_MAX, Math.max(0.2, (mem.pesos[f] || 1)));   // v459 · solo cuenta lo que funciona con NUESTROS datos (lo publicado en internet ya no sube el peso; las IAs sí lo leen para proponer recetas)
  const elige = () => { const tot = FAM.reduce((a, f) => a + peso(f), 0); let r = rndL() * tot; for (const f of FAM) { r -= peso(f); if (r <= 0) return f; } return FAM[0]; };
  const idxDe = (f) => { const js = S.map((s, j) => (s.fam === f ? j : -1)).filter((j) => j >= 0); return js[Math.floor(rndL() * js.length)]; };
  const FN = Object.keys(FILTROS), SAL = SAL_LAB, STP = [0, 0.02, 0.03, 0.05, 0.08];
  // v455 · 🐢 MÉTODOS LENTOS: si cada operación dura 2 días o más, basta con ~2 operaciones por semana (el resto del examen es el mismo, igual de exigente)
  const lento1 = (g) => g.h >= 48 || g.tr > 0, lento = (g) => (Array.isArray(g.eq) ? g.eq.every(lento1) : lento1(g)), muyLento = (g) => (Array.isArray(g.eq) ? g.eq.every((y) => y.h >= 336) : g.h >= 336), minOps = (g) => (muyLento(g) ? 0.1 : lento(g) ? 0.25 : 4), minOpsB = (g) => (muyLento(g) ? 0.06 : lento(g) ? 0.15 : 3);   /* #648 · las de 2 semanas o 1 mes operan menos por fuerza (5 plazas ÷ 30 días ≈ 0,17 al día) */
  const nuevo = () => { const g = { a: idxDe(elige()), b: rndL() < 0.35 ? idxDe(elige()) : null, f: FN[Math.floor(rndL() * FN.length)], h: SAL[Math.floor(rndL() * SAL.length)], sl: STP[Math.floor(rndL() * STP.length)] };
    if (rndL() < (soloTrailing() ? 1 : 0.3)) g.tr = TRS[Math.floor(rndL() * TRS.length)];   /* #636 · 🐢 un 30 % de los nuevos prueban la salida por TRAILING (2/3/4 ATR) o giro en vez del reloj, sea cual sea su familia */
    return g; };
  // v1.0 · #496 · 🧬 CRUCE: hija de dos «casi» (la señal de una, confirmada por la señal de la otra; filtro, duración o stop de cualquiera de las dos)
  const cruza = (g) => { const o = fixG(mem.casi[Math.floor(rndL() * mem.casi.length)].g); if (!o || Array.isArray(o.eq) || !S[o.a]) return muta(g); const r = () => rndL() < 0.5; return sinEco({ a: g.a, b: o.a, f: r() ? g.f : o.f, h: r() ? g.h : o.h, sl: r() ? g.sl : o.sl }); };
  const sinEco = (g) => { if (g.b === g.a) g.b = null; return lentaOk(g); };
  // #627 · 🐢 una familia «lenta» (tendencia en velas diarias) no cierra por reloj: sale por trailing de tr × ATR diario o por giro (h = 0, sin stop fijo).
  //   Cualquier otra nunca lleva «tr» (así sus claves y su comportamiento no cambian).
  const lentaOk = (g) => { if (g && S[g.a] && (S[g.a].lenta || soloTrailing())) { g.h = 0; g.sl = 0; if (!TRS.includes(g.tr)) g.tr = TRS[Math.floor(rndL() * TRS.length)]; } else if (g && TRS.includes(g.tr)) { g.h = 0; g.sl = 0; } else if (g) { delete g.tr; if (!(g.h > 0)) g.h = SAL[Math.floor(rndL() * SAL.length)]; } return g; };   /* #636 · cualquier familia puede llevar trailing */
  const muta = (g) => { const x = { ...g }, q = Math.floor(rndL() * 5); if (q === 0) x.f = FN[Math.floor(rndL() * FN.length)]; else if ((q === 1 || q === 2) && x.tr) x.tr = TRS[Math.floor(rndL() * TRS.length)]; else if (q === 1) x.h = SAL[Math.floor(rndL() * SAL.length)]; else if (q === 2) x.sl = STP[Math.floor(rndL() * STP.length)]; else if (q === 3) x.b = rndL() < 0.5 ? null : idxDe(elige()); else x.a = idxDe(S[x.a] ? S[x.a].fam : elige()); return sinEco(x); };
  const filClave = (f) => (f === "a favor de BTC (media 200 h)" || f === "a favor de la propia cripto (media 100 h)" ? f + "@v2" : f);
  const clave = (g) => (Array.isArray(g.eq) ? "👥" + g.eq.map(clave).sort().join("&") : clave1(g)), clave1 = (g) => `${S[g.a] && S[g.a].fam}${JSON.stringify(S[g.a] && S[g.a].p)}|${g.b != null && S[g.b] ? S[g.b].fam + JSON.stringify(S[g.b].p) : "-"}|${filClave(g.f)}|${g.h}${g.tr ? "~tr" + g.tr : ""}|${g.sl}`;
  const nomS = (x) => (x.ia ? `🤖 IA «${x.ia.nombre}»` : x.fx ? `🧠 Invento «${x.fx.n}»` : `${x.fam} ${JSON.stringify(x.p)}`);
  const nombre = (g) => (Array.isArray(g.eq) ? `👥 Equipo de ${g.eq.length}: ` + g.eq.map((y) => nombre(y).split(" · ")[0]).join(" ‖ ") : nombre1(g)), nombre1 = (g) => `${nomS(S[g.a])}${g.b != null ? " + confirma " + nomS(S[g.b]) : ""} · ${g.f} · ${g.tr ? `sale por trailing de ${g.tr} ATR o por giro` : `cada operación dura ${g.h} h`} · stop ${g.sl ? "−" + g.sl * 100 + " %" : "no"}`;
  // v475 · 🔒 el ORDEN del podio sale SOLO de lo anterior a los 90 días ocultos (rentabilidad al año antes del examen − 0,8 × su caída hora a hora antes del examen).
  //   El examen oculto sigue decidiendo solo APROBAR o SUSPENDER; ya no decide cuál de las aprobadas va primera.
  const calidad = (x) => calidadIS(x, CORTE_OCULTO);   /* v457 · 0,8 */
  const opsDe = (g) => opsCon(g, { U, M, X, sig, tope: () => n - 1 }), opsCon = (g, { U, M, X, sig, tope }) => { const A = sig(g.a), B = g.b != null ? sig(g.b) : null, f = FILTROS[g.f], ops = [];   /* #769 · el mismo generador para las vivas y para las retiradas (que acaban el día que mueren) */
    for (const c of U) { const fc = tope(c), a = A[c], b = B && B[c], re = g.tr && PARIDAD.stop ? rehace(M[c], T, g.tr, a, fc, MAX_DUR, g.sl) : null; let lib = 0; for (let i = 260 + ((M[c] && M[c].i0) || 0); i < fc; i++) {   /* #634 · una cripto de historia corta, solo desde su principio */ if (i < lib || !a[i]) continue; if (b) { let ok = false; for (let k = 0; k < 6 && !ok; k++) if (b[i - k] === a[i]) ok = true; if (!ok) continue; } if (!f(a[i], i, X, c)) continue; if (PARIDAD.sem && a[i] < 0 && corteProhibido(M.BTC, i)) continue; if (PARIDAD.caras && cara(M[c], i, a[i])) continue;   /* #789 */ if (g.tr && (PARIDAD.stop || (PARIDAD.atr && !(atrDiario(M[c], T, i) > 0)))) { const z = salidaReal(M[c], T, i, a[i], g.tr, a, Math.min(fc, i + MAX_DUR), g.sl); if (!z) continue; z.f = g.f; if (re) z.re = re; if (PARIDAD.stop) { z.w = pesoVol(atrDiario(M[c], T, i)); if (!(z.w > 0)) continue; }   /* #734 · ⚖️ */ ops.push([i, c, a[i], z.fin, 0, 1, z]); lib = z.fin; continue; }   /* #731 · ⚖️ como el bot real (apagado por defecto) */ const fin = g.tr ? salidaTr(M[c], T, i, a[i], g.tr, a, Math.min(fc, i + MAX_DUR)) : i + g.h;   /* #648 · el trailing, como mucho 30 días */ ops.push([i, c, a[i], fin]); lib = fin; } }   /* #627 · las lentas: trailing o giro */
    return ops; };
  // v1.0 · #496 · 👥 EQUIPOS: varios «casi» de ideas distintas operando juntos en la MISMA cartera de 5 plazas (cada operación con el stop de su
  //   método). Un método lento solo da ~20 operaciones en los 90 días ocultos y nunca llega al mínimo contra la suerte (30 y t ≥ 2); juntos sí
  //   pueden llegar, pero tienen que pasar EXACTAMENTE el mismo examen que un método suelto (nada se rebaja).
  const opsEquipo = (g) => { const ops = []; for (const y of g.eq) for (const o of opsDe(y)) ops.push(o[6] ? o : [o[0], o[1], o[2], o[3], y.sl || 0]);   /* #736 · con las reglas reales la operación ya trae su precio de salida y su tamaño: aquí se perdían y los equipos se examinaban con el cierre de la vela en vez de con el stop */ return ops.sort((p, q) => p[0] - q[0]); };
  // #769 · 💀 las criptos que Hyperliquid retiró: señales y operaciones aparte (las de las vivas no cambian: son las del bot real). Los filtros de todo el mercado son los mismos
  const MUJ = deps.muertas === null ? null : await (deps.muertas || (() => leeMuertas({ f: globalThis.fetch, repo: REPO, log, espera: deps.espera })))(), MU = MUJ ? montaMuertas(MUJ, T, { desde: 260 }) : null;
  if (MU) log(`💀 Criptos retiradas en el examen: ${MU.U.length}`); else log("💀 Sin criptos retiradas: esta ronda no aprueba métodos nuevos");
  const MM = MU ? { ...M, ...MU.M } : M, cacheMu = new Map(), sigMu = (j) => { if (!cacheMu.has(j)) { const o = {}, fn = S[j].fx ? FXM.senalFormula(S[j].fx.r, MM, [...U, ...MU.U], T) : S[j].fn; for (const c of MU.U) { try { o[c] = fn(MM[c], T, M.BTC); } catch (e) { o[c] = new Int8Array(n); } } cacheMu.set(j, o); if (cacheMu.size > 40) cacheMu.delete(cacheMu.keys().next().value); } return cacheMu.get(j); };
  const XMu = MU ? (() => { const z = contextoFiltros({ BTC: M.BTC, ...MU.M }, ["BTC", ...MU.U]); return { ...X, up: { ...X.up, ...z.up }, vol: { ...X.vol, ...z.vol }, volMed: { ...X.volMed, ...z.volMed } }; })() : null;
  const opsMu = (g) => { const uno = (y) => opsCon(y, { U: MU.U, M: MM, X: XMu, sig: sigMu, tope: (c) => MU.fin[c] }); if (!Array.isArray(g.eq)) return uno(g); const ops = []; for (const y of g.eq) for (const o of uno(y)) ops.push(o[6] ? o : [o[0], o[1], o[2], o[3], y.sl || 0]); return ops; };
  // #643 · 🎓 SÚPER-EXAMEN (examen-duro.mjs): todo lo de antes del examen se mide SIN las criptos secretas (vis); el examen oculto son los 90 días
  //   de todas + las criptos secretas en su historia. El tamaño (esc) sale del entrenamiento y se usa en todo lo demás.
  const evalua = (g) => { const ops0 = Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g), { vis: ops, sec } = separa(ops0); let esc = 1;
    // v365 · 🎲 TRAMOS AL AZAR (distintos en cada ronda) + regla estricta «hasta hoy»: la historia completa hasta hoy, los últimos 6 meses
    //   y 16 tramos de 1 a 6 meses (la mitad acaban HOY). Aprueba si gana en la historia completa, en los últimos 6 meses y en ≥60 % de los tramos.
    const r = { t: null }, cut = CORTE_OCULTO, ais0 = cartera(ops, M, 260, cut, 5, g.sl);
    if (ais0.ret > 0 && ais0.opsDia >= minOpsB(g)) { r.duro = duro(ops, M, 260, cut, { sl: g.sl, lento: lento(g), tr: esTr(g), f: { cartera, caidaHoraria } });   /* #665 · tr: límite de 15 % por trozo */ esc = r.duro.esc; r.esc = esc;
      // #769 · 💀 los que pasan el súper-examen lo repiten con las retiradas dentro; cuenta el PEOR de los dos (Calmar, tamaño y aprobado)
      if (MU && r.duro.ok) { const { vis: mv, sec: ms } = separa(opsMu(g)), so = { sl: g.sl, lento: lento(g), tr: esTr(g), f: { cartera, caidaHoraria } }, zs = cartera([...sec, ...ms].sort((p, q) => p[0] - q[0]), MM, 260, cut, 5, g.sl, 1, { esc }); r.mu = examenMuertas({ vis: ops, mu: { vis: mv }, M: MM, i0: 260, cut, duro, opt: so, secOk: secretasOk({ n: zs.n, ret: zs.ret, pf: zs.pf }) }); r.duro = { ...r.duro, vivas: r.duro.calmar, calmar: Math.min(r.duro.calmar, r.mu.calmar) }; esc = Math.min(esc, +r.mu.esc > 0 ? +r.mu.esc : esc); r.esc = esc; } }
    const C = (o, i0, i1, cm = 1, det) => cartera(o, M, i0, i1, 5, g.sl, cm, { esc, detalle: !!det });
    const a = C(ops, 260, n - 1), rec = C(ops, Math.max(260, n - 1 - 180 * 24), n - 1); r.a = a; r.b = rec;
    // v465 · 📉 a las que pueden aprobar, la caída se recalcula HORA A HORA (con lo abierto a precio de mercado): es la que cuenta para aprobar y para la nota
    if (a.ret > 0 && a.opsDia >= minOpsB(g)) a.dd = Math.max(a.dd, caidaHoraria(ops, M, 260, n - 1, 5, g.sl, 1, esc));
    // v453 · 🔒 FUERA DE MUESTRA: los últimos 90 días quedan «escondidos» para la búsqueda (la nota que guía qué probar y mutar sale solo de lo anterior)
    //   y sirven de examen final. 💸 COSTES DOBLES: además tiene que ganar pagando el doble de comisiones y deslizamiento.
    const ais = C(ops, 260, cut), oos = C(ops0, cut, n - 1), c2 = C(ops, 260, n - 1, 2); r.isC2 = +(+C(ops, 260, cut, 2).ret).toFixed(4);
    if (ais.ret > 0 && ais.opsDia >= minOpsB(g)) ais.dd = Math.max(ais.dd, caidaHoraria(ops, M, 260, cut, 5, g.sl, 1, esc));   /* v1.0 · G6-I5 · decide con lo de ANTES del examen (antes miraba «a», que incluye los 90 días ocultos) */   // v475 · la caída de antes del examen, también hora a hora
    r.is = ais; r.o = { ret: oos.ret, pf: oos.pf, n: oos.n, dd: oos.dd }; r.c2 = { ret: c2.ret, pf: c2.pf };
    if (ais.ret > 0 && ais.opsDia >= minOpsB(g)) { const xs = []; for (const [i0, i1] of TRAMOS) { const z = C(ops, i0, i1); xs.push({ m: Math.pow(Math.max(0.01, 1 + z.ret), 720 / (i1 - i0)) - 1, dd: z.dd, ok: z.ret > 0 }); }
      const ms = xs.map((x) => x.m).sort((p, q) => p - q), dds = xs.map((x) => x.dd).sort((p, q) => q - p); r.t = { n: xs.length, g: xs.filter((x) => x.ok).length / xs.length, med: ms[Math.floor(ms.length / 2)], dd: dds[Math.floor(dds.length / 4)] }; }
    r.okA = a.opsDia >= minOps(g) && a.ret > 0 && a.pf >= 1.15 && a.dd < 0.3; r.okB = !!r.t && r.t.g >= 0.6 && rec.ret > 0 && rec.opsDia >= minOpsB(g);
    // #794 · 🔒 lo mismo, con los 6 meses que ACABAN donde empieza el examen: decide quién se presenta. «rec» llega hasta hoy (incluye los 90 días ocultos): antes elegía a los candidatos mirando ya el examen. Para APROBAR se sigue exigiendo okB
    { const p = r.t && r.t.g >= 0.6 ? C(ops, Math.max(260, cut - 180 * 24), cut) : null; r.okBis = !!p && p.ret > 0 && p.opsDia >= minOpsB(g); }
    r.okC = oos.ret > 0 && oos.pf >= 1 && c2.ret > 0;   /* v453 · aprueba también fuera de muestra y con costes dobles */
    // v1.0 · R6-5 · 🎲 NO VALE GANAR POR SUERTE: con datos de puro azar el laboratorio aprobaba decenas de métodos (lentos, con 10-20 operaciones en el examen).
    //   Ahora además: en el examen oculto al menos OOS_N operaciones y un resultado que el azar casi nunca da (t ≥ OOS_T), y antes del examen
    //   un t ≥ IS_T (más alto, porque se prueban miles de combinaciones con esos datos y alguna sale bien por casualidad).
    // #648 · ⏳ un método de 2 semanas o 1 mes (o con trailing) da pocas operaciones en 90 días con 5 plazas (≤ 15 con 30 días): nunca llegaría
    //   a 30. Para ELLOS, la prueba contra la suerte del examen junta sus dos partes ocultas: los 90 días de todas las criptos + las criptos
    //   secretas en toda su historia (ninguna se ha visto antes). El listón (30 operaciones, t ≥ 3) es el mismo; ganar en los 90 días, también.
    let oosS = oos; if (muyLento(g) || esTr(g)) { const zA = C(ops0, cut, n - 1, 1, true), zB = C(sec, 260, cut, 1, true), dJ = [...(zA.dias || []), ...(zB.dias || [])], rs = [...(zA.trades || []), ...(zB.trades || [])].map((t) => +t[3]).filter(Number.isFinite), k = rs.length, m = k ? rs.reduce((a, b) => a + b, 0) / k : 0, sd = k > 1 ? Math.sqrt(rs.reduce((a, b) => a + (b - m) ** 2, 0) / (k - 1)) : 0;
      oosS = { n: k, t: sd > 0 ? +Math.min((m / sd) * Math.sqrt(k), tDias(dJ, dJ.length)).toFixed(3) : 0 };   /* #713 · (auditoría externa, punto 1) la MÁS baja de las dos: por operación y por DÍA (varias criptos que ganan el mismo día son una sola apuesta), como en el resto del laboratorio */ r.oJunto = oosS; }
    r.okS = significativo(ais, oosS, { ...LIS, is: SIN_LISTON_IS ? 0 : LIS.is });   /* #669 · sin listón de fiabilidad en la historia (lo pidió el usuario): decide el examen oculto */ r.okC = r.okC && r.okS; r.o.t = oos.t; r.is.t = ais.t;
    if (r.oJunto) { r.o.n = r.oJunto.n; r.o.t = r.oJunto.t; r.o.junto = true; }   /* #648 · lo que se enseña y usan los vecinos: el examen junto */
    // #643 · 🎓 filtros 1-3 (entrenamiento) y las criptos secretas (parte del examen oculto)
    { const zs = C(sec, 260, cut); r.sec = { n: zs.n, ret: +(+zs.ret).toFixed(4), pf: +(+zs.pf).toFixed(2) }; } r.okD = !!(r.duro && r.duro.ok) && secretasOk(r.sec) && (!r.mu || r.mu.ok); r.okC = r.okC && r.okD;
    // v2.0 · #573 · 2D · ⏱️ EJECUCIÓN ADVERSA: en el examen oculto también tiene que ganar entrando UNA HORA TARDE (la vela siguiente) y pagando el
    //   doble de comisiones y deslizamiento. Un método que solo gana si entra justo al cierre de la vela no sobrevive al mundo real.
    if (r.okC) { const tarde = retrasa(ops0), z = C(tarde, cut, n - 1, 2); r.o.retTarde = +(+z.ret).toFixed(4); r.okC = z.ret > 0; }
    r.nota = ais.pf * (r.t ? 0.5 + r.t.g : 0.5) * (ais.opsDia >= minOps(g) ? 1 : 0.5); r.lento = lento(g); r.ops = ops; r.ops0 = ops0; return r; };   /* #643 · ops: sin las secretas (antes del examen) · ops0: todas (cuarentena) */
  // #714 · 🎲 ¿el momento de entrar vale algo? Las MISMAS operaciones del examen (mismas criptos, lado y trailing) pero entrando a una hora al azar: el método tiene
  //   que ganar al 95 % de 300 repeticiones. Es la prueba que el investigador ya hacía; al laboratorio le faltaba. Así no aprueba uno que solo iba corto en un mercado que caía.
  //   #732 · la JUSTA: las del azar duran lo mismo que la original (antes solo salían por trailing y estos métodos salen casi siempre por señal contraria: no era la misma operación),
  //   con la misma cripto y lado, solo a horas en las que su filtro y el semáforo le habrían dejado entrar, y las que entraron a la vez se mueven JUNTAS (son casi la misma apuesta).
  const ganaAlAzar = (g, r) => { const z = azarJusto({ M, T, n, corte: CORTE_OCULTO, X, FILTROS, separa }, g, r, { N: 400, semilla: 731 + (+env("CAZA_SEMILLA") || 0) }); return z ? z.gana : 0; };
  // v458 · 🧭 PRUEBA DE VECINOS (como en los ETF): una variante con la duración vecina y otra con el stop vecino; al menos una tiene que ganar
  //   también en toda la historia, en los 90 días ocultos y con costes dobles. Así no aprueban «islas» que solo funcionan con ese número exacto.
  const vecinos = (g) => { if (Array.isArray(g.eq)) { const vs = g.eq.map(vecinos); return [0, 1].map((j) => equipo(vs.map((v, m) => v[j] || g.eq[m]))); }   /* v1.0 · #496 · 👥 todos los miembros con la duración vecina / con el stop vecino */
    if (g.tr) { const it = TRS.indexOf(g.tr); return [{ ...g, tr: TRS[it > 0 ? it - 1 : it + 1] }, { ...g, tr: TRS[it < TRS.length - 1 ? it + 1 : it - 1] }]; }   /* #627 · las lentas: el trailing vecino por los dos lados */
    const iH = SAL.indexOf(g.h), iS = STP.indexOf(g.sl), out = [];
    out.push({ ...g, h: SAL[iH > 0 ? iH - 1 : iH + 1] ?? g.h }); out.push({ ...g, sl: STP[iS >= 0 && iS < STP.length - 1 ? iS + 1 : Math.max(0, iS - 1)] ?? g.sl }); return out; };
  const equipo = (eq) => ({ eq, h: Math.min(...eq.map((y) => y.h)), sl: 0 });
  // v2.0 · #563 · 🧭 el vecino tiene que pasar lo MISMO que el original (historia, tramos, 6 meses, costes dobles y 30 operaciones en el examen),
  //   salvo la prueba de la t (2.ª auditoría, punto 3). Antes le bastaba con ganar algo, aunque fuera con 3 operaciones y una caída enorme.
  const vecinoOk = (r) => !!(r.okA && r.okB && r.o.ret > 0 && r.o.pf >= 1 && r.c2.ret > 0 && (+r.o.n || 0) >= OOS_N && (+r.o.t || 0) >= LIS.oos);   /* #568 · y una t mínima en el examen */
  const vecinosOk = (g) => { const res = vecinos(g).map((v) => { const r = evalua(v); return { h: v.h, sl: v.sl, tr: v.tr, ok: vecinoOk(r), ret: +(r.a.ret * 100).toFixed(1), isC2: r.isC2 }; }); return { ok: res.some((x) => x.ok) && vecinosDuro(res.map((x) => x.isC2)), res }; };   /* #643 · y ≥ 70 % de vecinos ganan antes del examen con costes ×2 */
  if (deps.informe) return deps.informe({ X, FILTROS, separa, D, M, U, T, n, corte: CORTE_OCULTO, M0, fixG, evalua, vecinosOk, ganaAlAzar, nombre, LIS, AZAR_MIN, cartera });   /* #731 · 📋 solo informe: sale aquí, sin buscar, guardar ni publicar nada */
  // candidatos: 30 % mutaciones de las «casi», 70 % nuevas (con los pesos aprendidos); nunca se repite una ya probada
  const VB = VISTAS_SANAS || (await memoriaVistas(M0.totalVistas == null)); for (const k of Object.keys(mem.probadas)) marca(VB, k);
  // #732 · ⚖️ la PRIMERA ronda con las reglas reales: (1) el podio repite el examen completo sin excepciones (ni margen ni permanencia) y con la prueba del azar; (2) los
  //   candidatos vuelven a examinarse (la prueba del azar de antes pudo tirar alguno bueno). Después, todo como siempre.
  const ESTRENO = PARIDAD.stop && !M0.paridad732, REPITE = repiteExamen(M0);   /* #789 */ if (REPITE && !ESTRENO) log("⚖️ Primera ronda con el filtro de entrada del bot: el podio repite el examen completo una vez.");
  const cand = [], enRonda = new Set(), vistas = { has: (k) => !!vista(VB, k) || enRonda.has(k), add: (k) => enRonda.add(k) };   // v1.0 · se marcan en la memoria SOLO las que de verdad se examinan (abajo)
  if (ESTRENO) { for (const x of mem.casi) { const g = fixG(x.g); if (!g || Array.isArray(g.eq) || !S[g.a]) continue; const k = hs(clave(g)); if (enRonda.has(k)) continue; vistas.add(k); cand.push(g); } log(`⚖️ Primera ronda con las reglas reales del bot: ${cand.length} candidatos repiten el examen`); }
  // v366 · 🤖 como mucho el 15 % de la ronda son recetas de la IA (su propuesta tal cual + variaciones de filtro, salida y stop); el resto, como siempre
  if (IA.length) { const cupo = Math.floor(PRUEBAS * 0.15); for (let z = 0; z < cupo * 20 && cand.length < cupo; z++) { const r = IA[z < IA.length ? z : Math.floor(rndL() * IA.length)], a = iaIdx.get(r.id); if (a == null) continue;
      const g = z < IA.length ? lentaOk({ a, b: null, f: r.filtro, h: r.salida_h, sl: r.stop }) : muta({ a, b: null, f: r.filtro, h: r.salida_h, sl: r.stop }); if (g.a !== a && !(S[g.a] && S[g.a].ia)) g.a = a; marcaIA(g); const k = hs(clave(g)); if (vistas.has(k)) continue; vistas.add(k); cand.push(g); } }
  // #628 · 🐢 SEMILLAS: cada familia «lenta» se examina YA en su forma más sencilla (sin confirmación, sin filtro, trailing 2/3/4 ATR) en vez de
  //   esperar a que el azar la elija. Solo cambia el ORDEN de la búsqueda: pasan exactamente el mismo examen; las ya examinadas no se repiten.
  const SEM = new Set(); for (let j = 0; j < S.length; j++) if (soloInv ? inventada(j) : S[j].lenta) for (const tr of TRS) { const g = marcaIA({ a: j, b: null, f: "sin filtro", h: 0, sl: 0, tr }), k = hs(clave(g)); if (vistas.has(k)) continue; vistas.add(k); cand.push(g); SEM.add(g); }
  if (SEM.size) log(soloInv ? `🔭 ${SEM.size} formas sencillas de familias inventadas se examinan primero en esta ronda` : `🐢 ${SEM.size} semillas de tendencia lenta se examinan primero en esta ronda`);
  const SEM2 = new Set();
  for (let j = 0; j < S.length; j++) if (!soloInv && S[j].v658 && !S[j].lenta) {
    const vars = S[j].h6 || soloTrailing()
      ? TRS.flatMap((tr) => [{ a: j, b: null, f: "sin filtro", h: 0, sl: 0, tr }, { a: j, b: null, f: "a favor de BTC (media de 100 días)", h: 0, sl: 0, tr }])
      : [72, 168].map((h) => ({ a: j, b: null, f: "sin filtro", h, sl: 0.08 }));
    for (const g of vars) { const k = hs(clave(g)); if (vistas.has(k)) continue; vistas.add(k); cand.push(g); SEM2.add(g); }
  }
  // #782 · 🧭 la mitad de las variaciones parten de candidatos que NO se parecen al n.º 1 (elegidos solo con lo de antes del examen). El listón para aprobar es el mismo
  const MADRES = (() => { const K = new Set((M0.trio && Array.isArray(M0.trio.madres) ? M0.trio.madres : [])); if (!K.size) return []; return mem.casi.filter((x) => { try { return x && x.g && !Array.isArray(x.g.eq) && K.has(hs(clave(x.g))); } catch (e) { return false; } }); })(); if (MADRES.length) log(`🧭 Busco métodos distintos al n.º 1: ${MADRES.length} puntos de partida`);
  for (let z = 0; z < PRUEBAS * 20 && cand.length < PRUEBAS + SEM.size + SEM2.size; z++) { const LM = MADRES.length && rndL() < 0.5 ? MADRES : mem.casi, b0 = mem.casi.length && rndL() < 0.3 ? LM[Math.floor(rndL() * LM.length)].g : null, base = fixG(b0); const g = marcaIA(base && S[base.a] ? (Array.isArray(base.eq) ? sinEco(nuevo()) : rndL() < 0.25 ? cruza(base) : muta(base)) : sinEco(nuevo())); if (g.a == null || !S[g.a]) continue; const k = hs(clave(g)); if (vistas.has(k)) continue; vistas.add(k); cand.push(g); }
  const prioSem = (x) => (SEM.has(x) ? 2 : SEM2.has(x) ? 1 : 0);
  cand.sort((x, y) => prioSem(y) - prioSem(x) || x.a - y.a); const famStat = {};   /* #628/#658 · semillas lentas primero, luego H6/bajistas */ let nOk = 0, hechas = 0;
  // v1.0 · ⏱️ PRESUPUESTO DE TIEMPO: con ~100 criptos cada combinación cuesta más; se examinan las que quepan hasta el límite y el resto
  //   no se da por vista (se probará en otra ronda). Así la ronda nunca se corta a medias (GitHub la mataría sin guardar nada).
  // v2.0 · #570 · 🗃️ FASE 1: una fila por experimento para el registro (solo datos de ANTES del examen; no cambia ninguna decisión)
  const FILAS = [], nbIS = Math.max(1, Math.ceil((CORTE_OCULTO - 260) / 24)), SRS = [], filaDe = (g, r, k, origen) => { const z = r.is || {}, sr = (+z.tD || 0) / Math.sqrt(nbIS); if ((+z.n || 0) >= 30) SRS.push(sr);   /* #570 · para la varianza del Sharpe solo cuentan pruebas con ≥ 30 operaciones: con 3 operaciones el Sharpe es puro ruido e inflaría la exigencia */
      let bruto = null; if (!(z.ret > 0) && (+z.n || 0) >= 10) { try { bruto = cartera(r.ops, M, 260, CORTE_OCULTO, 5, g.sl, 0).ret; } catch (e) { bruto = null; } }
      const cat = z.ret > 0 && z.pf >= 1.05 && z.opsDia >= minOpsB(g) ? (+z.tD || 0) < IS_T || (+z.n || 0) < 30 ? "ganador estadísticamente débil" : r.t && r.t.g < 0.6 ? "gana antes del examen pero inestable en el tiempo" : "ganador prometedor (pendiente de pruebas)"
        : bruto != null && bruto > 0 ? "falla por costes" : (+z.opsDia || 0) > 3 ? "falla por exceso de operaciones" : (+z.n || 0) < 10 ? "casi no opera" : "pierde antes del examen";
      FILAS.push({ k, origen, n: nombre(g).slice(0, 160), idea: ideaDe({ n: nombre(g) }).slice(0, 90), fam: S[g.a] && S[g.a].fam, h: g.h, sl: g.sl, f: g.f, ia: g.ia || undefined, is: { ret: +(+z.ret || 0).toFixed(4), pf: +(+z.pf || 0).toFixed(2), dd: +(+z.dd || 0).toFixed(4), opsDia: +(+z.opsDia || 0).toFixed(3), n: +z.n || 0, tD: +(+z.tD || 0).toFixed(2) }, ...(bruto != null ? { bruto: +bruto.toFixed(4) } : {}), tramos: r.t ? +r.t.g.toFixed(2) : null, cat }); };
  const LADOS_N = [];   /* #795 */ const MOTIVOS = {}, LISTOS = [], EXRE = new Map(), listo = (r) => !!(r && r.duro && r.duro.ok && r.okBis && r.is && r.is.ret > 0 && (+r.is.t || 0) >= (SIN_LISTON_IS ? 0 : LIS.is));   /* #643 · pasa TODO lo de antes del examen */
  for (const g of cand) { if (hechas >= 50 && Date.now() > LIMITE) break; hechas++; const r = evalua(g), k = hs(clave(g)), f = S[g.a].fam; marca(VB, k); try { filaDe(g, r, k, g.ia || g.iab ? "receta de IA" : "combinación"); } catch (e) {} mem.probadas[k] = +r.nota.toFixed(3); if (r.is && r.is.n >= 20) (famStat[f] = famStat[f] || []).push(r.nota);   /* v1.0 · G6-M5 · con menos de 20 operaciones la nota es suerte: no cambia los pesos de la familia */
    // v465 · 🔒 las «casi» (las madres de las mutaciones) se eligen SOLO con datos anteriores a los 90 días ocultos: así el examen final no se filtra a la búsqueda
    if (r.is.ret > 0 && r.is.pf >= 1.05 && r.is.opsDia >= minOpsB(g)) { mem.casi.push({ v: 466, g, n: nombre(g), nota: r.nota, esc: r.esc, duro: r.duro, calmar: r.duro ? r.duro.calmar : null, is: { ret: r.is.ret, pf: r.is.pf, opsDia: r.is.opsDia, dd: r.is.dd, t: r.is.t, n: r.is.n }, antes: { t: +(+r.is.t || 0).toFixed(2), liston: SIN_LISTON_IS ? 0 : LIS.is, estable: !!r.okBis, listo: listo(r) }, a: r.a, b: r.b, t: r.t, o: r.o, tb: new Date().toISOString() })   /* v1.0 · #520 · tb = cuándo se examinó con datos frescos */   /* v1.0 · #513 · + el examen oculto de 90 días (la app lo enseña aparte de «últimos 6 meses») */; }
    if (listo(r)) { const l = ladoDe(r.ops, CORTE_OCULTO); if (l) { const x = { g, n: nombre(g), nota: r.nota, calmar: r.duro.calmar, is: r.is }; LADOS_N.push({ g, l, n: x.n, q: +(+calidad(x) || 0).toFixed(4) }); } }   /* #795 */
    if (r.is.ret > 0 && r.is.pf >= 1.05 && r.is.opsDia >= minOpsB(g)) { const vOk = !(r.okA && r.okB && r.okC) || vecinosOk(g).ok; for (const m of motivosNoAprueba(r, vOk)) MOTIVOS[m] = (MOTIVOS[m] || 0) + 1; }   /* #613 · 🔎 */
    if (listo(r) && !mem.aprobadas.some((x) => x.k === k)) LISTOS.push({ k, g, r }); }   /* #643 · 🎟️ solo los que pasan TODO lo de antes del examen; el examen, abajo y con cupo */
  { const top = Object.entries(MOTIVOS).sort((a, b) => b[1] - a[1]).slice(0, 5); if (top.length) log("🔎 Por qué no aprueban las «casi» de esta ronda: " + top.map(([k, v]) => `${k} (${v})`).join(" · ")); }   /* #613 */
  if (hechas < cand.length) log(`⏱️ Tiempo de la ronda agotado: examinadas ${hechas} de ${cand.length} (las demás, en otra ronda)`); cand.length = hechas;
  for (const [f, v] of Object.entries(famStat)) { const top = v.sort((a, b) => b - a).slice(0, 5), m = top.reduce((a, b) => a + b, 0) / top.length; mem.pesos[f] = +Math.min(PESO_MAX, (mem.pesos[f] || 1) * 0.7 + 0.3 * Math.max(0.2, m)).toFixed(3); }   /* v1.0 · G5-1.3 · con tope: una familia no puede acaparar el laboratorio */
  { const U0 = mem.casi.sort((a, b) => notaCasi(b) - notaCasi(a)).filter((x, i, A) => A.findIndex((y) => y.n === x.n) === i);   /* #613 · 🌈 */
    mem.casi = [...variadas(U0.filter((x) => !esTr(x.g)), soloTrailing() ? 0 : CASI_CLASICO), ...variadas(U0.filter((x) => esTr(x.g)), soloTrailing() ? CASI_TR + CASI_CLASICO : CASI_TR)].sort((a, b) => notaCasi(b) - notaCasi(a)); }   /* #646 · 30 clásicos + 30 con trailing (pedido del usuario) */
  // v1.0 · #520 · 🔄 las «casi» se REEXAMINAN cada ronda con los datos de hoy. Antes guardaban para siempre la cifra del día en que se encontraron
  //   (p. ej. un método enseñaba +27 % en 6 meses cuando con los datos de hoy perdía un 24 %) y el bot elegía su modo especulativo con esas cifras viejas.
  //   Siguen en la lista solo si siguen ganando ANTES del examen oculto (lo mismo que para entrar); sus cifras de 6 meses y del examen se ponen al día.
  { const lim = LIMITE + 6 * 60e3, ok = []; let re = 0, fuera = 0;
    for (const x of mem.casi) { if (x.tb && Date.parse(x.tb) >= RONDA0) { ok.push(x); continue; }   // examinada en esta misma ronda
      if (Date.now() > lim) { ok.push(x); continue; }   // sin tiempo: se queda con su fecha vieja (el bot no usa cifras de hace más de 3 días)
      const g2 = fixG(x.g); if (!g2 || !(Array.isArray(g2.eq) ? g2.eq.every((y) => S[y.a]) : S[g2.a])) { fuera++; continue; }
      let r; try { r = evalua(g2); } catch (e) { ok.push(x); continue; } re++;
      if (!(r.is.ret > 0 && r.is.pf >= 1.05 && r.is.opsDia >= minOpsB(g2))) { fuera++; continue; }
      Object.assign(x, { g: g2, nota: r.nota, esc: r.esc, duro: r.duro, calmar: r.duro ? r.duro.calmar : null, is: { ret: r.is.ret, pf: r.is.pf, opsDia: r.is.opsDia, dd: r.is.dd, t: r.is.t, n: r.is.n }, antes: { t: +(+r.is.t || 0).toFixed(2), liston: SIN_LISTON_IS ? 0 : LIS.is, estable: !!r.okBis, listo: listo(r) }, a: r.a, b: r.b, t: r.t, o: r.o, tb: new Date().toISOString() }); if (listo(r)) EXRE.set(x, motivosNoAprueba(r).slice(0, 3).join(" · "));   /* #782 · por qué no aprueba con los datos de hoy (solo se enseña) */ if (listo(r) && (!x.exT || soloParecido(x))) { const kq = hs(clave(g2)); if (!mem.aprobadas.some((y) => y.k === kq)) LISTOS.push({ k: kq, g: g2, r }); }   /* #783 · 🎓 el que no estaba listo y ahora sí también hace el examen de siempre, UNA sola vez: repetirlo cada ronda sería comprar más billetes */ ok.push(x); }
    mem.casi = ordenEstable(ok.sort((a, b) => notaCasi(b) - notaCasi(a)), CASI_IDX0, 1.2, notaCasi, (x) => (probadoVivo(x) ? 0 : 1));   /* #686 · candidatos también sin baile; los que ganan en su cartera ficticia, arriba */ log(`🔄 «Casi» reexaminadas con los datos de hoy: ${re} · salen ${fuera} (ya no ganan antes del examen)`); }
  // v1.0 · #496 · 👥 EQUIPOS: se juntan las mejores «casi» de ideas DISTINTAS. Quién entra en cada equipo se decide SOLO con lo de antes de los
  //   90 días ocultos (calidadIS) → el examen oculto no guía la búsqueda. Luego cada equipo pasa el examen completo de siempre (+ vecinos).
  const EQ_NUEVOS = [];   /* #794 */
  { const pool = [], QP = [], ideasV = new Set(); for (const x of mem.casi.slice().sort((p, q) => calidad(q) - calidad(p))) { const g = fixG(x.g); if (!g || !S[g.a] || Array.isArray(g.eq)) continue; const id = ideaDe(x); if (ideasV.has(id)) continue; ideasV.add(id); pool.push(g); QP.push(+calidad(x) || 0); }
    const FIN = LIMITE + 8 * 60e3, lados = pool.map((g) => (Date.now() > FIN ? 0 : ladoDe(opsDe(g), CORTE_OCULTO)));
    // #795 · la reserva: la de otras rondas (se vuelve a medir con los datos de hoy, siempre antes del examen) + lo de esta ronda + lo que hay en las «casi»
    const viva = (x) => { try { const g = fixG(x && x.g); if (!g || Array.isArray(g.eq) || !S[g.a] || Date.now() > FIN) return null; const o = separa(opsDe(g)).vis; return ladoDe(o, CORTE_OCULTO) === x.l && cartera(o, M, 260, CORTE_OCULTO, 5, g.sl).ret > 0 ? { ...x, g } : null; } catch (e) { return null; } };
    mem.reserva = reservaLados((Array.isArray(M0.reserva) ? M0.reserva : []).map(viva).filter(Boolean), [...LADOS_N, ...pool.map((g, i) => ({ g, l: lados[i], n: nombre(g), q: +(+QP[i]).toFixed(4) }))]); mem.ladosN = { sube: lados.filter((x) => x > 0).length, baja: lados.filter((x) => x < 0).length };
    const op = parejasOpuestas(mem.reserva.map((x) => x.g), mem.reserva.map((x) => x.l)), OP = new Set(op), eqs = [...op, ...equiposDe(pool.slice(0, 14), EQ_LISTA)]; let pe = 0, po = 0, oe = 0, mejor = null;   /* #794 */
    for (const eq of eqs) { if (Date.now() > FIN || pe >= EQ_N) break; const g = equipo(eq), k = hs(clave(g)); if (vistas.has(k)) continue; vistas.add(k); EQ_NUEVOS.push(k); pe++; if (OP.has(eq)) po++; const r = evalua(g); mem.probadas[k] = +r.nota.toFixed(3);
      if (!mejor || (r.o.n || 0) > (mejor.o.n || 0)) mejor = r;
      if (listo(r) && !mem.aprobadas.some((x) => x.k === k)) { oe++; LISTOS.push({ k, g, r }); } }
    log(`👥 Equipos de métodos: ${pe} nuevos probados (${po} de uno que sube + uno que baja; hay ${mem.reserva.filter((x) => x.l > 0).length} de subir y ${mem.reserva.filter((x) => x.l < 0).length} de bajar) · ${oe} listos para el examen${mejor ? ` · el que más opera hizo ${mejor.o.n} operaciones en el examen oculto (t ${(+mejor.o.t || 0).toFixed(2)})` : ""}`); }
  // #793 · hoy el límite es por ronda (eligeExamen); lo de abajo es el texto original.
  // #643 · 🎟️ CUPO: de los que han pasado todo lo de antes del examen, solo los 3 mejores por Calmar de la SEMANA hacen el examen oculto
  //   (cripto secretas + 90 días). El resto espera a la semana siguiente sin que nadie mire su examen. Así el examen no se «gasta» probando miles.
  const FALLA = new Map();   /* #701 · por qué no aprobó cada uno que llegó al examen (se enseña en la app) */
  const HUELLAS = new Map(), huellaK = (k, g) => { if (!HUELLAS.has(k)) HUELLAS.set(k, huellaOps(Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g))); return HUELLAS.get(k); };
  { const vis = new Set(), PODIO0 = new Set((M0.aprobadas || []).map((x) => x && x.k)); let entran = 0, esperan = 0; const EL = eligeExamen(LISTOS.filter((x) => !mem.aprobadas.some((y) => y.k === x.k)), (k) => !!(mem.cupo && mem.cupo.sem === semanaDe() && mem.cupo.ks.includes(k))), TURNO = new Set(EL.van.map((x) => x.k)), ESPERA = new Set(EL.esperan.map((x) => x.k));   /* #793 */ for (const k of EQ_NUEVOS) if (ESPERA.has(k)) delete mem.probadas[k]; else marca(VB, k);   /* #794 · un equipo que espera no se da por visto: vuelve a la cola en la ronda siguiente */ LISTOS.sort((p, q) => q.r.duro.calmar - p.r.duro.calmar || (p.k < q.k ? -1 : 1));
    for (const { k, g, r } of LISTOS) { if (vis.has(k) || mem.aprobadas.some((x) => x.k === k)) continue; vis.add(k);
      if (!TURNO.has(k) || !cupo(mem, k, semanaDe())) { esperan++; MOTIVOS["espera su turno para el examen"] = (MOTIVOS["espera su turno para el examen"] || 0) + 1; continue; }
      if (!MU) { MOTIVOS["sin datos de las criptos retiradas"] = (MOTIVOS["sin datos de las criptos retiradas"] || 0) + 1; FALLA.set(k, "aún sin examinar con las criptos retiradas"); continue; }   /* #769 · nada nuevo sin ese examen */
      if (!(r.okA && r.okB && r.okC)) { const mm = motivosNoAprueba(r); for (const m of mm) MOTIVOS[m] = (MOTIVOS[m] || 0) + 1; FALLA.set(k, mm.slice(0, 3).join(" · ") || "no aprueba"); continue; }
      { const lisAhora = SIN_FIABILIDAD ? OOS_FIJO : liston(OOS_T, (+mem.examinados || 0) + 1, OOS_T + LISTON_MARGEN_OOS); if (!((+r.o.t || 0) >= lisAhora)) { MOTIVOS["no llega a la nota del examen oculto"] = (MOTIVOS["no llega a la nota del examen oculto"] || 0) + 1; FALLA.set(k, "no llega a la nota del examen oculto"); continue; } }   /* #675 · sin cupo, el listón se calcula con los examinados HASTA ESTE (antes: con los de al empezar la ronda, y 115 se examinaron con 1,67) */
      { const vz = vecinosOk(g); if (!vz.ok) { MOTIVOS["frágil: sus vecinos no ganan"] = (MOTIVOS["frágil: sus vecinos no ganan"] || 0) + 1; FALLA.set(k, "frágil: con parámetros parecidos (sus «vecinos») no gana" + (Array.isArray(vz.res) && vz.res.length ? ` (ganan ${vz.res.filter((q) => q.ok).length} de ${vz.res.length})` : "")); continue; } }
      // #714 · 🌈 UNA variante por idea: si ya hay aprobado un método con la misma idea (otro número, filtro o trailing), no entra otro. Cien variantes de una idea son cien
      //   billetes de lotería para el mismo examen y, si acertó por suerte, llenaría el podio de lo mismo. Se han examinado todas, la mejor por Calmar va primero.
      if (soloTrailing() && mem.aprobadas.some((x) => cierraPaso(x, PODIO0, calmarNuevo(r)) && ideaDe(x) === ideaDe({ n: nombre(g) }))) { MOTIVOS["variante de una idea ya aprobada"] = (MOTIVOS["variante de una idea ya aprobada"] || 0) + 1; FALLA.set(k, "aprueba, pero ya hay en el podio otra variante de la misma idea y no gana un 20 % más"); continue; }
      if (soloTrailing()) { const hu = huellaOps(r.ops0), y = mem.aprobadas.find((x) => { if (!cierraPaso(x, PODIO0, calmarNuevo(r))) return false; const gx = fixG(x.g); return gx && solape(hu, huellaK(x.k, gx)) >= PARECIDO_MAX; }); if (y) { MOTIVOS["da casi las mismas señales que uno del podio"] = (MOTIVOS["da casi las mismas señales que uno del podio"] || 0) + 1; FALLA.set(k, "aprueba, pero da casi las mismas señales que otro que ya está en el podio y no gana un 20 % más"); continue; } }   /* #745 */
      if (soloTrailing() && esTodoTr(g)) { const pa = ganaAlAzar(g, r); if (!(pa >= AZAR_MIN)) { MOTIVOS["no gana al azar"] = (MOTIVOS["no gana al azar"] || 0) + 1; FALLA.set(k, `no gana al azar: entrando a horas cualesquiera con su mismo trailing se gana igual o más el ${Math.round((1 - pa) * 100)} % de las veces`); continue; } r.azar = pa; }
      entran++; nOk++; mem.aprobadas.push({ k, g, n: nombre(g), ...(r.azar != null ? { azar: +r.azar.toFixed(3) } : {}), ...(Array.isArray(g.eq) ? { ns: g.eq.map(nombre) } : {}), a: r.a, b: r.b, t: r.t, o: r.o, c2: r.c2, is: { ret: r.is.ret, dd: r.is.dd, pf: r.is.pf, opsDia: r.is.opsDia, t: r.is.t, n: r.is.n }, esc: r.esc, duro: r.duro, sec: r.sec, mu: muDe(r), desde: new Date().toISOString() }); }
    for (const x of mem.casi) { const gx = fixG(x.g); const kx = gx ? hs(clave(gx)) : null; if (kx && ESPERA.has(kx)) { x.examen = ESPERA_TXT; delete x.exT; } else if (kx && FALLA.has(kx)) { x.examen = FALLA.get(kx); if (soloParecido(x)) delete x.exT; else if (MU) x.exT = x.exT || new Date().toISOString(); } else x.examen = motivoExamen(x, EXRE.get(x)); if (!x.examen) delete x.examen; }   /* #701 · #782: el motivo ya no se borra en cada ronda */
    log(`🎓 Súper-examen: ${LISTOS.length} pasan todo lo de antes del examen · ${entran} aprueban el examen · ${esperan} esperan turno (como mucho ${EX_RONDA} nuevos por ronda, ${EL.van.filter((x) => Array.isArray(x.g.eq)).length} equipos en esta) · examinados esta semana ${mem.cupo ? mem.cupo.ks.length : 0} · listón t ${LIS.is} antes / ${LIS.oos} en el examen`); }
  // las aprobadas se vuelven a examinar cada ronda con los datos nuevos: si dejan de aprobar, salen del podio
  // #685 · 🧲 PODIO ESTABLE (pedido del usuario: «están continuamente cambiando»):
  //   1) margen para salir: entra con fiabilidad ≥ 1,5 en el examen, pero solo sale si baja de SALIDA_T (1,2) o deja de ganar;
  //   2) permanencia: los primeros PERMANENCIA_DIAS (7) se queda mientras siga ganando (examen, costes dobles y su cartera de 1.000 €);
  //   3) orden estable: solo adelanta a otro si su Calmar es un 20 % mejor (no por décimas).
  const SALIDA_T = 1.2, PERMANENCIA_DIAS = 7, ADELANTA = 1.2, prevIdx = new Map(mem.aprobadas.map((x, i) => [claveOE(x), i]));
  mem.aprobadas = mem.aprobadas.filter((x) => { const g2 = fixG(x.g); if (!g2 || !(Array.isArray(g2.eq) ? g2.eq.every((y) => S[y.a]) : S[g2.a])) return false; x.g = g2; if (Array.isArray(g2.eq)) { x.n = nombre(g2); x.ns = g2.eq.map(nombre); } const r = evalua(x.g); Object.assign(x, { a: r.a, b: r.b, t: r.t, o: r.o, c2: r.c2, is: { ret: r.is.ret, dd: r.is.dd, pf: r.is.pf, opsDia: r.is.opsDia, t: r.is.t, n: r.is.n }, esc: r.esc, duro: r.duro, sec: r.sec, mu: muDe(r) || (MU ? undefined : x.mu), calmar: r.duro ? (MU || !(x.mu && Number.isFinite(+x.mu.calmar)) ? r.duro.calmar : Math.min(r.duro.calmar, +x.mu.calmar)) : null, act14: Array.isArray(r.ops) ? r.ops.filter((o) => o[0] >= n - 14 * 24).length : undefined });   /* #688 · señales de entrada en los últimos 14 días (0 = el mercado de ahora no le deja operar) */
    try { const t0 = Date.parse(x.desde), i0 = T.findIndex((t) => t >= t0), dias = (Date.now() - t0) / 864e5, z = cuarZ(r.ops0, M, i0, n, x.g.sl, undefined, r.esc || 1), CQ = cuarDe(lento(x.g)), min = Math.max(CQ.n, minCuar(x.g, r.is, dias)), ddMax = ddMaxCuar(r.is);   /* #643 · 🧊 filtro 5: según su ritmo */
      x.cuar = { dias: +dias.toFixed(1), n: z.n, ret: +(+z.ret || 0).toFixed(4), pf: +(+z.pf || 0).toFixed(2), dd: +(+z.dd || 0).toFixed(4), ddMax, min, exento: exentos.includes(x.k) || provisionales.includes(x.k) || undefined, provisional: provisionales.includes(x.k) || undefined, dmin: CQ.dias, ok: cuarPasa(dias, z, min, ddMax, CQ.dias) }; } catch (e) { x.cuar = { dias: 0, n: 0, ret: 0, min: 8, ok: false }; }
    if (r.okA && r.okB && r.okC) { try { x.vec = vecinosOk(x.g); } catch (e) { x.vec = { ok: true, res: [] }; } if (!x.vec.ok) log(`  🧭 Sale del podio por la prueba de vecinos: ${x.n.slice(0, 80)}`); }
    const pasa = r.okA && r.okB && r.okC && (!x.vec || x.vec.ok); x.margen = undefined;
    const ESTRICTO = x.estricto; delete x.estricto;   /* #755 */
    if (ESTRENO || REPITE || ESTRICTO || (PARIDAD.stop && Array.isArray(x.g.eq) && !M0.equipos736)) { const pa = pasa && esTodoTr(x.g) ? ganaAlAzar(x.g, r) : null; if (pa != null) x.azar = +pa.toFixed(3); const ok = pasa && (+r.o.t || 0) >= OOS_FIJO && (pa == null || pa >= AZAR_MIN); if (!ok) log(`  ⚖️ Sale del podio con las reglas reales: ${String(x.n).slice(0, 80)} · ${[...motivosNoAprueba(r, !x.vec || x.vec.ok), ...((+r.o.t || 0) < OOS_FIJO ? ["fiabilidad " + (+r.o.t || 0).toFixed(2)] : []), ...(pa != null && pa < AZAR_MIN ? ["no gana al azar"] : [])].join(" · ")}`); return ok; }
    if (pasa) return true;
    const gana = r.o && r.o.ret > 0 && r.o.pf >= 1 && r.c2 && r.c2.ret > 0 && !(x.cuar && x.cuar.n > 0 && x.cuar.ret < 0) && !(r.mu && !(r.mu.ret > 0)) /* #769 · ni margen ni permanencia si con las retiradas pierde */, dias = (Date.now() - Date.parse(x.desde)) / 864e5;   /* #685 */
    if (gana && r.okA && r.okB && (+r.o.t || 0) >= SALIDA_T) { x.margen = "fiabilidad"; return true; }
    if (gana && Number.isFinite(dias) && dias < PERMANENCIA_DIAS) { x.margen = "permanencia"; return true; }
    log(`  ⬇️ Sale del podio: ${String(x.n).slice(0, 80)} (${!gana ? "ya no gana" : "fiabilidad < " + SALIDA_T})`); return false; }).sort((a, b) => Math.round((+b.calmar || 0) * 1000) - Math.round((+a.calmar || 0) * 1000) || Math.round(calidad(b) * 1000) - Math.round(calidad(a) * 1000));
  mem.aprobadas = ordenEstable(mem.aprobadas, prevIdx, ADELANTA, (x) => +x.calmar || 0, (x) => (probadoVivo(x) ? 0 : 1));   /* #685 · 3) · #686 probados en vivo primero */   /* #643 · 🎓 por CALMAR (rentabilidad al año ÷ peor caída, antes del examen y con su tamaño) */   /* #636 · el usuario: «el que más rentabilidad saque, sea cual sea su caída, el primero» (rentabilidad ANTES del examen oculto: el examen solo aprueba o suspende) */   /* v455 · ⚖️ por CALIDAD: ganancia al año − 0,8 × caída */   /* v365 · rentabilidad típica en los tramos → mejor en los últimos 6 meses → menos caída */
  // v2.0 · #570 · 📐 FASE 1 · ANÁLISIS CUANTITATIVO (informativo). Se analizan los mejores «casi» por su resultado ANTES del examen (nunca se elige
  //   con el examen: ni siquiera se usan los aprobados para escoger a quién analizar) y todo se mide en [260, corte). No cambia nada de lo aprobado.
  let ANALISIS = null; try { if (Date.now() < LIMITE + 20 * 60e3) ANALISIS = analisisFase1(); else log("📐 Análisis de la fase 1: sin tiempo en esta ronda"); } catch (e) { log("📐 Análisis de la fase 1 no disponible: " + String(e.message).slice(0, 80)); }
  // #743 · 🎲 la nota contra la suerte de TODO el podio (también del n.º 1 que sigue el dinero). Se calcula con los que ya han aprobado el examen, solo con datos de ANTES del examen
  let SUERTE = null; try { if (ANALISIS && ANALISIS.pruebas && Date.now() < LIMITE + 20 * 60e3) { const REG = QN.regimenes(M, U, n), VE = (mem.varS = apuntaVar(mem.varS, { t: new Date().toISOString(), n: ANALISIS.pruebas.conSharpe, v: ANALISIS.pruebas.varianzaSharpe, r: ANALISIS.pruebas.nEfectivoUsado / ANALISIS.pruebas.ideasDistintasAcumuladas }), varEstable(mem.varS, ANALISIS.pruebas.ideasDistintasAcumuladas)); if (!VE) throw new Error("aún hay pocas pruebas acumuladas: valen las notas de antes"); const nP = VE.nP, vS = topeVar(VE.varSR, (CORTE_OCULTO - 260) / 24); SUERTE = { rondas: VE.rondas, pruebas: VE.pruebas,  t: new Date().toISOString(), m: {} }; for (const x of mem.aprobadas.slice(0, 45)) { const g = fixG(x.g); if (!g) continue; const z = cartera(Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g), M, 260, CORTE_OCULTO, 5, g.sl, 1, { detalle: true, esc: x.esc || 1 }), s = QN.suerteDe({ dias: z.dias, trades: z.trades, T, reg: REG, nPruebas: nP, varSR: vS }); if (s) SUERTE.m[x.k] = s; } log(`🎲 Nota contra la suerte calculada en ${Object.keys(SUERTE.m).length} métodos aprobados (con ${nP} ideas distintas y ${VE.pruebas} pruebas de ${VE.rondas} rondas)`); } } catch (e) { log("🎲 Nota contra la suerte no disponible: " + String(e.message).slice(0, 80)); }
  // #750 · 🎲 NOTA MÍNIMA PARA EL PODIO (decisión del usuario, 24/12/2026, tras medir que con precios inventados el laboratorio aprobaba métodos falsos en 6 de 10 mercados):
  //   el que aprueba el examen pero tiene menos de un 10 % se queda EN ESPERA: se vuelve a medir en cada ronda y entra en cuanto llegue. Si nadie llega, el podio queda vacío y el bot no abre nada.
  if (soloTrailing()) { const Z = porNota(mem.aprobadas, SUERTE && SUERTE.m, M0.suerte && M0.suerte.m); mem.aprobadas = Z.dentro; mem.esperaNota = Z.espera.slice(0, 30); if (SUERTE) for (const x of [...Z.dentro, ...Z.espera]) if (!SUERTE.m[x.k] && x.notaS) SUERTE.m[x.k] = x.notaS; for (const x of [...Z.dentro, ...Z.espera]) delete x.notaS; log(`🎲 Nota mínima del ${Math.round(NOTA_MIN * 100)} %: ${Z.dentro.length} en el podio · ${Z.espera.length} aprobados en espera`); }
  // #745 · 👯 fuera los que repiten las señales de otro mejor colocado (tres equipos con la misma mitad no son tres métodos). El que sigue el dinero nunca sale por esto
  let REPES = []; if (soloTrailing()) { try { const Z = sinRepetidos(mem.aprobadas, (x) => huellaK(x.k, fixG(x.g)), [M0.primero, M0.provisional, (M0.aprobadas || [])[0] && M0.aprobadas[0].k]); mem.aprobadas = Z.L; REPES = Z.fuera.map((f) => f.x.k); for (const f of Z.fuera) log(`  👯 Sale del podio por repetido (${Math.round(f.s * 100)} % de las mismas señales): ${String(f.x.n).slice(0, 70)} ≈ ${String(f.y.n).slice(0, 70)}`); } catch (e) { log("👯 No he podido mirar los repetidos: " + String(e.message).slice(0, 80)); } }
  for (const x of mem.aprobadas) x.nota = +calidad(x).toFixed(4);
  // #732 · 🚪 los que salen del podio se guardan 40 días (una operación dura como mucho 30): el bot sigue mirando su señal de salida en lo que abrieron
  const RETIRADOS = (() => { const v = new Set(mem.aprobadas.map((x) => x.k)), hoy = Date.now(), L = [...(M0.aprobadas || []).filter((x) => x && x.k && !v.has(x.k)).map((x) => ({ k: x.k, n: x.n, g: x.g, ...(+x.esc > 0 ? { esc: +x.esc } : {}) /* #749 */, hasta: hoy + 40 * 864e5, ...(ESTRENO ? { relevo: 1 } : {}) })), ...(M0.retirados || [])], u = new Set(); return L.filter((x) => x && x.k && !v.has(x.k) && +x.hasta > hoy && !u.has(x.k) && u.add(x.k)).slice(0, 60); })();
  const provFallidos = Array.isArray(M0.provFallidos) ? M0.provFallidos.slice(-200) : [], antesF = provFallidos.length;
  const provInfo = {}, provisional = eligeProvisional(mem.aprobadas, M0.provisional, exentos, provFallidos, M0.primero == null ? null : M0.primero, provInfo);   // v1.0 · R7 · v2.0 #562 con caducidad
  if (provFallidos.length > antesF) log(`🧊 ${provFallidos.length - antesF} método(s) pierden el permiso de provisional: suspendieron su cuarentena o llevan 42 días sin pasarla`);
  function analisisFase1() { const t0 = Date.now(), i0 = 260, i1 = CORTE_OCULTO, REG = QN.regimenes(M, U, n), seed = (+env("CAZA_SEMILLA") || Math.floor(RONDA0 / 36e5)) % 100000;
    mem.ideasVistas = [...new Set([...(Array.isArray(M0.ideasVistas) ? M0.ideasVistas : []), ...FILAS.map((x) => x.idea)])].slice(-5000);
    const elegidos = [], ideasE = new Set(); for (const x of mem.casi.slice().sort((p, q) => calidad(q) - calidad(p))) { const g = fixG(x.g); if (!g || !(Array.isArray(g.eq) ? g.eq.every((y) => S[y.a]) : S[g.a])) continue; const id = ideaDe(x); if (ideasE.has(id)) continue; ideasE.add(id); elegidos.push({ x, g }); if (elegidos.length >= 10) break; }
    const opsG = (g) => (Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g)), ser = (g) => cartera(opsG(g), M, i0, i1, 5, g.sl, 1, { detalle: true });
    const varSR = SRS.length > 1 ? SRS.reduce((a, b) => a + b * b, 0) / SRS.length - (SRS.reduce((a, b) => a + b, 0) / SRS.length) ** 2 : 0;
    const R = elegidos.map(({ x, g }) => { const z = ser(g), est = QN.estadisticos(z.dias), vs = [g, ...vecinos(g)].map((v, j) => ({ id: j ? "vecino " + j : "original", dias: (j ? ser(v) : z).dias })), purga = Math.ceil(Math.max(...[g, ...(g.eq || [])].map((y) => (y.tr > 0 ? MAX_DUR : +y.h || 0))) / 24) + 1;   /* #749 · con trailing, lo máximo que puede durar */
      const comp = Array.isArray(g.eq) ? null : [["solo la señal", { ...g, b: null, f: "sin filtro" }], ["señal + confirmación", { ...g, f: "sin filtro" }], ["señal + filtro", { ...g, b: null }], ["completo", g]].filter(([, v], j, A) => j === A.length - 1 || JSON.stringify(v) !== JSON.stringify(g)).map(([que, v]) => { const c = cartera(opsG(v), M, i0, i1, 5, v.sl); return { que, ret: +c.ret.toFixed(4), pf: +(+c.pf).toFixed(2), n: c.n, tD: c.tD }; });
      const a = { n: x.n.slice(0, 160), idea: ideaDe(x), h: g.h, sl: g.sl, est, c2: { ret: +cartera(opsG(g), M, i0, i1, 5, g.sl, 2).ret.toFixed(4) }, maker: { ret: +cartera(opsG(g), M, i0, i1, 5, g.sl, HIP.CM_MAKER).ret.toFixed(4) },   /* #576 · con órdenes limitadas (solo medida) */ boot: QN.bootstrapBloques(z.dias, { seed }), azar: QN.azarEquivalente(opsG(g), M, i0, i1, { sl: g.sl, B: 200, seed }),
        wf: QN.walkForward(vs, { purga }), reg: QN.porRegimen(z.trades, REG, T), componentes: comp, series: vs.map((v) => v.dias),
        /* #573 · 2D robustez (informe) */ subperiodos: QN.subperiodos(z.dias), sensibilidad: QN.sensibilidad(QN.estadisticos(z.dias).ret, vs.slice(1).map((v) => QN.estadisticos(v.dias).ret)) };
      return a; });
    const todas = R.flatMap((a) => a.series), nEffCorr = QN.nEfectivoCorr(R.map((a) => a.series[0])), nIdeas = mem.ideasVistas.length, nEff = Math.max(1, Math.round(nIdeas * Math.min(1, nEffCorr / Math.max(1, R.length))));
    const CARTERA = (() => { try { return QN.carteraInforme(R.map((a) => ({ id: a.n.slice(0, 80), dias: a.series[0] }))); } catch (e) { return null; } })();   /* #573 · 2F (solo informe) */
    const PBO = QN.pbo(todas); for (const a of R) { a.dsr = a.est ? QN.deflatedSharpe({ sr: a.est.sharpeDia, n: a.est.dias, asim: a.est.asimetria, curt: a.est.curtosis, nPruebas: nEff, varSR }) : null; a.robustez = QN.robustez(a, PBO && PBO.pbo); delete a.series; }
    R.sort((p, q) => q.robustez.nivel - p.robustez.nivel || ((q.dsr && q.dsr.dsr) || 0) - ((p.dsr && p.dsr.dsr) || 0) || q.robustez.pasa - p.robustez.pasa);   /* primero lo que resiste a la suerte de seleccionar; nunca por rentabilidad */
    const bench = (() => { const b = M.BTC.C; const idx = U.filter((c) => M[c].C[i0] > 0 && M[c].C[i1 - 1] > 0).map((c) => M[c].C[i1 - 1] / M[c].C[i0] - 1); return { btc: +(b[i1 - 1] / b[i0] - 1).toFixed(4), indiceIgual: +(idx.reduce((p, q) => p + q, 0) / Math.max(1, idx.length)).toFixed(4) }; })();
    return { t: new Date().toISOString(), version: QN.VERSION_PROC, periodo: { desde: new Date(T[i0]).toISOString(), hasta: new Date(T[i1 - 1]).toISOString(), dias: Math.round((i1 - i0) / 24), nota: "solo datos de ANTES del examen oculto; la búsqueda ya los usó: no es una prueba independiente" },
      pruebas: { estaRonda: FILAS.length, conSharpe: SRS.length, ideasDistintasAcumuladas: nIdeas, nEfectivoCorrMuestra: nEffCorr, nEfectivoUsado: nEff, varianzaSharpe: +varSR.toExponential(3), nota: "las variantes de una misma idea no cuentan como pruebas independientes" },
      hipotesis: HIP.HIPOTESIS.map((h) => { try { const ops = h.ops({ M, U, T }), a = cartera(ops, M, i0, i1, h.plazas), b = cartera(ops, M, i0, i1, h.plazas, 0, HIP.CM_MAKER), c = cartera(ops, M, i0, i1, h.plazas, 0, 2); return { id: h.id, n: h.nombre, ops: a.n, ret: +(+a.ret).toFixed(4), t: +(+a.t).toFixed(2), conMaker: +(+b.ret).toFixed(4), costesDobles: +(+c.ret).toFixed(4) }; } catch (e) { return { id: h.id, error: String(e.message).slice(0, 60) }; } }),   /* #576 · EXPLORATORIO: antes del examen; inspiradas en pistas de estos mismos datos */
      pbo: PBO, benchmark: bench, exploratorio: QN.exploratorio(M, U, T, i0, i1, { seed }), cartera: CARTERA, metodos: R, segundos: Math.round((Date.now() - t0) / 1000) }; }
  // v2.0 · #574 · 2H · 📋 INFORME DE LA RONDA: los 15 puntos que pidió el usuario, con etiquetas. TODO con datos de ANTES del examen oculto
  //   (una prueba lo comprueba: cambiar los precios del examen no cambia el informe). Lo que depende del examen (podio, aprobados) va aparte.
  const CATS = {}; for (const x of FILAS) CATS[x.cat] = (CATS[x.cat] || 0) + 1;
  const AM = ANALISIS ? ANALISIS.metodos : [], top = AM[0];
  const INFORME = { t: new Date().toISOString(), version: "2H-15", etiquetas: "[VERIFICADO] = calculado por el motor · [EXPLORATORIO] = pista sin costes, no estrategia · [HIPÓTESIS] = pendiente de probar · [OPINIÓN IA] = regla fija del código, no un cálculo · [NO DISPONIBLE] = no se puede saber con lo que hay",
    "1_experimentos": { v: { combinaciones: FILAS.length, recetas_de_ia: FILAS.filter((x) => x.ia).length, familias: [...new Set(FILAS.map((x) => x.fam).filter(Boolean))].length }, e: "VERIFICADO" },
    "2_hipotesis_nuevas": { v: { ideas_nuevas_de_fuentes: Math.max(0, ID.length - ((M0.ideas || []).length)), recetas_de_ia: IA.length, estudios: ANALISIS ? Object.keys(ANALISIS.exploratorio || {}) : [], formales: ANALISIS ? ANALISIS.hipotesis : [] }, e: "EXPLORATORIO", nota: "una pista solo pasa a estrategia con su ficha económica (referencias/hipotesis/plantilla.md), congelada y examinada" },
    "3_duplicados_y_variantes": { v: { ya_probadas_en_memoria: totalVistasAntes(), ideas_distintas_acumuladas: ANALISIS ? ANALISIS.pruebas.ideasDistintasAcumuladas : null, pruebas_efectivas: ANALISIS ? ANALISIS.pruebas.nEfectivoUsado : null }, e: "VERIFICADO", nota: "nunca se repite una combinación; las variantes de una misma idea no cuentan como pruebas independientes" },
    "4_descartados_y_motivos": { v: { pierden_o_no_cumplen: FILAS.filter((x) => !(x.is.ret > 0)).length, motivos: CATS }, e: "VERIFICADO" },
    "5_entrenamiento": { v: { ganan_antes_del_examen: FILAS.filter((x) => x.is.ret > 0).length, con_t_suficiente: FILAS.filter((x) => (+x.is.tD || 0) >= IS_T && x.is.n >= 30).length, umbral_t: IS_T }, e: "VERIFICADO", nota: "es lo que la búsqueda ya usó: NO es una validación independiente" },
    "6_walk_forward": { v: AM.map((a) => ({ n: a.n.slice(0, 80), pliegues_positivos: a.wf && a.wf.positivos, fuera: a.wf && a.wf.fuera && a.wf.fuera.ret })), e: ANALISIS ? "VERIFICADO" : "NO DISPONIBLE", nota: "aquí, entre variantes vecinas y dentro de la búsqueda; el walk-forward del procedimiento completo (fuera de muestra de verdad) está en el registro, carpeta walkforward/" },
    "7_estadistica": { v: AM.map((a) => ({ n: a.n.slice(0, 80), dsr: a.dsr && a.dsr.dsr, pBootstrap: a.boot && a.boot.pPositiva, pAzar: a.azar && a.azar.p })), pbo: ANALISIS && ANALISIS.pbo && ANALISIS.pbo.pbo, e: ANALISIS ? "VERIFICADO" : "NO DISPONIBLE" },
    "8_regimenes": { v: AM.map((a) => ({ n: a.n.slice(0, 80), ...(a.reg ? a.reg.resumen : {}) })), e: ANALISIS ? "VERIFICADO" : "NO DISPONIBLE" },
    "9_sensibilidad": { v: AM.map((a) => ({ n: a.n.slice(0, 80), vecinos: a.sensibilidad, tercios: a.subperiodos })), e: ANALISIS ? "VERIFICADO" : "NO DISPONIBLE" },
    "10_costes_y_ejecucion": { v: { fallan_por_costes: CATS["falla por costes"] || 0, con_costes_dobles: AM.map((a) => ({ n: a.n.slice(0, 80), ret: a.c2 && a.c2.ret })), con_ordenes_limitadas: AM.map((a) => ({ n: a.n.slice(0, 80), ret: a.maker && a.maker.ret })), ganarian_con_limitadas: AM.filter((a) => a.maker && a.maker.ret > 0).length, ganan_a_mercado: AM.filter((a) => a.est && a.est.ret > 0).length, regla: "para aprobar: gana con costes dobles y entrando una hora tarde con costes dobles" }, e: "VERIFICADO" },
    "11_mejores_individuales": { v: AM.slice(0, 5).map((a) => ({ n: a.n.slice(0, 120), veredicto: a.robustez.veredicto, contraSuerte: a.robustez.contraSuerte })), e: ANALISIS ? "VERIFICADO" : "NO DISPONIBLE", nota: "ordenadas por robustez, no por rentabilidad; ninguna es «ganadora» sin el examen nuevo" },
    "12_mejores_carteras": { v: ANALISIS ? ANALISIS.cartera : null, e: ANALISIS && ANALISIS.cartera ? "VERIFICADO" : "NO DISPONIBLE", nota: "solo informe" },
    "13_riesgos_y_limitaciones": { v: ["los mercados de control son más simples que los reales", "con ventajas pequeñas el laboratorio casi no detecta nada (zona gris)", "el universo de criptos es el de hoy (sesgo de supervivencia)", "lo medido aquí usa los datos de la búsqueda: no es una prueba independiente", "ejecución simulada: el deslizamiento real puede ser peor"], e: "OPINIÓN IA" },
    "14_sobreoptimizacion": { v: { pbo: ANALISIS && ANALISIS.pbo && ANALISIS.pbo.pbo, probablemente_suerte: AM.filter((a) => a.robustez.nivel === 0).length, indicios: AM.filter((a) => a.robustez.nivel === 1).length, posible_ventaja: AM.filter((a) => a.robustez.nivel === 2).length }, e: ANALISIS ? "VERIFICADO" : "NO DISPONIBLE" },
    "15_candidatos_siguiente_fase": { v: AM.filter((a) => a.robustez.nivel >= 1).map((a) => ({ n: a.n.slice(0, 120), veredicto: a.robustez.veredicto })), e: ANALISIS ? "VERIFICADO" : "NO DISPONIBLE", nota: "con indicios o más, antes del examen. Los que se congelan para el examen nuevo salen del podio (registro inmutable, apartado de exámenes)" },
    confianza: { v: top ? ["baja: lo mejor de esta ronda se explica por haber probado muchas combinaciones", "media-baja: hay indicios, pero no resisten del todo la corrección por tantas pruebas", "media: resiste la corrección por pruebas en los datos de búsqueda; falta el examen nuevo"][top.robustez.nivel] : "sin datos", e: "OPINIÓN IA" } };
  function totalVistasAntes() { return Object.keys(mem.probadas).length; }
  const ks = Object.keys(mem.probadas); if (ks.length > 40000) for (const k of ks.slice(0, ks.length - 40000)) delete mem.probadas[k];
  const totalVistas = (M0.totalVistas || Object.keys(M0.probadas || {}).length) + cand.length;
  mem.hist.unshift({ t: new Date().toISOString(), probadas: cand.length, aprobadas: nOk, total: totalVistas }); mem.hist = mem.hist.slice(0, 120);
  // v366 · 🤖 resultados de cada receta de la IA (el ayudante los lee para aprender qué ideas funcionan)
  const iaRes = M0.ia || {}; for (const g of cand) { if (!g.ia) continue; const k = hs(clave(g)), nt = mem.probadas[k]; if (nt == null) continue; const z = (iaRes[g.ia] = iaRes[g.ia] || { n: 0, nota: 0 }); z.n++; if (nt > z.nota) z.nota = nt; }
  for (const x of mem.casi) if (x.g && x.g.ia && iaRes[x.g.ia]) { const z = iaRes[x.g.ia]; z.casi = Math.max(z.casi || 0, 1); z.mejor = z.mejor || { antes_del_examen: x.is ? +(x.is.ret * 100).toFixed(1) : null, pf: x.is ? +(+x.is.pf).toFixed(2) : null }; }   /* v465 · a la IA solo le llega lo anterior a los 90 días ocultos */
  for (const z of Object.values(iaRes)) delete z.aprobada;   // v467 · la IA NO sabe qué recetas aprobaron (el aprobado usa los 90 días ocultos)
  const iaN = cand.filter((g) => g.ia).length, iaCasi = mem.casi.filter((x) => x.g && x.g.ia).length, iaOk = mem.aprobadas.filter((x) => x.g && x.g.ia).length;
  if (IA.length) log(`🤖 IA: ${IA.length} recetas · ${iaN} combinaciones probadas en esta ronda · ${iaCasi} entre las «casi» · ${iaOk} aprobadas`);
  // #633/#653 · 💶 CARTERA FICTICIA DE 1.000 € POR MÉTODO + RELOJ PERSISTENTE DE CUARENTENA EN PRUEBAS (papelT0):
  //   antes, si un «casi» bajaba un puesto en una ronda, su t0 se borraba y volvía al día 0 cada 15 minutos. Ahora papelT0 conserva su fecha
  //   durante 90 días y guarda exactamente «dias» y «dmin» (30 rápidos / 60 lentos o trailing) para enseñarlo en la app.
  { const P0 = M0.papel && typeof M0.papel === "object" ? M0.papel : {}, T0hist = { ...(M0.papelT0 && typeof M0.papelT0 === "object" ? M0.papelT0 : {}) };
    for (const [k, v] of Object.entries(P0)) if (v && v.t0 && !T0hist[k]) T0hist[k] = v.t0;
    const P = {}, ahora = new Date().toISOString(), ahoraMs = Date.now(), papelDe = (x) => { const g = fixG(x.g); if (!g) return null;
      const t0 = reloj0(T0hist, x.k, P0[x.k] && P0[x.k].t0, ahora), dmin = cuarDe(lento(g)).dias, dias = diasT0(t0, ahoraMs);
      const i0 = T.findIndex((t) => t >= Date.parse(t0)), base = { t0, dias, dmin, eur: 1000, ret: 0, n: 0, gan: 0, per: 0, dd: 0, serie: [1000] }; if (i0 < 0 || i0 >= n - 2) return base;
      const ops = Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g), z = cartera(ops, M, i0, n - 1, 5, g.sl, 1, { detalle: true, esc: +x.esc > 0 ? +x.esc : 1 }), serie = [1000];   /* #643 · con su tamaño */ let e = 1; for (const v of z.dias || []) { e *= 1 + v; serie.push(+(1000 * e).toFixed(2)); }
      const fin = 1000 * (1 + z.ret), k = serie[serie.length - 1] > 0 ? fin / serie[serie.length - 1] : 1; for (let q = 1; q < serie.length; q++) serie[q] = +(serie[q] * Math.pow(k, q / (serie.length - 1))).toFixed(2);   /* la gráfica acaba justo en lo que lleva */
      const tr = z.trades || [], fT = (i) => (T[i] ? new Date(T[i]).toISOString().slice(0, 13) : null), oP = tr.slice(-20).map((o) => ({ c: String(o[1]), l: o[2] > 0 ? 1 : -1, de: fT(o[0]), a: o[4] >= n - 2 ? null : fT(o[4]), r: +(+o[3]).toFixed(4) }));   /* #669 · sus operaciones (a: null = sigue abierta, valorada al último precio) */ return { ops: oP, abiertas: oP.filter((o) => !o.a).length, t0, dias, dmin, eur: +fin.toFixed(2), ret: +(+z.ret).toFixed(4), n: z.n, gan: tr.filter((o) => o[3] > 0).length, per: tr.filter((o) => o[3] <= 0).length, dd: +Math.max(Math.abs(+z.dd || 0), Math.abs(+caidaHoraria(ops, M, i0, n - 1, 5, g.sl, 1, +x.esc > 0 ? +x.esc : 1) || 0)).toFixed(4) /* #797 · hora a hora, como la cuarentena: por días salía 0,2 % donde hubo 1,8 % */, serie: serie.slice(-120) }; };
    for (const x of [...mem.aprobadas, ...(mem.esperaNota || []), ...mem.casi]) { let kk = null; try { kk = x && (x.k || (x.g ? hs(clave(x.g)) : null)); } catch (e) { kk = null; } if (!kk) continue; if (P[kk]) { x.papel = P[kk]; continue; } try { const p = papelDe({ ...x, k: kk }); if (p) { P[kk] = p; x.papel = p; } } catch (e) {   /* #637 · los «casi» no llevan «k»: se usa la clave de su receta */ log("💶 cartera ficticia: " + String(e.message).slice(0, 60)); } }
    mem.casi = mem.casi.filter((x) => !(x.papel && x.papel.eur <= 0)).sort((a, b) => (malP(a) - malP(b)) || 0);
    // conservar hasta 90 días de fechas t0 (máx. 500 claves) para que ningún candidato vuelva a día 0 si oscila alrededor del puesto 60
    mem.papelT0 = podaT0(T0hist, ahoraMs, 500);
    mem.papel = P; const L = Object.values(P), act = L.filter((p) => p.n > 0); log(`💶 Carteras ficticias de 1.000 €: ${L.length} métodos · ${act.length} ya han operado · ${act.filter((p) => p.ret > 0).length} ganan`); }
  // #735 · 🏟️ LIGA FICTICIA: todos los que han llegado a candidatos o al podio siguen con su cartera aunque salgan
  const OPSL = new Map(); let LIGA = { L: Array.isArray(M0.liga) ? M0.liga : [], res: M0.ligaRes || null }; try { const TL = Date.now() + 5 * 60e3, nv = [...mem.aprobadas.map((x) => [x, "podio"]), ...(mem.esperaNota || []).map((x) => [x, "candidato"]), ...mem.casi.map((x) => [x, "candidato"])].map(([x, de]) => { let k = null; try { k = x.k || hs(clave(x.g)); } catch (e) {} return k && x.g ? { k, n: x.n, de, x: { g: x.g, esc: +x.esc > 0 ? +x.esc : 1 }, t0: x.papel && x.papel.t0 } : null; }).filter(Boolean);
    const T0h = mem.papelT0 || {}, sal = RETIRADOS.map((x) => ({ k: x.k, n: x.n, de: "podio", x: { g: x.g, esc: +x.esc > 0 ? +x.esc : 1 }, t0: T0h[x.k] || (M0.papelT0 || {})[x.k] || new Date().toISOString() }));   /* los que acaban de salir del podio también compiten */
    const AU = [], AN = [], vio = new Map(), forense = (tr, g, L, tope) => { const fam = Array.isArray(g.eq) ? "Equipos" : String((S[g.a] || {}).fam || "otra"); for (const t of tr || []) { if (t[4] >= tope) continue; /* aún abierta */ const k = t[0] + "|" + t[1] + "|" + t[2] + "|" + t[4]; if (!vio.has(k)) vio.set(k, mira(t, M, T)); L.push({ fam, v: vio.get(k) }); } };   /* #775 · 🔬 */
    LIGA = actualizaLiga([...sal, ...(Array.isArray(M0.liga) ? M0.liga : [])], nv, (x, t0) => { const g = fixG(x.g), i0 = T.findIndex((t) => t >= t0); if (!g || i0 < 0 || i0 >= n - 2) return null; const oL = Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g), z = cartera(oL, M, i0, n - 1, 5, g.sl, 1, { detalle: true, esc: x.esc || 1 }), a0 = Math.max(260, i0 - 180 * 24), zp = i0 - a0 > 60 * 24 ? cartera(oL, M, a0, i0, 5, g.sl, 1, { detalle: true, esc: x.esc || 1 }) : null; OPSL.set(JSON.stringify(x.g), oL.filter((o) => o[0] >= i0).slice(-300).map((o) => [o[0], o[1], o[2]]));   /* #799 · para medir a los consejeros de la Escuela */ forense(z.trades, g, AU, n - 2); if (zp) forense(zp.trades, g, AN, i0 - 1);   /* #773 · 🌡️ lo que ganaba en los 6 meses de ANTES de empezar a competir, llevado a los mismos días */ return { ...(zp && zp.ret > -1 ? { pr: Math.pow(1 + zp.ret, (n - 1 - i0) / (i0 - a0)) - 1 } : {}), ret: z.ret, n: z.n, dd: z.dd, t: z.t, gan: (z.trades || []).filter((o) => o[3] > 0).length }; }, { queda: () => TL - Date.now() });
    { const a = autopsiaLiga(AU, AN); if (a) { LIGA.res.autopsia = a; log(`🔬 Autopsia de la liga: ${a.ahora.ops} operaciones cerradas = ${a.ahora.uni} distintas = ${a.ahora.casos} casos · fallan de entrada ${Math.round(a.ahora.entrada * 100)} %${a.antes ? ` (antes ${Math.round(a.antes.entrada * 100)} %)` : ""} · de salida ${Math.round(a.ahora.salida * 100)} %${a.antes ? ` (antes ${Math.round(a.antes.salida * 100)} %)` : ""}`); } }
    log(`🏟️ Liga ficticia: ${LIGA.res.n} carteras (${LIGA.res.fuera} de métodos que ya salieron) · ${LIGA.res.activas} han operado · ${LIGA.res.ganan} ganan · ${LIGA.res.despuntan} despuntan de verdad (nota ≥ ${LIGA.res.liston})`); } catch (e) { log("🏟️ liga: " + String(e.message).slice(0, 80)); }
  // #775 · 🗺️ en qué mercados gana y pierde cada método del podio. El encargo para el investigador sale solo de lo de ANTES del examen
  let ENCARGO = null; try { const P = podioDiverso(mem.aprobadas.filter((x) => esTr(x.g)), 3), B = M.BTC && M.BTC.C; P.forEach((x, j) => { const g = fixG(x.g); if (!g) return; const o = Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g), op = { detalle: true, esc: +x.esc > 0 ? +x.esc : 1 }, a = mapa(cartera(o, M, 260, CORTE_OCULTO, 5, g.sl, 1, op).trades, B, T); ponMapa(mem.aprobadas, x.k, { antes: a, hoy: mercadoEn(B, n - 1) });   /* en la lista de verdad: el podio son copias */
    if (j === 0) ENCARGO = encargo(a); }); if (ENCARGO) log(`🗺️ Encargo al investigador: ideas para mercado ${ENCARGO.reg}`); } catch (e) { log("🗺️ mapa: " + String(e.message).slice(0, 80)); }
  // #782 · ⚖️ uno contra tres, en ficticio. Si no da tiempo o algo falla, se conserva lo anterior tal cual
  let TRI = M0.trio || null; try { const TL = Date.now() + 4 * 60e3, P1 = provInfo.top || null, vis = new Set(), C = [], opsX = (x) => { const g = fixG(x.g); return g ? (Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g)) : []; }; let aTiempo = true;
    for (const [L, est] of [[mem.aprobadas, "podio"], [mem.esperaNota || [], "espera"], [mem.casi, "candidato"]]) for (const x of L) { if (Date.now() > TL) { aTiempo = false; break; } let k = null; try { k = x.k || hs(clave(x.g)); } catch (e) {} if (!k || vis.has(k) || !x.g || !esTr(x.g) || !fixG(x.g)) continue; vis.add(k); const esc = +x.esc > 0 ? +x.esc : 1, z = cartera(opsX(x), M, 260, CORTE_OCULTO, 5, 0, 1, { detalle: true, esc });   /* solo ANTES del examen */
      C.push({ k, n: x.n, x: { g: x.g, esc }, est, dias: Array.from(z.dias || []), por: est === "podio" ? "" : est === "espera" ? "aprueba el examen, pero podría ser suerte (nota por debajo del 10 %)" : x.examen || motivosDuro(x.duro).slice(0, 2).join(" · ") || (x.antes && x.antes.listo ? "espera su examen" : "no llega a lo que se pide antes del examen") }); }
    const p1 = C.find((x) => x.k === P1); for (const x of mem.aprobadas) { const y = C.find((z) => z.k === x.k); if (p1 && y && x.k !== P1) x.parec = +TRIO.parecido(p1.dias, y.dias).toFixed(2); else delete x.parec; }
    const S3 = aTiempo ? TRIO.siguiente(M0.trio, C, P1) : M0.trio; if (S3) { const i0 = T.findIndex((t) => t >= Date.parse(S3.t0)), W = { M, i0, n, cartera, caidaHoraria }, A = TRIO.mide(TRIO.opsPasos(S3.uno, S3.met, opsX, T), 5, W), B = TRIO.mide(TRIO.opsPasos(S3.pasos, S3.met, opsX, T), TRIO.PLAZAS, W), u = S3.pasos[S3.pasos.length - 1], q = (k) => C.find((x) => x.k === k);
      TRI = { ...S3, t: new Date().toISOString(), A, B, ...(aTiempo ? { ahora: (u ? u.ks : []).map((k) => { const y = q(k); return { k, n: (S3.met[k] || {}).n, est: y ? y.est : "fuera", por: y ? y.por : "ya no está en ninguna lista", ...(p1 && y && k !== P1 ? { par: +TRIO.parecido(p1.dias, y.dias).toFixed(2) } : {}) }; })} : {}) };
      if (aTiempo) { const Z = p1 ? [p1, ...C.filter((x) => x.est !== "podio")] : []; TRI.dist = TRIO.distintos(Z, P1).map(({ eq, ...x }) => x); TRI.madres = TRIO.distintos(Z, P1, { k: 60 }).filter((x) => !x.eq && x.est === "candidato").slice(0, 12).map((x) => x.k); }
      log(`⚖️ Uno contra tres (ficticio): ${TRI.ahora ? TRI.ahora.length : "?"} métodos · uno ${(A.ret * 100).toFixed(1)} % con ${A.n} op. · tres ${(B.ret * 100).toFixed(1)} % con ${B.n} op. · ${TRI.dist ? TRI.dist.length : 0} distintos sin aprobar`); } } catch (e) { log("⚖️ uno contra tres: " + String(e.message).slice(0, 80)); }
  // #796 · 🎓 LA ESCUELA: aprende de la liga (lo que ha pasado con precios nuevos) y examina a sus alumnos SOLO en el futuro. Va al final y nadie más lee «escuela»: el examen oculto del laboratorio sigue limpio
  let ESCUELA = M0.escuela || null; try { const TL = Date.now() + 8 * 60e3, idS = (x, j) => (inventada(j) ? (x.ia ? x.ia.id : x.fx.id) : null), ids = S.map(idS).filter(Boolean), jDe = (id) => S.findIndex((x, j) => idS(x, j) === id), opsG = (g) => (Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g));
    if (ids.length >= 5) { const lee = async (rama, a) => { try { const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${rama}/${a}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) }); return r.ok ? await r.json() : null; } catch (e) { return null; } }, [jI, jC, jX, jT] = await Promise.all([lee("investigador", "investigador.json"), lee("aportes", "aportes-lab.json"), lee("rapido", "experiencia.json"), lee("rapido", "rapido.json")]), RX = await import("./ia-receta.mjs");
      let jR = null; try { jR = JSON.parse((await import("node:fs")).readFileSync(process.env.ESCUELA_REAL || "/tmp/escuela-real.json", "utf8")); } catch (e) {}
      // #799 · se añaden al final de la lista, cuando el laboratorio ya ha terminado: ni la búsqueda ni el examen las ven
      const ponF = (r0) => { const r = FXM.fijaUmbral(FXM.valida(r0) || null, M, U, T, corte, (c) => !secreta(c)); if (!r) return null; const id = "fx_" + FXM.hshTxt(JSON.stringify([r.f, r.u, r.lado, r.dir])); if (jDe(id) < 0) { S.push({ fam: "🧠 Invento", p: { fx: id }, fx: { id, r, n: FXM.nombreInvento(r) }, fn: FXM.senalFormula(r, M, U, T) }); fxIdx.set(id, S.length - 1); } return id; };
      const ponIA = (r0) => { const r = RX.validaReceta(r0, FN); if (r && !iaIdx.has(r.id)) { S.push({ fam: "🤖 IA", p: { ia: r.id, n: r.nombre }, fn: RX.senalReceta(r), ia: r }); iaIdx.set(r.id, S.length - 1); } };
      // un alumno no se queda sin medir porque su idea salga de las listas del laboratorio: lleva su receta consigo
      for (const x of (M0.escuela && M0.escuela.L) || []) if (x && !x.fin && x.x && x.x.g) for (const y of Array.isArray(x.x.g.eq) ? x.x.g.eq : [x.x.g]) { try { for (const [id, r] of Object.entries(x.x.rx || {})) if (!iaIdx.has(id)) ponIA(r); for (const q of [y.fx, y.fxb]) if (q && q.r && !fxIdx.has(q.id)) ponF(q.r); } catch (e) {} }
      const CH = EF.deChat(jC), N = []; for (const r of CH.slice().sort(() => Math.random() - 0.5).slice(0, 6)) { if (Date.now() > TL - 6 * 60e3) break; try { const id = ponF(r); if (id && !ids.includes(id)) N.push(id); } catch (e) {} }   /* 6 distintas en cada ronda: calcularlas cuesta tiempo */
      const gDe = new Map(); for (const x of [...(M0.retirados || []), ...(M0.casi || []), ...LIGA.L.map((y) => ({ k: y.k, g: y.x && y.x.g })), ...mem.casi, ...(mem.esperaNota || []), ...mem.aprobadas]) { let k = null; try { k = x.k || hs(clave(x.g)); } catch (e) {} if (k && x.g) gDe.set(k, x.g); }
      const fxDe = new Map(S.filter((x) => x.fx && x.fx.r).map((x) => [EF.claveF(x.fx.r), x.fx.id])), real = EF.deReal(jR, gDe), inv = EF.deInvestigador(jI, fxDe);
      const CONS = [["exp", EF.tablaExp(jX)], ["tokio", EF.tablaTokio(jT && jT.ap)]].filter(([, t]) => t).map(([k, t]) => { const P = []; for (const x of LIGA.L) { const o = OPSL.get(JSON.stringify(x.x && x.x.g)); if (!o || !(x.dias >= 3) || !(x.op >= 3)) continue; const g = x.x.g; P.push({ id: (Array.isArray(g.eq) ? g.eq : [g]).map((y) => y.ia || (y.fx && y.fx.id)).join("&"), nota: EF.notaDe(t, o, M, T), v: Math.max(-0.02, Math.min(0.02, x.ret / x.dias)) * 30 }); } return { k, t, ...EF.confia(P) }; });
      const fu = { liga: LIGA.L.filter((x) => x.dias >= 3 && x.op >= 3).length, inv: inv.filter((x) => x.dias >= 3 && x.op >= 3).length, real: { n: real.length, op: real.reduce((a, x) => a + x.op, 0) }, chat: CH.length, ...Object.fromEntries(CONS.map((c) => [c.k, { n: c.n, r: c.r, w: c.w }])) };
      let ult = { k: null, o: null }; const cat = { A: ids, B: ["-", ...ids], F: FN, T: TRS, N }; ESCUELA = ESC.vuelta(M0.escuela, LIGA.L, cat, { rnd: Math.random,
      hace: (p) => { const a = jDe(p.A), b = p.B === "-" ? null : jDe(p.B); if (a < 0 || (b != null && b < 0)) return null; const g = marcaIA(sinEco({ a, b, f: p.F, h: 0, sl: 0, tr: p.T })), rx = {}; for (const j of [g.a, g.b]) if (j != null && S[j].ia) rx[S[j].ia.id] = S[j].ia; return { k: hs(clave(g)), n: nombre(g), x: { g, esc: 1, ...(Object.keys(rx).length ? { rx } : {}) } }; },
      nota: (m) => { const o = opsDe(m.x.g); ult = { k: m.k, o }; const z = cartera(o, M, 260, n - 1, 5, 0, 2, { detalle: true }), d = Array.from(z.dias || []), h = d.length >> 1, gana = (L) => L.reduce((e, v) => e * (1 + v), 1) > 1; return z.ret > 0 && z.n >= 40 && gana(d.slice(0, h)) && gana(d.slice(h)) ? TRIO.calmarDe(d) : null; },   /* con costes dobles y ganando en las dos mitades: igual para los que aprenden y para los del azar */
      empuja: (m) => EF.empuje(CONS.filter((c) => c.w > 0).map((c) => ({ ...c, nota: EF.notaDe(c.t, ult.k === m.k ? ult.o : opsDe(m.x.g), M, T) }))),
      mide: (x, t0) => { const g = fixG(x.g), i0 = T.findIndex((t) => t >= t0); if (!g || i0 < 0 || i0 >= n - 2) return null; const z = cartera(opsG(g), M, i0, n - 1, 5, g.sl, 1, { detalle: true, esc: x.esc || 1 }); return { ret: z.ret, n: z.n, dd: z.dd, t: z.t, gan: (z.trades || []).filter((o) => o[3] > 0).length }; },
      nombrePieza: (p) => { const [t, id] = [p[0], p.slice(2)], j = t === "A" || t === "B" ? jDe(id) : -1; return t === "F" ? id : t === "T" ? `trailing de ${id} ATR` : id === "-" ? "sin confirmación" : j < 0 ? "idea retirada" : (t === "B" ? "confirmar con " : "") + nomS(S[j]); } }, { queda: () => TL - Date.now(), liston: listonLiga, extra: [...real, ...inv], fu });
      const v = ESCUELA.L.filter((x) => !x.fin); log(`🎓 La Escuela: ${v.filter((x) => x.gr === "e").length} alumnos y ${v.filter((x) => x.gr === "a").length} al azar compitiendo · lecciones de ${ESCUELA.lec.n} métodos (${ESCUELA.lec.casos} ideas) · fuentes: liga ${fu.liga}, investigador ${fu.inv}, real ${fu.real.n} métodos, chat ${fu.chat} ideas${CONS.map((c) => ` · consejero ${c.k}: parecido ${c.r} en ${c.n} ideas, peso ${c.w}`).join("")} · veredicto: ${ESCUELA.ver}`); } } catch (e) { log("🎓 Escuela: " + String(e.message).slice(0, 80)); }
  const out = { v: 1, limpio466: 1, encargo: ENCARGO, ...(M0.sano752 ? { sano752: M0.sano752 } : {}), ...(M0.otra757 ? { otra757: M0.otra757 } : {}), ...(soloTrailing() ? { soloTr: 1 } : {}), universo: D.resumen || null,   /* #696 */ motivos: MOTIVOS, totalVistas, exentos, provisional, provFallidos, primero: provInfo.top || null, t: new Date().toISOString(), ia: iaRes, iaVista: { recetas: IA.length, probadas: iaN, casi: iaCasi, aprobadas: iaOk }, dias: Math.round(n / 24), criptos: U, ...mem, liga: LIGA.L, ligaRes: LIGA.res, ...(TRI ? { trio: TRI } : {}), ...(ESCUELA ? { escuela: ESCUELA } : {}), retirados: RETIRADOS, ...(PARIDAD.stop ? { tamVol: OBJ_VOL, equipos736: M0.equipos736 || new Date().toISOString() } : {}), ...(PARIDAD.stop || M0.paridad732 ? { paridad732: M0.paridad732 || new Date().toISOString() } : {}), ...(PARIDAD.caras || M0.filtro789 ? { filtro789: M0.filtro789 || new Date().toISOString() } : {}), ideas: ID, fuentesIdeas: globalThis.__CAZA_FUENTES || null, podio: podioDiverso(mem.aprobadas.filter((x) => !esTr(x.g)), 3), podioTr: podioDiverso(mem.aprobadas.filter((x) => esTr(x.g)), 3)   /* #636 · dos podios: clásico (cierra por reloj) y con trailing */, ideasAprobadas: resumenIdeas(mem.aprobadas), mejoresCasi: mem.casi.slice(0, 5).map((x) => ({ v: x.v, n: x.n, is: x.is, a: x.a, b: x.b, t: x.t, tb: x.tb })), pesosVista: Object.fromEntries(FAM.map((f) => [f, +peso(f).toFixed(2)])) };
  log(`🧠 Probadas ahora ${cand.length} (en total ${totalVistas}) · aprueban ${nOk} · en el podio clásico ${out.podio.length} · en el podio trailing ${out.podioTr.length} · familias con más peso: ${Object.entries(out.pesosVista).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f, w]) => f + " " + w).join(", ")}`);
  // v364/#654 · 🔔 Telegram cuando un método nuevo ENTRA en cualquiera de los dos podios (clásico o trailing)
  if (REPES.length) out.repetidos = REPES;
  try { const msgPodio = avisoEntradaPodio(M0, out); if (msgPodio) { const AV = await import("./avisos.mjs"); await AV.tg(msgPodio); } } catch (e) { log("aviso del podio no enviado"); }
  out.podio.forEach((x, i) => log(`  🏆 ${i + 1}.º ${x.cuar ? (x.cuar.provisional ? "[provisional: en uso hasta que otro pase la cuarentena] " : x.cuar.exento ? "[en uso, exento] " : x.cuar.ok ? "[listo para real] " : `[cuarentena día ${Math.floor(x.cuar.dias)} de ${+x.cuar.dmin || CUAR_DIAS}, ${x.cuar.n} op.] `) : ""}${x.n} · últimos 6 meses ${(x.b.ret * 100).toFixed(1)} % (${x.b.opsDia.toFixed(1)} op/día, caída ${(x.b.dd * 100).toFixed(1)} %) · en el podio desde ${x.desde}`));
  out.podioTr.forEach((x, i) => log(`  🐢 ${i + 1}.º ${x.cuar ? (x.cuar.ok ? "[listo para real] " : `[cuarentena día ${Math.floor(x.cuar.dias)} de ${+x.cuar.dmin || 60}, ${x.cuar.n} op.] `) : ""}${x.n} · últimos 6 meses ${(x.b.ret * 100).toFixed(1)} % (${x.b.opsDia.toFixed(1)} op/día, caída ${(x.b.dd * 100).toFixed(1)} %) · en el podio trailing desde ${x.desde}`));
  mem.casi.slice(0, 3).forEach((x) => log(`  🟡 casi: ${x.n} · historia completa ${(x.a.ret * 100).toFixed(1)} % · últimos 6 meses ${(x.b.ret * 100).toFixed(1)} % · gana en ${x.t ? Math.round(x.t.g * 100) : "?"} % de los tramos`));
  if (SUERTE) out.suerte = SUERTE; else if (M0.suerte) out.suerte = M0.suerte;   /* #743 */
  out.analisis = ANALISIS; out.informe = INFORME;   /* #570 · fase 1 (informativo) */
  Object.defineProperty(out, "__registro", { value: { t: new Date().toISOString(), id: String(mem.rondas), origen: "laboratorio", versiones: versiones({ procedimiento: QN.VERSION_PROC, datos: huellaDatos({ T, M, U }), umbrales: { OOS_N, OOS_T, IS_T, CUAR_DIAS, CUAR_PF }, semilla: +env("CAZA_SEMILLA") || Math.floor(RONDA0 / 36e5), corte: new Date(T[CORTE_OCULTO]).toISOString() }), filas: FILAS, analisis: ANALISIS, informe: INFORME }, enumerable: false });
  Object.defineProperty(out, "__vistas", { value: VB, enumerable: false }); Object.defineProperty(out, "__cache", { value: D.cache, enumerable: false });
  // v2.0 · #571 · 2A · 🎓 lo que necesita el EXAMEN NUEVO (runner/examen.mjs), que se hace DESPUÉS de guardar el laboratorio (en la entrada principal):
  //   los candidatos a congelar (los aprobados del procedimiento anterior, en el orden de su calidad ANTES del examen), cómo reconstruir una
  //   estrategia congelada y cómo medirla. Nada de lo que devuelve el examen vuelve aquí: el laboratorio no lee nunca sus resultados.
  { const huellaDe = (g) => { const parte = (y) => [nombre1(y), S[y.a] ? (S[y.a].ia ? JSON.stringify(S[y.a].ia) : String(S[y.a].fn)) : "?", y.b != null && S[y.b] ? (S[y.b].ia ? JSON.stringify(S[y.b].ia) : String(S[y.b].fn)) : "-", FILTROS[y.f] ? String(FILTROS[y.f]) : "?", y.h, y.sl].join("¦"); return EXS.sha(Array.isArray(g.eq) ? g.eq.map(parte).join("‖") : parte(g)); };
    // #712 · (auditoría externa, punto 11) huella v2: además, el trailing, el tamaño y el CÓDIGO de la salida. Las congeladas antes siguen con su huella de siempre.
    const huella2 = (g, esc) => "v2|" + EXS.sha([huellaDe(g), ...(Array.isArray(g.eq) ? g.eq : [g]).map((y) => [y.tr || 0, y.h, y.sl || 0].join(",")), "esc " + (+esc > 0 ? +esc : 1), String(salidaTr), String(atrDiario), MAX_DUR].join("¦")), esV2 = (c) => String((c && c.huella) || "").startsWith("v2|");
    const vale = (g) => !!g && (Array.isArray(g.eq) ? g.eq.length > 0 && g.eq.every((y) => S[y.a]) : !!S[g.a]), opsG = (g) => (Array.isArray(g.eq) ? opsEquipo(g) : opsDe(g));
    const hipC = HIP.HIPOTESIS.map((h) => ({ k: "hip:" + h.id, g: HIP.gDe(h), n: h.nombre, nota: 99, huella: EXS.sha(HIP.huellaFuente(h)) }));   /* #576 · preregistradas: van primero */
    const candidatos0 = mem.aprobadas.map((x) => { const g = fixG(x.g); return vale(g) ? { k: x.k, g, n: nombre(g), ns: Array.isArray(g.eq) ? g.eq.map(nombre) : undefined, nota: calidad(x), esc: +x.esc > 0 ? +x.esc : 1, huella: huella2(g, x.esc) } : null; }).filter(Boolean);
    const candidatos = [...hipC, ...candidatos0];
    const reconstruye = (c) => { if (c.g && c.g.hip) { const h = HIP.porId(c.g.hip); if (!h || h.nombre !== c.n) return null; return { huella: EXS.sha(HIP.huellaFuente(h)), ops: h.ops({ M, U, T }), sl: 0, plazas: h.plazas, esc: 1 }; }
      const g = fixG(c.g); if (!vale(g) || nombre(g) !== c.n) return null; const ap = mem.aprobadas.find((x) => x.k === c.k), esc = +c.esc > 0 ? +c.esc : ap && +ap.esc > 0 ? +ap.esc : 1; return { huella: esV2(c) ? huella2(g, esc) : huellaDe(g), ops: opsG(g), sl: g.sl || 0, esc }; };
    const medir = (R, i0, i1) => { const P = R.plazas || 5, esc = +R.esc > 0 ? +R.esc : 1, z = cartera(R.ops, M, i0, i1, P, R.sl, 1, { esc }), c2 = cartera(R.ops, M, i0, i1, P, R.sl, 2, { esc }); let dh = 0; try { dh = caidaHoraria(R.ops, M, i0, i1, P, R.sl, 1, esc) || 0; } catch (e) { dh = 1; } const zt = cartera(retrasa(R.ops), M, i0, i1, P, R.sl, 2, { esc }); return { n: z.n, ret: z.ret, pf: z.pf, t: z.t, dd: Math.max(Math.abs(+z.dd || 0), Math.abs(+dh || 0)), c2ret: c2.ret, tardeRet: zt.ret }; };
    Object.defineProperty(out, "__examen", { value: { T, candidatos, reconstruye, medir }, enumerable: false }); }
  return out;
}
async function guarda(out) {
  if (!TOKEN) { writeFileSync(ARCH, JSON.stringify(out)); console.log("Ejecución local: guardado en " + ARCH); return; }
  const pub = path.join(process.cwd(), ".pubcazalab"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, ARCH), JSON.stringify(out)); if (out.__vistas) writeFileSync(path.join(pub, VIS_ARCH), out.__vistas);
  const g = (c) => sh(`git -C "${pub}" ${c}`); g(`init -q -b ${RAMA}`); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add " + ARCH + (out.__vistas ? " " + VIS_ARCH : "")); g(`commit -q -m "laboratorio cripto ${out.t}"`);
  for (let i = 0; i < 4; i++) { try { g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git ${RAMA}`); console.log("Laboratorio de cripto guardado."); return; } catch (e) { await new Promise((r) => setTimeout(r, 4000)); } }
  throw new Error("No he podido publicar el laboratorio (4 intentos): la ejecución termina con error");   // v466 · que GitHub la marque como fallida
}
// v1.0 · 💾 caché de datos de mercado (rama pública hl-datos; solo precios y financiación): si no se puede guardar no pasa nada, la próxima ronda descarga más
export async function guardaCache(cache, log = console.log) {
  if (!cache || !cache.c || !Object.keys(cache.c).length) return false; const { gzipSync } = await import("node:zlib"), buf = gzipSync(Buffer.from(JSON.stringify(cache)), { level: 9 });
  if (!TOKEN) { writeFileSync(CACHE_ARCH, buf); return true; }
  try { const pub = path.join(process.cwd(), ".pubhldatos"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, CACHE_ARCH), buf);
    const g = (c) => sh(`git -C "${pub}" ${c}`); g(`init -q -b ${CACHE_RAMA}`); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add " + CACHE_ARCH); g(`commit -q -m "datos de mercado ${cache.t}"`);
    for (let i = 0; i < 3; i++) { try { g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git ${CACHE_RAMA}`); log(`💾 Caché de datos guardada: ${Object.keys(cache.c).length} criptos · ${(buf.length / 1e6).toFixed(1)} MB`); return true; } catch (e) { await new Promise((r) => setTimeout(r, 4000)); } }
  } catch (e) {} log("⚠️ No he podido guardar la caché de datos (la próxima ronda descargará más)"); return false; }
// v2.0 · #571 · 2A · 🎓 examen nuevo: después de guardar el laboratorio (así nada de su resultado puede entrar en caza-lab.json)
export async function rondaDeExamenes(o, { almacen, publica, log = console.log, ahora = Date.now(), aviso = null } = {}) {
  const EX = await import("./examen.mjs"), RG = await import("./registro.mjs"), A = almacen || RG.almacenGit();
  if (!A) { log("🎓 Examen nuevo: sin permiso para escribir en el registro (ejecución local); no se congela ni se examina nada"); return null; }
  if (!o || !o.__examen) { log("🎓 Examen nuevo: el laboratorio no ha preparado candidatos"); return null; }
  const r = await EX.rondaExamenes({ almacen: A, ahora, ...o.__examen, codigo: env("GITHUB_SHA"), log });
  for (const x of r.examinados) log(`🎓 Examen terminado: ${x.estado}${x.motivos.length ? " (" + x.motivos.join("; ") + ")" : ""} · ${String(x.n).slice(0, 90)}`);
  // #572 · ⭐ si una estrategia APRUEBA el examen nuevo, se avisa (es lo único que demuestra algo)
  const nuevasAp = r.examinados.filter((x) => x.estado === EX.AP);
  if (nuevasAp.length) { try { const tg = aviso || (await import("./avisos.mjs")).tg; await tg(nuevasAp.map((x) => `🎓⭐ Laboratorio de cripto: una estrategia ha APROBADO el examen nuevo (congelada hace unos 3 meses y examinada una sola vez con datos que no existían al congelarla).\n${String(x.n).slice(0, 200)}\nVa por delante del podio para el dinero real.`).join("\n\n")); } catch (e) { log("aviso del examen no enviado"); } }
  for (const x of r.congelados) log(`🧊 Congelado para su examen (${x.examen.desde.slice(0, 10)} → ${x.examen.hasta.slice(0, 10)}): ${String(x.n).slice(0, 90)}`);
  log(`🎓 Examen nuevo (${EX.PROTOCOLO}): ${r.resumen.congeladas} congeladas · ${r.resumen.abiertas} esperando su examen · ${r.resumen.examinadas} examinadas · ${r.resumen.aprobadasVigentes} con aprobación demostrada vigente${r.resumen.corruptos ? ` · ${r.resumen.corruptos} registros dañados (no cuentan)` : ""}`);
  const okP = await (publica || RG.publicaAprobaciones)({ ...r.aprobaciones, t: new Date(ahora).toISOString(), resumen: r.resumen }, { log });
  if (okP === false) throw new Error("no he podido publicar las aprobaciones (siguen valiendo las anteriores; el bot comprueba su vigencia)");   /* #578 · auditoría (hallazgo 18) */
  return r; }
if (process.argv[1] && process.argv[1].endsWith("caza-lab.mjs")) lab().then(async (o) => { if (o.soloDatos) { await guardaCache(o.__cache); try { await (await import("./avisos.mjs")).tg(`🩺 Al laboratorio le faltan criptos: tiene ${o.resumen.dentro} de ${o.resumen.total}. No toco el podio hasta que estén casi todas; mientras, voy bajando las que faltan.`); } catch (e) {} return; }
  await guarda(o); await guardaCache(o.__cache); try { const RG = await import("./registro.mjs"); await RG.guardaRegistro("laboratorio", o.__registro); } catch (e) { console.log("🗃️ registro: " + String(e.message).slice(0, 80)); }
  try { await rondaDeExamenes(o); } catch (e) { console.log("🎓 Examen nuevo: " + String(e.message).slice(0, 120)); process.exitCode = 1; } })   /* #578 · auditoría (hallazgo 18): la ronda sale como FALLIDA y el paso «🚨 Avisar por Telegram» lo avisa */.catch((e) => { console.log("Error: " + String(e.message).split("\n")[0].slice(0, 160)); process.exit(1); });
