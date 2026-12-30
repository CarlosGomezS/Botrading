// #643 · 🎓 SÚPER-EXAMEN (decisión del usuario, 17/12/2026, con las 4 correcciones de la auditoría externa). Lo usan el laboratorio clásico
//   (caza-lab.mjs) y el investigador (investigador.mjs): mismas reglas para los dos. Todo lo que hay aquí mira SOLO el tramo de entrenamiento
//   [i0, cut): termina ANTES de los 90 días ocultos y sin las criptos secretas. El examen oculto (aparte) lo usa una sola vez.
//   Filtro 1 · 3 mercados: 3 trozos móviles iguales del entrenamiento; gana en ≥ 2 y no pierde más de un 10 % en ninguno.
//   Filtro 2 · tortura, cada una POR SEPARADO y con costes ×2: entrando 1 hora tarde · sin sus 2 mejores criptos · sin sus mejores operaciones
//     (las 2 mejores si es lento o con trailing; el 5 % mejor si es rápido) · y en los lentos ninguna operación puede dar más del 35 % del beneficio.
//   Filtro 3 · calidad: con su TAMAÑO (100, 75 o 50 % de una posición normal, el mayor que cumpla) la caída hora a hora no pasa del 30 %.
//     Ese tamaño sale del entrenamiento y se guarda con el método: examen oculto, cuarentena y dinero real usan el mismo. Orden por Calmar.
//   Filtro 4 · criptos secretas (1 de cada 4, nunca BTC ni ETH) además de los 90 días; cupo de 3 métodos por semana; listón que sube con los intentos.
//   Filtro 5 · cuarentena según su ritmo: rápidos 30 días y ≥ 25 operaciones; lentos o con trailing 60 días y ≥ 12.
import { retrasa } from "./caza-hl2.mjs";   /* #747 · la hora tarde de verdad */
export const ESCS = [1, 0.75, 0.5], DD_MAX = 0.3, F1_PIERDE = 0.2, F1_PIERDE_TR = 0.2, CONC_MAX = 1,   /* #673 · sin límite de concentración (decisión del usuario): ya está «sin sus mejores operaciones» y «sin sus 2 mejores criptos» */ VEC_MIN = 0.7, CUPO_SEMANA = Infinity;   /* #674 · sin cupo semanal (decisión del usuario): se examinan TODOS los listos; a cambio el listón del examen llega hasta base + 1 */
export const CUAR_RAPIDO = { dias: 30, n: 25 }, CUAR_LENTO = { dias: 60, n: 12 };
export const SIN_FIABILIDAD = true, OOS_FIJO = 1.5;   /* #677 · decisión del usuario: sin listón que sube con los intentos. Antes del examen, sin mínimo;
//   en el examen oculto, fiabilidad FIJA de 1,5 (con 0, en datos al azar aprobaba 5 métodos de puro azar; con 1,5, ninguno). Si gana en el examen
//   (costes, costes ×2, 1 h tarde, secretas, vecinos, ≥ 30 operaciones) entra al podio y la cuarentena en vivo hace de prueba de verdad.
//   El dinero real conserva su propio filtro (hl-real.mjs · cumpleProduccion, t ≥ 3). */
export const LISTON_MARGEN_IS = 0.7, LISTON_MARGEN_OOS = 1;   /* #674 · tope del examen oculto 1,5 → 2,5 (antes 2,0) al quitar el cupo */
// #653 · reloj de cuarentena PERSISTENTE: la fecha de entrada (t0) de un candidato se guarda aparte (papelT0) y no se borra aunque salga de la lista de 60 y vuelva a entrar
export const reloj0 = (hist, k, previo, ahoraISO) => { const t0 = hist[k] || previo || ahoraISO; hist[k] = t0; return t0; };
export const diasT0 = (t0, ahoraMs) => Math.max(0, Math.floor((ahoraMs - Date.parse(t0)) / 864e5));
export const podaT0 = (hist, ahoraMs, max = 500, dias = 90) => Object.fromEntries(Object.entries(hist).filter(([, t]) => Date.parse(t) >= ahoraMs - dias * 864e5).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1])).slice(0, max));
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// cripto secreta: fija para siempre (sale de su nombre, no de la fecha), así ninguna ronda la ve nunca antes del examen
// #713 · 🐢 SOLO TRAILING (decisión del usuario 22/12/2026): el laboratorio, el investigador y el dinero real trabajan solo con métodos que salen por trailing.
//   (SOLO_TRAILING=0 lo desactiva: lo usan las pruebas que comprueban la maquinaria de los otros tipos.)
export const soloTrailing = () => process.env.SOLO_TRAILING !== "0";
export const esTodoTr = (g) => !!g && (Array.isArray(g.eq) ? g.eq.length > 0 && g.eq.every((y) => y && +y.tr > 0) : +g.tr > 0);
export const secreta = (c) => c !== "BTC" && c !== "ETH" && fnv("cripto-secreta|" + String(c)) % 4 === 0;
export const separa = (ops) => { const vis = [], sec = []; for (const o of ops) (secreta(o[1]) ? sec : vis).push(o); return { vis, sec }; };
export const tramos3 = (i0, i1) => { const L = Math.floor((i1 - i0) / 3); return [[i0, i0 + L], [i0 + L, i0 + 2 * L], [i0 + 2 * L, i1]]; };
// #653 · listón: sube con los intentos √(2·ln N) (nunca por debajo de base), con tope por defecto coherente (OOS < 2 → +0,5 = 2,0 · IS ≥ 2 → +0,7 = 3,2)
export const liston = (base, N, tope = base + (base < 2 ? LISTON_MARGEN_OOS : LISTON_MARGEN_IS)) => +Math.min(tope, Math.max(base, Math.sqrt(2 * Math.log(Math.max(1, +N || 1))))).toFixed(3);
export const calmar = (ret, dd, dias) => { const an = Math.pow(Math.max(0.0001, 1 + (+ret || 0)), 365 / Math.max(30, +dias || 30)) - 1; return +(an / Math.max(0.05, Math.abs(+dd || 0))).toFixed(4); };
// tamaño: el mayor de 100/75/50 % con el que la caída hora a hora del entrenamiento no pasa del 30 % (null = ni con la mitad)
export function tamano(dd) { for (const e of ESCS) { const d = dd(e); if (d <= DD_MAX) return { esc: e, dd: +d.toFixed(4) }; } return { esc: null, dd: +dd(ESCS[ESCS.length - 1]).toFixed(4) }; }
// el examen duro del entrenamiento (filtros 1-3). f = { cartera, caidaHoraria }; plazas y sl como en el resto del laboratorio
// #665/#666/#667 · TODOS pueden perder hasta un 20 % en uno de los 3 trozos (decisión del usuario, 20/12/2026; antes 10 %)
export function duro(ops, M, i0, cut, { plazas = 5, sl = 0, lento = false, tr: esTrail = false, f }) {
  const C = (o, a, b, cm, esc, det) => f.cartera(o, M, a, b, plazas, sl, cm, { esc, detalle: !!det });
  const T3 = tramos3(i0, cut), tam = tamano((e) => Math.max(Math.abs(C(ops, i0, cut, 1, e).dd || 0), f.caidaHoraria(ops, M, i0, cut, plazas, sl, 1, e) || 0)), esc = tam.esc || ESCS[ESCS.length - 1];
  const f1 = T3.map(([a, b]) => +(+C(ops, a, b, 1, esc).ret).toFixed(4)), ok1 = f1.filter((r) => r > 0).length >= 2 && Math.min(...f1) > -(esTrail ? F1_PIERDE_TR : F1_PIERDE);
  const base = C(ops, i0, cut, 2, esc, true), tr = base.trades || [];
  const porC = {}; for (const t of tr) porC[t[1]] = (porC[t[1]] || 0) + t[3];
  const top2 = Object.entries(porC).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => c);
  const kOps = lento ? 2 : Math.max(1, Math.ceil(tr.length * 0.05)), mejores = new Set(tr.slice().sort((a, b) => b[3] - a[3]).slice(0, kOps).map((t) => t[0] + "|" + t[1]));
  // #653 · concentración medida sobre el beneficio BRUTO positivo (antes dividía por la suma neta ganancias−pérdidas y mataba tendencias válidas)
  const pos = tr.reduce((a, t) => a + (t[3] > 0 ? t[3] : 0), 0), conc = pos > 0 ? Math.max(0, ...tr.map((t) => t[3])) / pos : 1;
  const t2 = { base: +(+base.ret).toFixed(4), tarde: +(+C(retrasa(ops, 1), i0, cut, 2, esc).ret).toFixed(4), sinCriptos: +(+C(ops.filter((o) => !top2.includes(o[1])), i0, cut, 2, esc).ret).toFixed(4),
    sinMejores: +(+C(ops.filter((o) => !mejores.has(o[0] + "|" + o[1])), i0, cut, 2, esc).ret).toFixed(4), quitadas: kOps, conc: +conc.toFixed(3) };
  const ok2 = t2.base > 0 && t2.tarde > 0 && t2.sinCriptos > 0 && t2.sinMejores > 0 && (!lento || conc <= CONC_MAX);
  const z = C(ops, i0, cut, 1, esc), ok3 = tam.esc != null;
  return { ok: ok1 && ok2 && ok3, f1: { tramos: f1, ok: ok1 }, f2: { ...t2, ok: ok2 }, f3: { esc: tam.esc, dd: tam.dd, ok: ok3 }, esc, calmar: calmar(z.ret, tam.dd, (cut - i0) / 24), ret: +(+z.ret).toFixed(4) };
}
export const motivosDuro = (x) => !x ? [] : [[!x.f1.ok, "no gana en 2 de los 3 trozos de su historia (o pierde más de un 20 % en uno)"], [!(x.f2.tarde > 0), "no aguanta entrar 1 hora tarde"], [!(x.f2.sinCriptos > 0), "depende de sus 2 mejores criptos"],
  [!(x.f2.sinMejores > 0), "depende de sus mejores operaciones"], [!(x.f2.base > 0), "no aguanta el doble de coste"], [x.f2.conc > CONC_MAX && x.f2.ok === false && x.f2.sinMejores > 0, "una sola operación da demasiado beneficio"], [!x.f3.ok, "cae más de un 30 % incluso a media posición"]].filter((y) => y[0]).map((y) => y[1]);
// vecinos: al menos el 70 % tiene que ganar en el entrenamiento con costes ×2 (con dos vecinos, los dos)
export const vecinosDuro = (rets) => { const v = (rets || []).filter((x) => Number.isFinite(x)); return v.length > 0 && v.filter((x) => x > 0).length / v.length >= VEC_MIN; };
// examen de las criptos secretas (en el entrenamiento): si opera bastante en ellas, tiene que ganar; si casi no opera, al menos no perder
export const secretasOk = (z) => !!z && ((+z.n || 0) >= 10 ? z.ret > 0 && +z.pf >= 1 : !(z.ret < 0));
// cupo semanal: { sem, ks }. Devuelve true si este método ya tiene plaza o la consigue (y la apunta)
export function cupo(mem, k, sem) { if (!mem.cupo || mem.cupo.sem !== sem) mem.cupo = { sem, ks: [] }; if (mem.cupo.ks.includes(k)) return true; if (mem.cupo.ks.length >= CUPO_SEMANA) return false;
  mem.cupo.ks.push(k); mem.examinados = (+mem.examinados || 0) + 1; return true; }
// #793 · 🎯 EXAMINAR MENOS Y MEJOR (permiso del usuario, 29/12): cada ronda van al examen oculto como mucho EX_RONDA métodos nuevos, los de más fiabilidad (t) ANTES del examen.
//   Examinar miles a la semana dejaba pasar a muchos por suerte. El resto espera sin gastar su examen. Nunca mira r.o ni nada del examen. Los ya examinados no gastan plaza.
export const EX_RONDA = 25;   // #794 · de 12 a 25 (decisión del usuario, 29/12)
// #794 · 👥 de esas plazas, EX_EQUIPOS se guardan para equipos (los que no se usen pasan a los sueltos, y al revés): se reparten mejor los exámenes, no se hacen más
export const EX_EQUIPOS = 10;
// #800 · 🧩 de las de equipos, 4 para los que NO usan las confirmaciones del podio (pedido del usuario, 30/12: los tres del podio dependían de las mismas piezas). Mismo examen; si no hay, las usan los demás equipos
export const EX_DISTINTOS = 4;
export function eligeExamen(L, ya = () => false, max = EX_RONDA, eqs = EX_EQUIPOS, distinto = null, dif = EX_DISTINTOS) { const vis = new Set(), U = (L || []).filter((x) => x && !vis.has(x.k) && vis.add(x.k)), t = (x) => +(x.r && x.r.is && x.r.is.t) || 0, viejos = U.filter((x) => ya(x.k)), S = U.filter((x) => !ya(x.k)).sort((p, q) => t(q) - t(p) || (p.k < q.k ? -1 : 1)); const esEq = (x) => !!(x.g && Array.isArray(x.g.eq)), E1 = S.filter(esEq), D1 = distinto ? E1.filter((x) => distinto(x)).slice(0, Math.min(dif, eqs, max)) : [], van = new Set([...[...D1, ...E1.filter((x) => !D1.includes(x))].slice(0, Math.min(eqs, max)), ...S.filter((x) => !esEq(x)).slice(0, Math.max(0, max - eqs))]); for (const x of S) { if (van.size >= max) break; van.add(x); }
  return { van: [...viejos, ...S.filter((x) => van.has(x))], esperan: S.filter((x) => !van.has(x)) }; }
export const cuarDe = (lento) => (lento ? CUAR_LENTO : CUAR_RAPIDO);
