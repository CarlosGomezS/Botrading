// #763 · 🧠 RECETAS del motor rápido: el idioma en el que la IA inventa. Son datos, nunca código: unas pocas piezas permitidas, comprobadas una a una.
//   La misma receta la leen la prueba con un año de velas (runner/rapido-prueba.mjs) y el motor en directo (motor.mjs), con las mismas reglas.
//   {"e":"m"|"l","d":1|-1,"si":[["mov",15,">",2]],"h":60}  ·  e: m = a mercado, l = orden límite esperando lejos  ·  d: 1 compra, -1 vende  ·  h: minutos que se mantiene como mucho
//   Las límite llevan además: m (cada cuántos minutos se revisa), k (a cuántos movimientos normales del precio), mv (cuánto se deja alejar el precio sin moverla) y ob (dónde sale: 0 = por tiempo, 0,5 = a medio rebote, 1 = rebote entero)
export const PIEZAS = {
  mov: { w: [1, 5, 15, 60, 240], min: -12, max: 12, t: (w) => `movimiento en ${w} min` }, vol: { w: [5, 15, 60], min: 0, max: 30, t: (w) => `volumen de ${w} min (veces lo normal)` },
  comp: { w: [5, 15, 60], min: -1, max: 1, t: (w) => `fuerza compradora en ${w} min` }, btc: { w: [5, 15, 60, 240], min: -12, max: 12, t: (w) => `movimiento de Bitcoin en ${w} min` },
  rel: { w: [5, 15, 60, 240], min: -12, max: 12, t: (w) => `movimiento menos el de Bitcoin en ${w} min` }, rango: { w: [1440], min: 0, max: 1, t: () => "altura en el rango de 24 h" }, hora: { w: [0], min: 0, max: 24, t: () => "hora UTC" },
  fin: { w: [0], min: -20, max: 20, t: () => "financiación por hora (0,125 es la normal)" },
  nerv: { w: [0], min: 0, max: 8, t: () => "movimiento normal de la moneda en 1 h (%)" } };   // #781 · cuánto se mueve la moneda: menos de 0,7 tranquila · de 0,7 a 1,1 media · más de 1,1 nerviosa (tercios de los 9 primeros meses del año de velas)
export const NERV = 0.7, nervio = (sd) => sd * Math.sqrt(60) * 100;   // #766 · en pb por hora: 0,125 es la normal; alta = los largos pagan
// #766 · stop: todas las recetas llevan uno (parte de lo invertido que se arriesga por operación). Si no lo dicen, 0,08
export const STOPS = [0.02, 0.03, 0.05, 0.08, 0.12];
export const HS = [5, 15, 30, 60, 120, 240, 720], MS = [15, 60, 240];
const nn = (x, a, b, d = 2) => { const v = typeof x === "number" ? x : NaN; return Number.isFinite(v) && v >= a && v <= b ? +v.toFixed(d) : null; };
export function valida(r) { if (!r || typeof r !== "object" || Array.isArray(r) || !["m", "l"].includes(r.e) || ![1, -1].includes(r.d) || !HS.includes(r.h) || !Array.isArray(r.si) || r.si.length > 3 || (r.e === "m" && !r.si.length)) return null; const si = [];
  for (const c of r.si) { if (!Array.isArray(c) || c.length !== 4 || typeof c[0] !== "string" || !Object.hasOwn(PIEZAS, c[0]) || !(c[2] === ">" || c[2] === "<")) return null; const P = PIEZAS[c[0]], w = c[0] === "rango" ? 1440 : c[0] === "hora" || c[0] === "fin" || c[0] === "nerv" ? 0 : c[1], v = nn(c[3], P.min, P.max); if (!P.w.includes(w) || v == null) return null; si.push([c[0], w, c[2], v]); }
  si.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)); if (new Set(si.map((c) => c.slice(0, 3).join())).size !== si.length) return null; if (r.s != null && !STOPS.includes(r.s)) return null; const o = { e: r.e, d: r.d, si, h: r.h, s: r.s ?? 0.08 };
  if (r.e === "l") { const k = nn(r.k, 1, 10, 1), mv = nn(r.mv ?? 0.5, 0, 0.8); if (k == null || mv == null || !MS.includes(r.m) || ![0, 0.5, 1].includes(r.ob ?? 0)) return null; Object.assign(o, { m: r.m, k, mv, ob: r.ob ?? 0 }); } return o; }
export function clave(r) { const s = JSON.stringify(valida(r)); let h = 2166136261, g = 5381; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 16777619); g = (Math.imul(g, 33) ^ s.charCodeAt(i)) >>> 0; } return "inv" + (h >>> 0).toString(36) + (g % 46656).toString(36).padStart(3, "0"); }
const q = (x) => String(x).replace(".", ","), dura = (m) => (m >= 60 ? `${m / 60} h` : `${m} min`);
export function describe(r) { const c = r.si.map(([p, w, o, v]) => `${PIEZAS[p].t(w)} ${o === ">" ? "mayor" : "menor"} que ${q(v)}`).join(" y "); return `🧠 ${r.e === "l" ? `${r.d > 0 ? "Compra esperando abajo" : "Vende esperando arriba"} a ${q(r.k)} movimientos · revisa cada ${dura(r.m)}${r.mv ? ` y solo la mueve si se aleja un ${Math.round(r.mv * 100)} %` : ""}${r.ob ? ` · sale ${r.ob === 1 ? "al recuperar el precio" : "a medio rebote"}` : ""}` : r.d > 0 ? "Compra" : "Vende"} · hasta ${dura(r.h)} · stop ${Math.round(r.s * 100)} %${c ? ` · si ${c}` : ""}`; }
// ¿se cumplen las condiciones? «val(pieza, ventana)» da el valor de ahora; si falta un dato, no se opera
export const cumple = (r, val) => { for (const [p, w, o, v] of r.si) { const x = val(p, w); if (!(o === ">" ? x > v : x < v)) return false; } return true; };
export const distancia = (r, sd) => Math.max(0.001, r.k * sd * Math.sqrt(r.m));
