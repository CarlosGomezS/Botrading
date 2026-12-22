// v2.0 · #571 · FASE 2A · 🎓 EXAMEN NUEVO: CONGELACIÓN PREVIA + EXAMEN HACIA DELANTE DE UN SOLO USO
// Decisión del usuario (1A): solo una estrategia con APROBACIÓN DEMOSTRADA por este protocolo puede abrir posiciones nuevas con dinero real.
//
// Cómo funciona:
//  1) CONGELAR: el laboratorio elige unos pocos candidatos (como mucho MAX_CONGELA_SEMANA por semana) y guarda en el registro inmutable
//     (rama «registro», carpeta examenes/congelados) su definición EXACTA, su huella (definición + código de sus señales), la fecha y
//     la VENTANA DE SU EXAMEN. La ventana empieza DESPUÉS de congelar (+ EMBARGO_H): son datos que todavía no existían.
//     Por eso ni la búsqueda, ni las IAs, ni nadie ha podido verlos: no hay fuga posible.
//  2) EXAMINAR UNA SOLA VEZ: cuando la ventana ha terminado, se mide la estrategia congelada en esa ventana (y solo en ella) y el resultado
//     se guarda en examenes/resultados/<id>.json. Ese archivo no se sobrescribe nunca: si ya existe, el examen no se repite.
//     Solo se puede examinar lo que está congelado en el registro con su sello intacto.
//  3) VEREDICTO: APROBADO, SUSPENDIDO o EVIDENCIA INSUFICIENTE (pocas operaciones: ni ganadora ni perdedora). Mismos umbrales que el examen
//     anterior (nunca más laxos). Un suspendido no se vuelve a congelar nunca. Una aprobación caduca a los VIGENCIA_DIAS.
//  4) Los resultados NO vuelven a la búsqueda ni a las IAs: este módulo solo escribe en el registro y en la rama «aprobaciones», que
//     solo lee el bot real (hl-real.mjs → validaAprobaciones).
import { createHash } from "node:crypto";

export const PROTOCOLO = "2A-v2";   /* #573 · v2: + ganar entrando una hora tarde con costes dobles */
// congelados y resultados de versiones anteriores siguen valiendo como REGISTRO (no se pierden ni se repiten), pero se juzgan SIEMPRE con los
//   criterios actuales (más estrictos): un resultado antiguo sin la medida nueva no aprueba.
export const PROTOCOLOS_OK = ["2A-v1", PROTOCOLO];
export const H = 3600e3, DIA = 864e5;
export const DIAS_EXAMEN = 90, EMBARGO_H = 24, VIGENCIA_DIAS = 90, MAX_CONGELA_SEMANA = 5, ESPERA_DATOS_DIAS = 14, MAX_SIN_VEREDICTO = 2;
// mismos umbrales que el examen oculto de siempre (pf ≥ 1, caída < 30 %, costes dobles); #653 mantiene t ≥ 3 para aprobación real (no se rebaja)
export const CRITERIOS = Object.freeze({ n: 30, t: 3, pf: 1, ddMax: 0.3 });   /* #574 · 2C: t ≥ 3 mantenido en producción (#653) */
export const AP = "APROBADO", SU = "SUSPENDIDO", EI = "EVIDENCIA INSUFICIENTE", NR = "NO REPRODUCIBLE";

const ordena = (x) => (Array.isArray(x) ? x.map(ordena) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, ordena(x[k])])) : x);
export const canon = (x) => JSON.stringify(ordena(x));
export const sha = (t) => createHash("sha256").update(String(t)).digest("hex");
// el SELLO es la huella de todo el documento: si se cambia cualquier cosa (la estrategia, las fechas, el resultado), deja de cuadrar
export function sella(doc) { const { sello, ...resto } = doc; return { ...JSON.parse(canon(resto)), sello: sha(canon(resto)) }; }
export const selloOk = (doc) => { try { return !!doc && typeof doc === "object" && typeof doc.sello === "string" && sella(doc).sello === doc.sello; } catch (e) { return false; } };
export const rutaCongelado = (id) => `examenes/congelados/${id}.json`, rutaResultado = (id) => `examenes/resultados/${id}.json`;
const iso = (t) => new Date(t).toISOString();
export const semanaDe = (t) => Math.floor(t / (7 * DIA));

// 1) congelar un candidato. Su id depende de la estrategia y de la SEMANA: si el laboratorio se relanza, no se duplica.
export function congela({ k, g, n, ns, esc, huella, origen = "laboratorio", nota = null, ahora, datosHasta, codigo = "", intento = 1 }) {
  if (!k || !g || typeof g !== "object" || !n || !huella) throw new Error("candidato incompleto: no se congela");
  if (!(Number.isFinite(ahora) && Number.isFinite(datosHasta))) throw new Error("fechas no válidas: no se congela");
  if (datosHasta > ahora + H) throw new Error("hay datos con fechas futuras: no se congela nada");
  const desde = Math.ceil((Math.max(ahora, datosHasta) + EMBARGO_H * H) / H) * H, hasta = desde + DIAS_EXAMEN * DIA;
  return sella({ tipo: "congelado", protocolo: PROTOCOLO, id: sha(`${PROTOCOLO}|${k}|${semanaDe(ahora)}`).slice(0, 20), k: String(k), g, n: String(n), ns: Array.isArray(ns) ? ns.map(String) : undefined, huella: String(huella), ...(+esc > 0 ? { esc: +esc } : {}), origen,
    nota: Number.isFinite(+nota) ? +(+nota).toFixed(4) : null, t: iso(ahora), datosHasta: iso(datosHasta), examen: { desde: iso(desde), hasta: iso(hasta), dias: DIAS_EXAMEN }, criterios: { ...CRITERIOS }, intento: +intento || 1,   /* #578 · cuántas veces se ha examinado esta estrategia (se cuentan todas) */ codigo: String(codigo || "").slice(0, 40) }); }

export const congeladoOk = (c) => selloOk(c) && c.tipo === "congelado" && PROTOCOLOS_OK.includes(c.protocolo) && !!c.id && !!c.k && !!c.g && typeof c.g === "object" && !!c.n && !!c.huella && !!c.examen
  && Date.parse(c.examen.desde) > Date.parse(c.t) && Date.parse(c.examen.hasta) > Date.parse(c.examen.desde) && Date.parse(c.datosHasta) <= Date.parse(c.t) + H;

// 2) el veredicto con lo medido en la ventana del examen
export function veredicto(m) {
  if (!m || typeof m !== "object" || !(+m.n >= CRITERIOS.n)) return { estado: EI, motivos: [`solo ${Math.max(0, +(m && m.n) || 0)} operaciones en el examen; hacen falta ${CRITERIOS.n} para poder decir algo`] };
  const mot = [];
  if (!(+m.ret > 0)) mot.push("pierde en el examen"); if (!(+m.pf >= CRITERIOS.pf)) mot.push("gana menos de lo que pierde (factor de beneficio < 1)");
  if (!(+m.t >= CRITERIOS.t)) mot.push(`resultado compatible con la suerte (t ${Number.isFinite(+m.t) ? (+m.t).toFixed(2) : "?"} < ${CRITERIOS.t})`);
  if (!(Math.abs(+m.dd) < CRITERIOS.ddMax)) mot.push("caída del 30 % o más"); if (!(+m.c2ret > 0)) mot.push("pierde con costes dobles");
  if (!(+m.tardeRet > 0)) mot.push("pierde entrando una hora tarde con costes dobles");   /* #573 · 2D */
  return mot.length ? { estado: SU, motivos: mot } : { estado: AP, motivos: [] }; }

export const resultadoOk = (r, c) => selloOk(r) && r.tipo === "resultado" && PROTOCOLOS_OK.includes(r.protocolo) && !!c && r.id === c.id && r.k === c.k && r.selloCongelado === c.sello && [AP, SU, EI, NR].includes(r.estado)
  && Date.parse(r.t) >= Date.parse(c.examen.hasta);

// examina UNA estrategia congelada. T = horas de las velas (ms). medir(R, i0, i1) → { n, ret, pf, t, dd, c2ret }. reconstruye(c) → { huella, ... } o null.
export function examina(c, { ahora, T, medir, reconstruye }) {
  if (!congeladoOk(c)) return { error: "no está congelada correctamente (falta o no cuadra su sello): no se puede examinar" };
  const desde = Date.parse(c.examen.desde), hasta = Date.parse(c.examen.hasta);
  if (!(ahora >= hasta)) return { pendiente: true };
  const n = Array.isArray(T) ? T.length : 0;
  if (!n) return { pendiente: true };
  if (T[n - 1] > ahora + H) return { error: "hay datos con fechas futuras: no se examina nada" };
  const i0 = T.findIndex((t) => t >= desde), i1 = T.findIndex((t) => t >= hasta);
  const fin = (estado, motivos, extra = {}) => ({ resultado: sella({ tipo: "resultado", protocolo: PROTOCOLO, id: c.id, k: c.k, n: c.n, selloCongelado: c.sello, t: iso(ahora), examen: c.examen, estado, motivos, vigenteHasta: estado === AP ? iso(hasta + VIGENCIA_DIAS * DIA) : null, ...extra }) });
  // datos de toda la ventana: si aún faltan, se espera (sin examinar); si siguen faltando mucho después, no se puede decir nada
  const hueco = i0 < 0 || T[i0] - desde > 2 * H || i1 < 0;
  if (hueco) return ahora > hasta + ESPERA_DATOS_DIAS * DIA ? fin(EI, ["no hay datos completos de la ventana del examen"]) : { pendiente: true, motivo: "faltan datos de la ventana del examen" };
  let R = null; try { R = reconstruye(c); } catch (e) { R = null; }
  if (!R || R.huella !== c.huella) return fin(NR, ["la definición o el código de sus señales han cambiado desde que se congeló: no es la misma estrategia"]);
  let m = null; try { m = medir(R, i0, i1); } catch (e) { m = null; }
  if (!m) return fin(EI, ["no se ha podido medir"]);
  const med = { n: +m.n || 0, ret: +(+m.ret).toFixed(4), pf: +(+m.pf).toFixed(3), t: +(+m.t).toFixed(3), dd: +Math.abs(+m.dd).toFixed(4), c2ret: +(+m.c2ret).toFixed(4), tardeRet: +(+m.tardeRet).toFixed(4) }, v = veredicto(med);
  return fin(v.estado, v.motivos, { medida: med, velas: i1 - i0 }); }

// lo que el bot real puede usar: pares (congelado, resultado) sellados, del protocolo actual, APROBADOS, dentro de su vigencia
export function aprobacionesDe(congelados, resultados, ahora) { const C = new Map(congelados.filter(congeladoOk).map((c) => [c.id, c])), out = [];
  for (const r of resultados) { const c = C.get(r && r.id); if (!c || !resultadoOk(r, c) || r.estado !== AP || veredicto(r.medida).estado !== AP || !(Date.parse(r.vigenteHasta) > ahora)) continue; out.push({ congelado: c, resultado: r }); }
  return out.sort((a, b) => (+b.congelado.nota || 0) - (+a.congelado.nota || 0) || a.congelado.id.localeCompare(b.congelado.id)); }

// el BOT REAL: valida el archivo de aprobaciones. Cualquier duda (no existe, roto, sello que no cuadra, caducada, otro protocolo,
//   resultado que no cumple los criterios…) = NO hay aprobación → no se abre nada nuevo. Nunca se interpreta un error como un aprobado.
export function validaAprobaciones(j, ahora = Date.now()) {
  // #578 · auditoría #577 (hallazgo 1): «no hay aprobadas» (documento bueno, ninguna vigente) ≠ «no sé si las hay» (documento roto, de otro protocolo
  //   o con una entrada manipulada). estado: OK · SIN_APROBADAS · ERROR. Con ERROR el bot no abre nada nuevo (ni siquiera con el podio).
  if (!j || typeof j !== "object" || j.protocolo !== PROTOCOLO || !Array.isArray(j.aprobadas)) return { estado: "ERROR", lista: [], malas: 0, motivo: "el registro de aprobaciones no es válido (roto o de otro protocolo)" };
  const out = []; let malas = 0, rotas = 0;
  for (const a of j.aprobadas) { const c = a && a.congelado, r = a && a.resultado;
    if (!(congeladoOk(c) && resultadoOk(r, c))) { rotas++; malas++; continue; }   // sello o estructura que no cuadra: algo raro
    const ok = r.estado === AP && veredicto(r.medida).estado === AP && Date.parse(r.vigenteHasta) > ahora && Date.parse(r.vigenteHasta) <= Date.parse(c.examen.hasta) + VIGENCIA_DIAS * DIA;
    if (!ok) { malas++; continue; } if (out.some((x) => x.k === c.k)) continue;
    out.push({ k: c.k, g: c.g, n: c.n, ns: c.ns, ...(+c.esc > 0 ? { esc: +c.esc } : {}), demostrada: { id: c.id, examen: c.examen, vigenteHasta: r.vigenteHasta } }); }
  if (rotas) return { estado: "ERROR", lista: [], malas, motivo: `${rotas} aprobación(es) con el sello o los datos dañados` };
  return { estado: out.length ? "OK" : "SIN_APROBADAS", lista: out, malas, motivo: out.length ? "" : malas ? `${malas} aprobación(es) caducadas o que ya no cumplen los criterios` : "ninguna estrategia ha superado todavía el examen nuevo" }; }

// 3) UNA RONDA: examinar lo que toque (una sola vez) y congelar candidatos nuevos. almacen = { lista(), escribeUnaVez(ruta, doc) }.
//   candidatos = [{ k, g, n, ns, huella, nota }] ordenados de mejor a peor (solo con datos ANTERIORES a congelar).
export async function rondaExamenes({ almacen, ahora = Date.now(), T, candidatos = [], reconstruye, medir, codigo = "", log = () => {} }) {
  const res = { examinados: [], congelados: [], repetidosEvitados: 0, corruptos: 0, pendientes: 0 };
  const L = await almacen.lista(); if (!L || !L.ok) throw new Error("no he podido leer el registro de exámenes: esta ronda no examina ni congela nada");
  const C = [], idsC = new Set(); for (const c of L.congelados) { if (congeladoOk(c)) { C.push(c); idsC.add(c.id); } else res.corruptos++; }
  const conResultado = new Set(L.resultados.map((r) => r && r.id).filter(Boolean).concat(L.idsResultado || [])), R = new Map();
  for (const r of L.resultados) { const c = C.find((x) => x.id === (r && r.id)); if (c && resultadoOk(r, c)) R.set(r.id, r); else res.corruptos++; }
  // examinar: solo lo congelado (con su sello) y que aún no tenga resultado
  for (const c of C) { if (conResultado.has(c.id)) continue; const e = examina(c, { ahora, T, medir, reconstruye });
    if (e.pendiente) { res.pendientes++; continue; } if (!e.resultado) { log("🎓 " + e.error); continue; }
    const w = await almacen.escribeUnaVez(rutaResultado(c.id), e.resultado); if (!w.ok) { log("🎓 no he podido guardar un resultado de examen; se intentará en otra ronda"); continue; }
    if (w.existia) { res.repetidosEvitados++; log("🎓 ese examen ya estaba hecho: no se repite"); const r0 = w.doc; if (resultadoOk(r0, c)) R.set(c.id, r0); conResultado.add(c.id); continue; }
    R.set(c.id, e.resultado); conResultado.add(c.id); res.examinados.push({ id: c.id, n: c.n, estado: e.resultado.estado, motivos: e.resultado.motivos }); }
  // congelar: como mucho MAX_CONGELA_SEMANA por semana; nunca un suspendido; nunca dos exámenes abiertos de la misma estrategia
  if (Array.isArray(T) && T.length && T[T.length - 1] > ahora + H) log("🎓 hay datos con fechas futuras: esta ronda no congela nada");
  else { let cupo = MAX_CONGELA_SEMANA - C.filter((c) => ahora - Date.parse(c.t) < 7 * DIA).length;
    for (const x of candidatos) { if (cupo <= 0) break; const deK = C.filter((c) => c.k === String(x.k));
      if (deK.some((c) => !conResultado.has(c.id))) continue;   // ya tiene un examen abierto
      if (deK.some((c) => conResultado.has(c.id) && (!R.has(c.id) || R.get(c.id).estado === SU))) continue;   // suspendida (o resultado dañado): no se vuelve a intentar
      // #578 · auditoría #577 (hallazgo 9): cada examen es otra oportunidad de aprobar por suerte. Sin veredicto claro (EVIDENCIA INSUFICIENTE o NO
      //   REPRODUCIBLE) se permiten como mucho MAX_SIN_VEREDICTO exámenes por estrategia; renovar una aprobada sí se puede (con datos nuevos).
      if (deK.filter((c) => R.has(c.id) && [EI, NR].includes(R.get(c.id).estado)).length >= MAX_SIN_VEREDICTO) continue;
      let rec; try { rec = congela({ ...x, ahora, datosHasta: T[T.length - 1], codigo, intento: deK.length + 1 }); } catch (e) { log("🎓 " + e.message); break; }
      if (idsC.has(rec.id)) continue;
      const w = await almacen.escribeUnaVez(rutaCongelado(rec.id), rec); if (!w.ok) { log("🎓 no he podido congelar un candidato; se intentará en otra ronda"); break; }
      idsC.add(rec.id); if (w.existia) { res.repetidosEvitados++; continue; } C.push(rec); cupo--; res.congelados.push({ id: rec.id, n: rec.n, examen: rec.examen }); } }
  const aprob = aprobacionesDe(C, [...R.values()], ahora);
  res.aprobaciones = { protocolo: PROTOCOLO, aprobadas: aprob };
  res.resumen = { protocolo: PROTOCOLO, congeladas: C.length, abiertas: C.filter((c) => !conResultado.has(c.id)).length, examinadas: R.size, aprobadasVigentes: aprob.length, porEstado: [...R.values()].reduce((o, r) => ((o[r.estado] = (o[r.estado] || 0) + 1), o), {}), corruptos: res.corruptos };
  return res; }

// almacén en memoria (para las pruebas)
export function almacenMemoria(F = new Map()) { return { F, lista: async () => ({ ok: true, congelados: [...F].filter(([k]) => k.startsWith("examenes/congelados/")).map(([, v]) => JSON.parse(v)), resultados: [...F].filter(([k]) => k.startsWith("examenes/resultados/")).map(([, v]) => { try { return JSON.parse(v); } catch (e) { return null; } }) }),
  escribeUnaVez: async (ruta, doc) => { if (F.has(ruta)) { let d = null; try { d = JSON.parse(F.get(ruta)); } catch (e) {} return { ok: true, existia: true, doc: d }; } F.set(ruta, JSON.stringify(doc)); return { ok: true, existia: false }; } }; }
