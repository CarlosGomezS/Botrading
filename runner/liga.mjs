// ============================================================================================
// #735 · 🏟️ LIGA FICTICIA (pedido del usuario 22/12: «que todos los métodos prueben con dinero ficticio para ver si alguno despunta de verdad»)
// Todo método que llega a candidato, podio o familia que gana en su primera prueba abre una cartera de 1.000 € y sigue operando con precios nuevos AUNQUE salga de su lista.
// Antes, al salir se borraba: solo se veían los supervivientes. La fecha de inicio no se mueve nunca. Es información: no cambia el podio ni qué método sigue el dinero real,
// y nunca se enseña a las IA (copiarían el resultado).
// Con cientos de carteras alguna gana por pura suerte: «despunta» exige 60 días, 30 operaciones y una nota que sube con el número de carteras.
// ============================================================================================
export const LIGA_MAX = 260, LIGA_DIAS = 180, DESP_DIAS = 60, DESP_N = 30;
export const liston = (N) => Math.max(2, Math.sqrt(2 * Math.log(Math.max(2, N))));   // lo que se espera del mejor de N carteras si ninguna valiera nada
// prev: liga anterior [{k,n,x,t0,…}] · nuevos: [{k,n,x,de,t0?}] · mide(x, t0Ms) → {ret,n,gan,dd,t} | null · queda(): ms que quedan (si no da tiempo, conserva la cifra anterior)
export function actualizaLiga(prev, nuevos, mide, { ahora = Date.now(), queda = () => 1e9, max = LIGA_MAX } = {}) { const m = new Map(), iso = new Date(ahora).toISOString(); for (const x of Array.isArray(prev) ? prev : []) if (x && x.k && x.x && Date.parse(x.t0) > 0) m.set(x.k, { ...x, en: 0 });
  for (const y of nuevos || []) { if (!y || !y.k || !y.x) continue; const a = m.get(y.k), t0 = y.t0 && Date.parse(y.t0) > 0 ? y.t0 : iso; m.set(y.k, a ? { ...a, n: y.n || a.n, x: y.x, de: y.de || a.de, en: 1, t0: Date.parse(t0) < Date.parse(a.t0) ? t0 : a.t0 } : { k: y.k, n: y.n, x: y.x, de: y.de, t0, en: 1 }); }
  const D = (x) => (ahora - Date.parse(x.t0)) / 864e5; let L = [...m.values()].filter((x) => x.en || D(x) <= LIGA_DIAS || x.desp);
  // si no caben: primero fuera las que ya no están en ninguna lista y son más NUEVAS (nunca por ir perdiendo: eso volvería a dejar solo supervivientes)
  if (L.length > max) { L.sort((a, b) => (b.en - a.en) || Date.parse(a.t0) - Date.parse(b.t0)); L = L.slice(0, max); }
  L.sort((a, b) => (Date.parse(a.tm || 0) || 0) - (Date.parse(b.tm || 0) || 0)); let hechas = 0; for (const x of L) { x.dias = Math.floor(Math.max(0, D(x))); if (queda() < 20e3) continue; let z = null; try { z = mide(x.x, Date.parse(x.t0)); } catch (e) {} hechas++; if (z) Object.assign(x, { ret: +(+z.ret).toFixed(4), op: z.n, gan: z.gan, dd: +(+z.dd || 0).toFixed(4), t: +(+z.t || 0).toFixed(2), tm: iso }); else if (x.op == null) Object.assign(x, { ret: 0, op: 0, gan: 0, dd: 0, t: 0, tm: iso }); }
  const act = L.filter((x) => x.op > 0), lis = liston(L.length); for (const x of L) x.desp = x.dias >= DESP_DIAS && x.op >= DESP_N && x.ret > 0 && x.t >= lis ? 1 : 0; L.sort((a, b) => b.desp - a.desp || (b.ret || 0) - (a.ret || 0));
  return { L, res: { n: L.length, activas: act.length, ganan: act.filter((x) => x.ret > 0).length, fuera: L.filter((x) => !x.en).length, despuntan: L.filter((x) => x.desp).length, liston: +lis.toFixed(2), media: act.length ? +(act.reduce((a, x) => a + x.ret, 0) / act.length).toFixed(4) : 0, hechas, t: iso } }; }
