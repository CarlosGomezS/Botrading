// ============================================================================================
// #785 · 🎓 QUE LA DIRECTORA APRENDA DE VERDAD (pedido del usuario, 29/12/2026: «hazla que aprenda de verdad»). Antes su memoria era sobre todo lo que ELLA escribía: apuntó como
//   «señal potente» algo que sus propias mediciones desmentían, y volvía a pedir datos que no existen. Ahora lo que se recuerda lo escribe el CÓDIGO a partir de los números:
//   · mapa: qué piezas ha medido y probado, en qué lado y mercado, y con qué fiabilidad · plan: en qué insistir, qué dejar y qué falta por mirar
//   · veredicto: qué dicen los datos de cada ronda, diga ella lo que diga · juegos de reglas: solo se queda las suyas si con ellas saca mejores ideas
//   · lo que mide bien se convierte solo en receta y se opera
// Todo con datos de entrenamiento. No toca dinero, ni el listón, ni ve los resultados de las pruebas que hacen de juez.
// ============================================================================================
import * as F from "./formula.mjs";
export const FIRME = 2.5, MAPA_MAX = 400, JUEGO = 4, HARTO = 6;
const VOZ = { oi: /\bOI\b|inter[eé]s(?:es)? abiertos?|open interest/i, fng: /fear|greed|\bfng\b|miedo y codicia/i }, MER = ["alcista", "bajista", "lateral"];
export const NOM = { cierre: "el precio", rent: "la subida o bajada", volumen: "el volumen", vol_usd: "el volumen en $", financiacion: "la financiación", btc: "Bitcoin", hora: "la hora", atr: "la volatilidad", mecha: "dónde cierra la vela", mercado: "el mercado", amplitud: "cuántas suben", dispersion: "lo separadas que van", eth_btc: "ETH frente a BTC", fin_mercado: "la financiación media", fng: "miedo y codicia", oi: "el interés abierto", apertura: "la apertura", maximo: "los máximos", minimo: "los mínimos" };
export function series(f, S = new Set()) { if (Array.isArray(f)) { if (f[0] === "s") S.add(f[1]); else f.slice(1).forEach((x) => series(x, S)); } return S; }
export const usa = (f, V) => { const S = series(f); return (V || []).filter((x) => S.has(x)); };
// de qué va una fórmula, sin números: sus datos y las piezas de gráfica
export function pieza(f) { const S = series(f), G = new Set(); const ve = (x) => { if (Array.isArray(x) && x[0] !== "s") { if (F.OP_GRAFICA.includes(x[0]) || x[0] === "corr_btc") G.add(x[0]); x.slice(1).forEach(ve); } }; ve(f); return [...S].sort().concat([...G].sort()).join("+"); }
export const legible = (p) => String(p).split("+").map((x) => NOM[x] || x).join(" + ");
// quita de un texto suyo las frases que hablan de datos que no existen (así no se lo vuelve a proponer a sí misma)
export function sinTema(t, V) { const R = (V || []).map((x) => VOZ[x]).filter(Boolean); if (!R.length || !t) return String(t || ""); return String(t).split(/(?<=[.;!?])\s+/).filter((x) => !R.some((r) => r.test(x))).join(" ").trim(); }
export function limpiaMemoria(m, V) { if (!m || !(V || []).length) return m; const R = V.map((x) => VOZ[x]).filter(Boolean), malo = (t) => R.some((r) => r.test(String(t || ""))); return { ...m, hilo: sinTema(m.hilo, V), reglas: (m.reglas || []).filter((x) => !malo(x)), hechos: (m.hechos || []).filter((x) => !malo(x.txt)), preg: (m.preg || []).filter((x) => !malo(x.q)) }; }
// ---------- mapa: {pieza|lado|mercado: {n, s: suma de fiabilidad, x: la mejor, g: cuántas ganan de verdad}} y {pieza|lado: {n, s, x, g}} para lo operado
const suma = (O, k, v, g, mas) => { const o = O[k] || { n: 0, s: 0, x: -9, g: 0 }; O[k] = { ...(v > o.x && mas ? mas : o.f ? { f: o.f, niv: o.niv } : {}), n: o.n + 1, s: +(o.s + v).toFixed(2), x: +Math.max(o.x, v).toFixed(2), g: o.g + (g ? 1 : 0), u: 1 }; };
const recorta = (O) => { const L = Object.entries(O); return L.length <= MAPA_MAX ? O : Object.fromEntries(L.sort((a, b) => b[1].x - a[1].x || b[1].n - a[1].n).slice(0, MAPA_MAX)); };
export function apunta(m, hechos, nuevas) { const med = { ...((m.mapa && m.mapa.med) || {}) }, ope = { ...((m.mapa && m.mapa.ope) || {}) }, v = new Set();
  for (const h of hechos || []) { if (!h || !h.p || !Number.isFinite(h.fia) || v.has(h.k)) continue; v.add(h.k); const util = h.m > 0 && h.nor != null && h.m > h.nor; suma(med, `${h.p}|${h.d}|${h.me}`, util ? h.fia : Math.min(0, h.fia), h.firme, util && h.f ? { f: h.f, niv: h.niv } : null); }
  for (const x of nuevas || []) { const r = x && x.it && x.it.r; if (!r || !Number.isFinite(x.t)) continue; suma(ope, `${pieza(r.f)}|${r.dir < 0 ? -1 : 1}`, x.t, x.gana); }
  m.mapa = { med: recorta(med), ope: recorta(ope) }; return m; }
const lado = (d) => (+d < 0 ? "cortos" : "largos"), dec = (x) => (+x).toFixed(1).replace(".", ",");
// ya se ha operado muchas veces y nunca se acercó: no se gasta otra prueba
export function harta(m, r) { const o = m && m.mapa && m.mapa.ope && m.mapa.ope[`${pieza(r.f)}|${r.dir < 0 ? -1 : 1}`]; return o && o.n >= HARTO && !o.g && o.x < 0.5 ? `con ${legible(pieza(r.f))} en ${lado(r.dir)} ya has probado ${o.n} recetas y la mejor se quedó en ${dec(o.x)}: cambia de idea` : ""; }
export function plan(m, V = [], semilla = 0) { const med = (m && m.mapa && m.mapa.med) || {}, ope = (m && m.mapa && m.mapa.ope) || {}, vac = (p) => p.split("+").some((x) => V.includes(x)), par = (k) => { const [p, d, me] = k.split("|"); return { p, d: +d, me }; };
  const E = Object.entries(med).map(([k, o]) => ({ ...par(k), ...o, k })).filter((x) => !vac(x.p)), val = (x) => x.s / x.n + 1 / Math.sqrt(x.n) - (ope[`${x.p}|${x.d}`] && !ope[`${x.p}|${x.d}`].g ? 0.15 * ope[`${x.p}|${x.d}`].n : 0);
  const sigue = E.filter((x) => x.x >= 1.5).sort((a, b) => val(b) - val(a) || (a.k < b.k ? -1 : 1)).slice(0, 4);
  const deja = Object.entries(ope).map(([k, o]) => ({ ...par(k), ...o })).filter((x) => x.n >= HARTO && !x.g && x.x < 0.5).sort((a, b) => b.n - a.n).slice(0, 5);
  const libres = F.SERIES.filter((s) => !V.includes(s) && !["apertura", "maximo", "minimo", "vol_usd", "hora"].includes(s) /* la hora sola no vale como receta: solo acompañando */), todo = []; for (const s of [...libres, ...F.OP_GRAFICA.map((g) => (g === "dist_resist" ? "maximo+" : g === "dist_soporte" ? "minimo+" : "cierre+") + g)]) for (const d of [1, -1]) for (const me of MER) if (!med[`${s}|${d}|${me}`]) todo.push({ p: s, d, me });
  // reparte lo que falta: cada ronda empieza por otro sitio y no repite el mismo dato
  let z = (Math.abs(Math.round(semilla)) * 7919 + 13) % 2147483647; const falta = [], ya = new Set(); for (let i = 0; i < 400 && falta.length < 6 && todo.length; i++) { z = (z * 48271) % 2147483647; const x = todo[z % todo.length]; if (ya.has(x.p)) continue; ya.add(x.p); falta.push(x); }
  return { sigue, deja, falta, vistas: Object.keys(med).length, quedan: todo.length }; }
export function planTxt(P) { if (!P) return ""; const q = (x) => `${legible(x.p)} en ${lado(x.d)}${x.me ? `, mercado ${x.me}` : ""}`, out = [];
  if (P.sigue.length) out.push(`EN QUÉ INSISTIR (tus mediciones con más fiabilidad): ${P.sigue.map((x) => `${q(x)} (la mejor ${dec(x.x)})`).join("; ")}. Combínalas entre sí o hazlas más finas.`);
  if (P.falta.length) out.push(`LO QUE NO HAS MIRADO NUNCA (dedica al menos 3 mediciones a esto): ${P.falta.map(q).join("; ")}.`);
  if (P.deja.length) out.push(`DÉJALO YA (muchas recetas probadas y ninguna se acerca): ${P.deja.map((x) => `${q(x)} (${x.n} recetas, la mejor ${dec(x.x)})`).join("; ")}.`); return out.join("\n"); }
// ---------- 🧮 lo que el programa mide SOLO, sin gastar IA: primero zonas nunca miradas y luego combina de dos en dos lo que mejor ha salido (así cada ronda construye sobre la anterior)
export const base = (p) => { const [s, g] = String(p).split("+"); if (g) return [g, ["s", s], 168]; return ["mecha", "amplitud"].includes(s) ? ["s", s] : ["percentil", ["s", s], 168]; };
export const condicion = (f, niv) => (niv === "se cumple" ? f : niv === "muy alto" || niv === "muy bajo" ? [niv === "muy alto" ? "mayor" : "menor", f[0] === "percentil" ? f : ["percentil", f, 168], niv === "muy alto" ? 0.8 : 0.2] : null);
export function agenda(m, V = [], semilla = 0, n = 40) { const med = (m && m.mapa && m.mapa.med) || {}, L = [], v = new Set(), mete = (f, d, me, que) => { const k = JSON.stringify([f, d, me]); if (v.has(k) || usa(f, V).length || L.length >= n) return; v.add(k); L.push({ f, d, me, que }); };
  const B = Object.entries(med).map(([k, o]) => { const [p, d, me] = k.split("|"); return { p, d: +d, me, ...o }; }).filter((x) => x.f && x.x >= 1.2 && condicion(x.f, x.niv)).sort((a, b) => b.x - a.x || (a.p < b.p ? -1 : 1)).slice(0, 14);
  for (let i = 0; i < B.length && L.length < n / 2; i++) for (let j = i + 1; j < B.length && L.length < n / 2; j++) { const a = B[i], b = B[j]; if (a.d !== b.d || a.p === b.p) continue; const f = ["y", condicion(a.f, a.niv), condicion(b.f, b.niv)], me = a.me; if (F.nodos(f) > F.MAX_NODOS || med[`${pieza(f)}|${a.d}|${me}`]) continue; mete(f, a.d, me, "combina"); }
  // las que apuntan bien, con otra ventana cada vez que se vuelven a mirar (como mucho 5 veces: insistir más es buscar la suerte)
  for (const x of B) { const w = [24, 72, 336, 720][x.n - 1]; if (w && !x.p.includes("+") && Array.isArray(x.f) && x.f.length === 3 && Number.isFinite(x.f[2]) && x.f[2] !== w) mete([x.f[0], x.f[1], w], x.d, x.me, "afina"); }
  for (let i = 0; i < 60 && L.length < n; i++) { const Q = plan(m, V, semilla * 61 + i).falta; if (!Q.length) break; for (const x of Q) mete(base(x.p), x.d, x.me, "nueva"); } return L; }
export const FIRME_SOLO = 3.5;   // el programa mira muchas zonas de golpe: con tantas, 2,5 sale por suerte; para darla por firme se le pide más
// ---------- veredicto: lo que dicen los números de esta ronda, sin depender de lo que ella escriba
export function veredicto(hechos, familias) { const v = new Set(), H = (hechos || []).filter((x) => x && x.txt && !v.has(x.k) && v.add(x.k)), f = H.filter((x) => x.firme).sort((a, b) => b.fia - a.fia), G = (familias || []).filter((x) => x && x.ok), out = [], n = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  if (f.length) out.push(`${n(f.length, "medición firme", "mediciones firmes")}: ${f.slice(0, 3).map((x) => `${x.h || x.txt}, ${lado(x.d)}${x.me && x.me !== "todos" ? ` con el mercado ${x.me}` : ""}: mejor con «${x.niv}» (${dec(x.m)} % por operación; lo normal, ${dec(x.nor)} %)`).join("; ")}.`);
  else if (H.length) { const b = H.slice().sort((x, y) => (y.fia ?? -9) - (x.fia ?? -9))[0]; out.push(`Ninguna de sus ${H.length} mediciones es firme${b && b.fia != null ? ` (la mejor llega a ${dec(b.fia)} de fiabilidad y hace falta 2,5)` : ""}: lo que ha visto puede ser casualidad.`); } else out.push("No ha podido medir nada esta vez.");
  if ((familias || []).length) out.push(G.length ? `Ganan ${G.length} de sus ${familias.length} familias en la primera prueba.` : `Ninguna de sus ${familias.length} familias gana.`); return { txt: out.join(" "), ok: f.length > 0 || G.length > 0 }; }
// lecciones que se guardan: solo las firmes, escritas por el código
export const lecciones = (hechos) => { const v = new Set(); return (hechos || []).filter((x) => x && x.firme && !v.has(x.k) && v.add(x.k)).sort((a, b) => b.fia - a.fia).slice(0, 3).map((x) => `Medido: ${x.txt}`.slice(0, 260)); };
// ---------- juegos de reglas: las suyas se quedan solo si con ellas sus ideas sacan mejor nota
export function juegos(m, nuevas, nota) { const L = (nuevas || []).slice(0, 8); if (!m.reglas || !m.reglas.length) { if (L.length) { m.reglas = L; m.juego = { n: 0, s: 0 }; } return m; } const j = m.juego && Number.isFinite(m.juego.n) ? { ...m.juego } : { n: 0, s: 0 }; if (Number.isFinite(nota)) { j.n++; j.s = +(j.s + nota).toFixed(3); } m.juego = j; if (j.n < JUEGO) return m;
  const a = +(j.s / j.n).toFixed(3), B = m.mejorJ; if (j.mejor && B) m.mejorJ = { ...B, nota: +((B.nota + a) / 2).toFixed(3) }; else if (!B || a > B.nota) { m.mejorJ = { reglas: m.reglas.slice(), nota: a }; m.juegosOk = (m.juegosOk || 0) + 1; } else { m.reglas = B.reglas.slice(); m.juego = { n: 0, s: 0, mejor: 1 }; m.juegosKo = (m.juegosKo || 0) + 1; return m; }   // peor: vuelve a las que mejor le han ido
  if (L.length) { m.reglas = L; m.juego = { n: 0, s: 0 }; } else m.juego = { n: 0, s: 0, mejor: 1 }; return m; }
// ---------- de una medición buena a una receta que se puede operar
export function recetaDe(h) { if (!h || !h.f || !(h.fia >= 2) || !(h.m > 0) || !(h.m > h.nor)) return null; const b = { f: h.f, dir: h.d < 0 ? -1 : 1, tr: 3, s: 0 }; return h.niv === "muy alto" ? { ...b, lado: 1, q: 4 } : h.niv === "muy bajo" ? { ...b, lado: 0, q: 3 } : h.niv === "se cumple" ? { ...b, lado: 1, q: 4, u: 0.5 } : null; }
