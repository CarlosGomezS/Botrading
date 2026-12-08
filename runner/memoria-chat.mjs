// v2.0 · #568 · 🧠 MEMORIA DEL CHAT «Enseña al laboratorio»
// El chat ya no empieza de cero: antes de contestar recibe el historial de experimentos (lo que se probó, hasta dónde llegó y por qué cayó)
// y, después, cada receta que propone se compara MATEMÁTICAMENTE (por código, no por IA) con todo lo ya probado:
//   · duplicado exacto (misma receta) → no se repite y se enseña su resultado
//   · misma fórmula con otros parámetros / misma forma con otros números / fórmula parecida → se marca como VARIANTE, se dice qué cambia y si
//     merece un experimento nuevo, pero NUNCA se descarta sola: va al laboratorio igualmente
// 🔒 EXAMEN OCULTO: esta memoria nunca lee ni enseña nada del examen oculto (apInfo, «casi», resultados de examen, aprobados/descartes del
//   investigador). De lo que pasó la validación solo se dice «lo que viene después es reservado»; lo que el investigador ya examinó
//   (aprobado o descartado) se dice igual para los dos casos («ya examinada, detalle reservado»), para que no se pueda deducir.
// Solo lee datos públicos del repositorio (aportes-lab.json e investigador.json). No toca dinero, pesos ni criterios de aprobación.
import * as F from "./formula.mjs";

// ---------- comparación matemática de fórmulas ----------
const esNum = (x) => typeof x === "number";
// forma: la fórmula con los números cambiados por «#» (misma idea con otros números)
export const forma = (f) => (Array.isArray(f) ? f.map(forma) : esNum(f) ? "#" : f);
// todos los subárboles de una fórmula (con los números genéricos), para medir parecido
export function subarboles(f, out = new Set()) { const g = forma(f); out.add(JSON.stringify(g)); if (Array.isArray(f)) for (const x of f.slice(1)) if (Array.isArray(x)) subarboles(x, out); return out; }
// parecido 0..1 (índice de Jaccard de los subárboles): 1 = misma forma; 0 = nada en común
export function parecido(f1, f2) { const A = subarboles(f1), B = subarboles(f2); let c = 0; for (const x of A) if (B.has(x)) c++; return c / (A.size + B.size - c || 1); }
export const UMBRAL_PARECIDA = 0.5;
const numeros = (f, o = []) => { if (Array.isArray(f)) f.slice(1).forEach((x) => numeros(x, o)); else if (esNum(f)) o.push(f); return o; };
// qué cambia una receta respecto a otra (en palabras)
export function cambios(r, ref) { const c = [];
  if (JSON.stringify(forma(r.f)) !== JSON.stringify(forma(ref.f))) c.push("la fórmula"); else if (JSON.stringify(r.f) !== JSON.stringify(ref.f)) c.push(`los números de la fórmula (${numeros(ref.f).join(", ")} → ${numeros(r.f).join(", ")})`);
  if (r.dir !== ref.dir) c.push(`la dirección (${ref.dir > 0 ? "largo" : "corto"} → ${r.dir > 0 ? "largo" : "corto"})`);
  if (r.lado !== ref.lado) c.push("el lado del umbral");
  if ((r.u ?? null) !== (ref.u ?? null) || (r.u === undefined && r.q !== ref.q)) c.push("el umbral");
  if (r.h !== ref.h) c.push(`la duración (${F.HS[ref.h]} h → ${F.HS[r.h]} h)`);
  if (r.s !== ref.s) c.push(`el stop (${F.SLS[ref.s] ? F.SLS[ref.s] * 100 + " %" : "ninguno"} → ${F.SLS[r.s] ? F.SLS[r.s] * 100 + " %" : "ninguno"})`);
  return c; }

// ---------- resultados: solo lo VERIFICADO y nunca el examen oculto ----------
const PROHIBIDO = /examen|oculto|aprob|cuarentena|suspend|\boos\b/i;
export function limpiaResultado(t) { return String(t || "").split(" · ").filter((s) => s && !PROHIBIDO.test(s)).join(" · ").slice(0, 200); }
// fase alcanzada, a partir del texto de resultados del investigador (sin pasar nunca de «pasó la validación»)
export function faseDe(res, gana) { const t = limpiaResultado(res);
  if (!t) return { fase: "sin_resultado", txt: "sin resultado todavía", cerrada: false };
  if (/^repetida/i.test(t)) return { fase: "repetida", txt: "ya estaba probada antes", cerrada: true };
  const v = t.match(/validación (-?[\d.]+) %/);
  if (v) return +v[1] > 0 ? { fase: "valida", txt: `pasó la validación (${v[1]} %); lo que viene después es reservado`, cerrada: false } : { fase: "cae_validacion", txt: `ganó en entrenamiento, pero falló en la validación (${v[1]} %)`, cerrada: true };
  if (gana) return { fase: "gana_entreno", txt: "ganó en entrenamiento; validación pendiente", cerrada: false };
  return { fase: "cae_entreno", txt: "no ganó en entrenamiento", cerrada: true }; }

// ---------- catálogo: todo lo ya probado, con su origen y su resultado verificado ----------
export function catalogo(apl, inv) { const C = [], vistas = new Set(), R = (inv && inv.apRes) || {};
  const pon = (e) => { if (!e.r || vistas.has(e.k)) return; vistas.add(e.k); C.push(e); };
  for (const x of (apl && apl.ideas) || []) { const r = x && x.r ? F.valida(x.r) : null; if (!r || !x.k) continue; const a = R[x.k], f = faseDe(a && a.res, a && a.gana);
    pon({ k: x.k, r, titulo: String(x.titulo || "").slice(0, 90), origen: "chat", t: (a && a.t) || x.t || null, res: limpiaResultado(a && a.res), ...f }); }
  for (const h of (inv && inv.hipotesis) || []) { const r = h && h.r ? F.valida(h.r) : null; if (!r) continue; const k = F.clave(r), f = faseDe(h.res, h.gana);
    pon({ k, r, titulo: String(h.idea || h.nom || "").replace(/^📥\s*/, "").slice(0, 90), origen: h.ap ? "chat" : "investigador", t: h.t || null, res: limpiaResultado(h.res), ...f }); }
  // lo que el investigador ya llevó al examen (aprobado o descartado) y su «salón»: el MISMO texto para todos → no se puede deducir el resultado del examen
  for (const x of [...((inv && inv.aprobadas) || []), ...((inv && inv.salon) || [])]) { const r = x && x.r ? F.valida(x.r) : null; if (!r) continue;
    pon({ k: F.clave(r), r, titulo: String(x.nom || F.describe(r)).slice(0, 90), origen: "investigador", t: null, res: "", fase: "reservada", txt: "ya examinada por el investigador (detalle reservado)", cerrada: true }); }
  const desc = new Set(((inv && inv.descartes) || []).map(String));
  return { C, desc }; }

// ---------- comparar una receta nueva con todo el catálogo ----------
export function compara(r0, cat, max = 3) { const r = r0 && F.valida(r0); if (!r || !cat) return [];
  const k = F.clave(r), out = [];
  if (cat.desc && cat.desc.has(k)) out.push({ tipo: "exacta", sim: 1, ref: { k, titulo: "fórmula del investigador", origen: "investigador", fase: "reservada", txt: "ya examinada por el investigador (detalle reservado)", cerrada: true } });
  for (const e of cat.C) { let tipo = null, sim = 0;
    if (e.k === k) { tipo = "exacta"; sim = 1; }
    else if (JSON.stringify(e.r.f) === JSON.stringify(r.f)) { tipo = "misma_formula"; sim = 0.95; }
    else if (JSON.stringify(forma(e.r.f)) === JSON.stringify(forma(r.f))) { tipo = "misma_forma"; sim = 0.9; }
    else { sim = parecido(r.f, e.r.f); if (sim >= UMBRAL_PARECIDA) tipo = "parecida"; }
    if (tipo && !out.some((o) => o.ref.k === e.k)) out.push({ tipo, sim: +sim.toFixed(2), ref: e, cambia: tipo === "exacta" ? [] : cambios(r, e.r) }); }
  return out.sort((a, b) => b.sim - a.sim).slice(0, max); }

// ---------- decisión: duplicados exactos no se repiten; las variantes NUNCA se descartan solas ----------
export function decide(m) { if (!m) return { accion: "nueva", txt: "No hay nada parecido en el historial: es nueva." };
  const ref = m.ref;
  if (m.tipo === "exacta") return ref.cerrada ? { accion: "no_repetir", txt: `Es exactamente la misma receta que «${ref.titulo}»: ${ref.txt}. No se vuelve a probar.` }
    : { accion: "ya_en_curso", txt: `Es exactamente la misma receta que «${ref.titulo}», que ya está en el laboratorio (${ref.txt}). No hace falta mandarla otra vez.` };
  const que = m.cambia.length ? m.cambia.join(", ") : "detalles menores";
  let merece, por;
  if (ref.fase === "valida" || ref.fase === "gana_entreno" || ref.fase === "sin_resultado") { merece = true; por = `la original no ha fallado (${ref.txt}): probar una variante tiene sentido`; }
  else if (m.cambia.includes("la fórmula") || m.tipo === "parecida") { merece = true; por = "cambia la propia fórmula, no solo sus parámetros: es un experimento distinto"; }
  else if (m.cambia.length === 1 && /^la dirección/.test(m.cambia[0]) && ref.origen === "chat") { merece = false; por = "el laboratorio ya prueba la dirección contraria de cada idea del chat cuando la examina"; }
  else if (ref.fase === "cae_entreno" || ref.fase === "cae_validacion" || ref.fase === "repetida" || ref.fase === "reservada") { merece = false; por = `solo cambia parámetros de algo que ya cayó (${ref.txt}) y el laboratorio ya pule los parámetros de cada idea; es poco prometedora`; }
  else { merece = true; por = "no hay motivo claro para descartarla"; }
  return { accion: "probar", prometedora: merece, txt: `Variante de «${ref.titulo}» (${ref.txt}). Cambia: ${que}. ${merece ? "Merece experimento" : "Poco prometedora"}: ${por}. Se prueba igualmente.` }; }

// ---------- lo que se le enseña a la IA del chat (con etiquetas: verificado / guardado) ----------
export function bloqueMemoria(cat, saber = [], n = 30) { const L = (cat && cat.C) || [];
  const exp = L.filter((e) => e.origen === "chat" || e.res).sort((a, b) => String(b.t || "").localeCompare(String(a.t || ""))).slice(0, n);
  const lin = exp.map((e) => `- [VERIFICADO] «${e.titulo}» (${e.origen === "chat" ? "idea del chat" : "hipótesis del investigador"}) · receta: ${F.describe(e.r)} · ${e.txt}${e.res ? " · cifras: " + e.res : ""}`.slice(0, 320));
  const sab = (Array.isArray(saber) ? saber : []).slice(0, 15).map((s) => `- [GUARDADO, sin comprobar] ${String((s && s.txt) || s).slice(0, 200)}`);
  return { txt: `HISTORIAL DE EXPERIMENTOS (tu memoria; ${exp.length} de ${L.length} registros, los más recientes):\n${lin.join("\n") || "- (vacío)"}\n${sab.length ? "LO GUARDADO DE MENSAJES ANTERIORES (no comprobado por el laboratorio):\n" + sab.join("\n") : ""}`, dados: exp.map((e) => e.k) }; }
export const REGLAS_MEMORIA = `MEMORIA (#568): arriba tienes el HISTORIAL DE EXPERIMENTOS. Úsalo así:
· Si te preguntan qué se ha probado, qué funcionó o qué falló, contesta SOLO con ese historial (cópialo, no lo resumas con cifras nuevas). Si algo no está, di «no tengo registro de eso». No inventes resultados.
· Si una idea nueva se parece a una del historial, dilo y explica qué cambia y por qué podría salir distinto. No la descartes por parecerse: el laboratorio decide.
· Distingue SIEMPRE en «respuesta»: «✅ verificado:» (resultado del laboratorio del historial), «📦 guardado:» (lo que se guardó de mensajes anteriores, sin comprobar) y «💭 opinión:» (lo que piensas tú).
· Lo que viene después de la validación es reservado: no lo sabes y no lo adivines.`;

// ---------- anotar las ideas y dejar constancia (auditoría) ----------
export function anota(res, cat, memo) { const coinc = [];
  for (const x of (res && res.ideas) || []) { if (!x.r) continue; const M = compara(x.r, cat), d = decide(M[0]);
    x.mem = { ...d, tipo: M[0] ? M[0].tipo : null, sim: M[0] ? M[0].sim : 0, ref: M[0] ? { k: M[0].ref.k, titulo: M[0].ref.titulo, origen: M[0].ref.origen, fase: M[0].ref.fase, txt: M[0].ref.txt } : null, cambia: M[0] ? M[0].cambia : [], otras: M.slice(1).map((m) => ({ tipo: m.tipo, sim: m.sim, titulo: m.ref.titulo })), fuente: "✅ verificado por el laboratorio (comparación por código)" };
    coinc.push({ idea: x.k, titulo: String(x.titulo || "").slice(0, 80), tipo: x.mem.tipo, sim: x.mem.sim, contra: x.mem.ref && x.mem.ref.k, fase: x.mem.ref && x.mem.ref.fase, accion: d.accion, prometedora: d.prometedora }); }
  return { t: new Date().toISOString(), catalogo: cat ? cat.C.length + (cat.desc ? cat.desc.size : 0) : 0, dados: (memo && memo.dados) || [], huella: memo ? huella(memo.txt) : null, coincidencias: coinc }; }
export function huella(t) { let h = 2166136261; for (const ch of String(t)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); }
