// v2.0 · #573-#577 · FASE 2B · 🚶 WALK-FORWARD DEL PROCEDIMIENTO COMPLETO, en un proceso aparte (.github/workflows/walk-forward.yml)
// Pregunta: «si el laboratorio hubiera funcionado así en el pasado, lo que habría elegido ¿habría ganado DESPUÉS?»
//  · Se fijan unas FECHAS DE CORTE (cada 60 días hacia atrás desde que empieza la serie). En cada corte F se ejecuta el laboratorio REAL
//    con el reloj puesto en F: solo ve datos anteriores a F, empieza con la memoria VACÍA (nada de lo aprendido después) y sin recetas de IA
//    ni ideas de internet (son de hoy). Lo que elige (sus aprobados y sus mejores «casi») se guarda en el registro inmutable.
//  · En el corte siguiente se mide lo elegido en F con los datos de [F + PURGA, F siguiente): 168 h (la operación más larga) + 1 día de
//    separación, para que ninguna operación del periodo de búsqueda se cuele en la medida.
//  · UNA VENTANA POR EJECUCIÓN (cada una es una ronda entera del laboratorio). Solo informa: no aprueba ni toca dinero real.
import * as EX from "./examen.mjs";
export const PASO_DIAS = 60, CORTES = 5, PURGA_H = 720 + 24 /* #749 · lo máximo que dura una operación con trailing, más un día */, H = 3600e3, DIA = 864e5;
export const SERIE_RUTA = (id) => `walkforward/${id}/serie.json`, CORTE_RUTA = (id, k) => `walkforward/${id}/corte-${k}.json`, MEDIDA_RUTA = (id, k) => `walkforward/${id}/medida-${k}.json`;
// los cortes de una serie nueva: el último es «hoy» (solo mide), y los anteriores, cada PASO_DIAS hacia atrás
export function cortesDe(ahora, n = CORTES, paso = PASO_DIAS) { const hoy = Math.floor(ahora / DIA) * DIA; return Array.from({ length: n }, (_, k) => new Date(hoy - (n - 1 - k) * paso * DIA).toISOString()); }
const elige = (out) => { const ap = (out.aprobadas || []).slice(0, 3).map((x) => ({ tipo: "aprobado", k: x.k, g: x.g, n: x.n, esc: +x.esc > 0 ? +x.esc : 1 })), ca = (out.casi || []).slice(0, 3).map((x) => ({ tipo: "casi", k: "casi:" + (x.k || x.n), g: x.g, n: x.n, esc: +x.esc > 0 ? +x.esc : 1 }));
  return [...ap, ...ca].filter((x) => x.g && x.n); };
// UN PASO. almacen: { lee(ruta), escribeUnaVez(ruta, doc) }. labEn(F) → salida del laboratorio con el reloj en F (con __examen).
export async function pasoWF({ almacen, ahora = Date.now(), labEn, log = console.log, serie = null }) {
  let S = serie ? await almacen.lee(SERIE_RUTA(serie)) : null;
  if (!S) { const id = serie || new Date(ahora).toISOString().slice(0, 10); S = { tipo: "serie", id, cortes: cortesDe(ahora), purgaH: PURGA_H, pasoDias: PASO_DIAS, t: new Date(ahora).toISOString() }; const w = await almacen.escribeUnaVez(SERIE_RUTA(id), S); if (!w.ok) throw new Error("no he podido crear la serie"); if (w.existia) S = w.doc; log(`🚶 Serie nueva de walk-forward ${S.id}: cortes ${S.cortes.map((c) => c.slice(0, 10)).join(", ")}`); }
  let k = 0; for (; k < S.cortes.length; k++) if (!(await almacen.lee(CORTE_RUTA(S.id, k)))) break;
  if (k >= S.cortes.length) { log("🚶 Esta serie de walk-forward ya está completa"); return { completa: true, serie: S }; }
  const F = Date.parse(S.cortes[k]); if (F > ahora) { log("🚶 El siguiente corte aún no ha llegado"); return { espera: true, serie: S }; }
  const out = await labEn(F), E = out && out.__examen; if (!E) throw new Error("el laboratorio no ha devuelto con qué medir");
  if (E.T.length && E.T[E.T.length - 1] >= F) throw new Error("el laboratorio del corte ha visto datos posteriores al corte: no se guarda nada");
  // 1) medir lo que se eligió en el corte anterior, en [F anterior + purga, F)
  let medida = null; if (k > 0) { const prev = await almacen.lee(CORTE_RUTA(S.id, k - 1)), F0 = Date.parse(S.cortes[k - 1]), d = F0 + PURGA_H * H, i0 = E.T.findIndex((t) => t >= d), i1 = E.T.length;
    medida = { tipo: "medida", serie: S.id, corte: k - 1, desde: new Date(d).toISOString(), hasta: new Date(F).toISOString(), metodos: [] };
    for (const x of (prev && prev.elegidos) || []) { const R = E.reconstruye({ g: x.g, n: x.n, esc: x.esc, huella: x.huella }); if (!R || i0 < 0) { medida.metodos.push({ tipo: x.tipo, n: x.n, error: "no reproducible" }); continue; }
      if (x.huella && R.huella !== x.huella) { medida.metodos.push({ tipo: x.tipo, n: x.n, error: "el código de sus señales cambió entre cortes: no es la misma estrategia" }); continue; }   /* #578 · auditoría (hallazgo 17) */
      const m = E.medir(R, i0, i1); medida.metodos.push({ tipo: x.tipo, n: x.n, n_ops: m.n, ret: +(+m.ret).toFixed(4), t: +(+m.t).toFixed(2), c2ret: +(+m.c2ret).toFixed(4), tardeRet: +(+m.tardeRet).toFixed(4), dd: +(+m.dd).toFixed(4) }); }
    const w = await almacen.escribeUnaVez(MEDIDA_RUTA(S.id, k - 1), EX.sella(medida)); if (!w.ok) throw new Error("no he podido guardar la medida"); }
  // 2) lo que elige el laboratorio en este corte (el último corte es «hoy»: solo mide)
  const corte = EX.sella({ tipo: "corte", serie: S.id, k, F: S.cortes[k], ultimo: k === S.cortes.length - 1, elegidos: k === S.cortes.length - 1 ? [] : elige(out).map((x) => { let h = null; try { const R = E.reconstruye({ g: x.g, n: x.n, esc: x.esc, huella: "v2|" }); h = R ? R.huella : null; } catch (e) {} return { ...x, huella: h }; }), datosHasta: new Date(E.T[E.T.length - 1]).toISOString(), t: new Date(ahora).toISOString() });
  const w = await almacen.escribeUnaVez(CORTE_RUTA(S.id, k), corte); if (!w.ok) throw new Error("no he podido guardar el corte");
  log(`🚶 Corte ${k + 1} de ${S.cortes.length} (${S.cortes[k].slice(0, 10)}): ${corte.elegidos.length} elegidos${medida ? ` · medido el corte anterior: ${medida.metodos.map((m) => `${m.tipo} ${m.ret != null ? (m.ret * 100).toFixed(1) + " %" : m.error}`).join(", ")}` : ""}`);
  return { serie: S, k, corte, medida }; }
// resumen de una serie completa (para el informe): ¿ganó lo elegido después de elegirlo?
export function resumenWF(medidas) { const M = medidas.flatMap((m) => m.metodos.filter((x) => x.ret != null).map((x) => ({ ...x, corte: m.corte })));
  const de = (t) => { const L = M.filter((x) => x.tipo === t), pos = L.filter((x) => x.ret > 0).length, pos2 = L.filter((x) => x.c2ret > 0 && x.tardeRet > 0).length; return { n: L.length, ganan: pos, gananConCostesYRetraso: pos2, mediaRet: L.length ? +(L.reduce((a, x) => a + x.ret, 0) / L.length).toFixed(4) : null }; };
  return { cortesMedidos: medidas.length, aprobados: de("aprobado"), casi: de("casi"), nota: "fuera de muestra de verdad: lo elegido en cada corte medido en los 60 días siguientes (con purga), sin memoria del futuro" }; }

// ---------- ejecución real (workflow aparte) ----------
async function principal() {
  const RG = await import("./registro.mjs"), A = RG.almacenGit(); if (!A) throw new Error("sin permiso para escribir en el registro");
  const fetchReal = globalThis.fetch.bind(globalThis), RealDate = Date; let OFF = 0;
  // el laboratorio con el reloj puesto en F, memoria vacía, sin IA ni ideas de hoy. Solo datos de mercado (Hyperliquid, OKX y la caché).
  const labEn = async (F) => { const ahora = RealDate.now(); OFF = F - ahora; process.env.WF_DIAS = String(Math.max(200, Math.floor(540 - (ahora - F) / DIA)));
    class FDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(RealDate.now() + OFF); } static now() { return RealDate.now() + OFF; } }
    const fx = async (url, init) => { const u = String(url);
      if (/api\.hyperliquid\.xyz|okx\.com/.test(u) || /raw\.githubusercontent\.com\/[^/]+\/[^/]+\/hl-datos\//.test(u)) return fetchReal(url, init);
      if (/\/caza-lab\/|\/ia-lab\/|\/aportes\/|\/investigador\//.test(u)) return new Response("{}", { status: 404 });
      throw new Error("walk-forward: fuente no permitida (" + u.slice(0, 40) + ")"); };
    globalThis.Date = FDate; globalThis.fetch = fx; process.env.LAB_INICIAR = "1"; process.env.CAZA_SEMILLA = String(1000 + Math.floor(F / DIA) % 100000); delete process.env.TELEGRAM_TOKEN;
    try { const LAB = await import("./caza-lab.mjs"); LAB.deps.fetch = fx; return await LAB.lab(console.log); } finally { globalThis.Date = RealDate; globalThis.fetch = fetchReal; } };
  const lee = async (rel) => { const L = await A.lee(rel); return L; };
  const r = await pasoWF({ almacen: { lee, escribeUnaVez: A.escribeUnaVez }, labEn, serie: process.env.WF_SERIE || (await A.lee("walkforward/actual.json") || {}).id || null });
  if (r.serie && !(await A.lee("walkforward/actual.json"))) await A.escribeUnaVez("walkforward/actual.json", { id: r.serie.id });
  return r; }
if (process.argv[1] && process.argv[1].endsWith("walk-forward.mjs")) principal().then(() => process.exit(0)).catch((e) => { console.log("🚶 Walk-forward: " + String(e.message).slice(0, 160)); process.exit(1); });
