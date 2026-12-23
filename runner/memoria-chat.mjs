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
// v2.0 · #569 · 🔒 para la IA, ni siquiera la VALIDACIÓN: solo entrenamiento (y la versión «pulida», que también es entrenamiento).
//   Si la IA viera qué ideas pasan la validación, la validación dejaría de ser una prueba limpia (se buscaría «lo que la pasa»).
export function soloEntreno(t) { return limpiaResultado(t).split(" · ").filter((s) => !/validaci/i.test(s)).join(" · "); }
// fase alcanzada, a partir del texto de resultados del investigador (sin pasar nunca de «pasó la validación»). txt es para TI (la app); txtIA, para la IA.
export function faseDe(res, gana) { const t = limpiaResultado(res);
  if (!t) return { fase: "sin_resultado", ent: null, txt: "sin resultado todavía", txtIA: "sin resultado todavía", cerrada: false };
  if (/^repetida/i.test(t)) return { fase: "repetida", ent: null, txt: "ya estaba probada antes", txtIA: "ya estaba probada antes", cerrada: true };
  const ent = gana ? "gana" : "cae", txtIA = gana ? "ganó en entrenamiento (lo que viene después es reservado)" : "no ganó en entrenamiento", v = t.match(/validación (-?[\d.]+) %/);
  if (v) return +v[1] > 0 ? { fase: "valida", ent, txt: `pasó la validación (${v[1]} %); lo que viene después es reservado`, txtIA, cerrada: false } : { fase: "cae_validacion", ent, txt: `ganó en entrenamiento, pero falló en la validación (${v[1]} %)`, txtIA, cerrada: true };
  if (gana) return { fase: "gana_entreno", ent, txt: "ganó en entrenamiento; validación pendiente", txtIA, cerrada: false };
  return { fase: "cae_entreno", ent, txt: "no ganó en entrenamiento", txtIA, cerrada: true }; }

// ---------- 🏛️ laboratorio CLÁSICO (RSI, Bollinger, Donchian…): familias de una fórmula ----------
// Una receta del chat usa la gramática de fórmulas; el laboratorio clásico usa familias de indicadores. Se comparan por FAMILIA:
// qué familias clásicas «hace» la fórmula (por sus piezas) frente a las familias de cada método del laboratorio clásico (por su nombre).
const tiene = (f, p) => Array.isArray(f) && (p(f) || f.slice(1).some((x) => tiene(x, p)));
const serie = (f, s) => tiene(f, (x) => x[0] === "s" && x[1] === s);
const op = (f, o, p = () => true) => tiene(f, (x) => x[0] === o && p(x));
const sobre = (x, s) => serie(x, s);
export function familiasDe(r) { const f = r && r.f, out = new Set(); if (!Array.isArray(f)) return [];
  const vwap = tiene(f, (x) => x[0] === "suma" && Array.isArray(x[1]) && x[1][0] === "*" && sobre(x[1], "volumen"));
  if (serie(f, "financiacion")) out.add("Financiación extrema, contra");
  if (serie(f, "hora")) { out.add("Sesión (hora UTC), a favor"); out.add("Sesión (hora UTC), contra"); if (op(f, "max") || op(f, "min")) out.add("Ruptura del rango de Asia"); }
  if (serie(f, "btc")) { out.add("BTC manda, la cripto sigue"); out.add("Arbitraje contra BTC"); }
  if (vwap) out.add("VWAP rebote");
  else if (serie(f, "volumen")) { out.add("Pico de volumen"); out.add("Pico de volumen, contra"); }
  if (op(f, "z", (x) => sobre(x[1], "cierre")) || (op(f, "desv", (x) => sobre(x[1], "cierre")) && op(f, "media", (x) => sobre(x[1], "cierre")))) { out.add("Bollinger rebote"); out.add("Bollinger ruptura"); }
  if (op(f, "max", (x) => sobre(x[1], "maximo") || sobre(x[1], "cierre")) || op(f, "min", (x) => sobre(x[1], "minimo") || sobre(x[1], "cierre"))) out.add("Donchian ruptura");
  const medias = []; (function m(x) { if (!Array.isArray(x)) return; if ((x[0] === "ema" || x[0] === "media") && sobre(x[1], "cierre")) medias.push(x[2]); x.slice(1).forEach(m); })(f);
  if (new Set(medias).size >= 2) { out.add("Cruce de medias"); out.add("MACD"); out.add("Supertrend"); } if (new Set(medias).size >= 3) out.add("Tendencia en tres plazos");
  if (op(f, "desv", (x) => !sobre(x[1], "volumen")) && !out.has("Bollinger rebote")) { out.add("Ruptura de volatilidad"); out.add("Volatilidad, contra"); }
  if (op(f, "cambio", (x) => sobre(x[1], "cierre"))) { out.add("RSI rebote"); out.add("Rebote tras un día extremo"); out.add("Tendencia en tres plazos"); }
  return [...out]; }
// familias de un método clásico, por su nombre («Bollinger ruptura {…} + confirma Pico de volumen · …»)
export const familiasNombre = (n, fams) => (fams || []).filter((x) => String(n || "").includes(x));
// del laboratorio clásico SOLO se usa: el nombre, duración y stop de sus «casi» y su resultado ANTES del examen (is), y los pesos
//   (cuánto busca en cada familia, que no es una prueba). Nunca sus aprobados, su podio, ni nada de después del corte (a, b, o).
export function clasico(lab) { if (!lab || typeof lab !== "object") return null; const fams = Object.keys(lab.pesos || {}), M = [];
  for (const x of lab.casi || []) { if (!x || !x.n || !x.is) continue; M.push({ n: String(x.n).split(" · ")[0].slice(0, 120), fams: familiasNombre(x.n, fams), h: x.g && x.g.h, sl: x.g && x.g.sl, is: { ret: +(+x.is.ret || 0).toFixed(3), pf: +(+x.is.pf || 0).toFixed(2), opsDia: +(+x.is.opsDia || 0).toFixed(2) } }); }
  M.sort((a, b) => b.is.ret - a.is.ret);   /* #748 · solo por lo de ANTES del examen: el orden de la lista delataba los últimos 90 días */ return { fams, pesos: lab.pesos || {}, M }; }
export function comparaClasico(r, cl) { if (!cl) return null; const fs = familiasDe(r).filter((f) => cl.fams.includes(f)); if (!fs.length) return null;
  const M = cl.M.filter((m) => m.fams.some((f) => fs.includes(f))).sort((a, b) => b.is.ret - a.is.ret);
  return { familias: fs, casi: M.length, mejores: M.slice(0, 2).map((m) => ({ n: m.n, h: m.h, ret: m.is.ret, pf: m.is.pf })), busca: Object.fromEntries(fs.map((f) => [f, +(+cl.pesos[f] || 1).toFixed(2)])) }; }

// ---------- catálogo: todo lo ya probado, con su origen y su resultado verificado ----------
export function catalogo(apl, inv, lab) { const C = [], vistas = new Set(), R = (inv && inv.apRes) || {};
  const pon = (e) => { if (!e.r || vistas.has(e.k)) return; vistas.add(e.k); C.push(e); };
  for (const x of (apl && apl.ideas) || []) { const r = x && x.r ? F.valida(x.r) : null; if (!r || !x.k) continue; const a = R[x.k], f = faseDe(a && a.res, a && a.gana);
    pon({ k: x.k, r, titulo: String(x.titulo || "").slice(0, 90), texto: String(x.idea || "").slice(0, 300), origen: "chat", t: (a && a.t) || x.t || null, res: limpiaResultado(a && a.res), resIA: soloEntreno(a && a.res), ...f }); }
  for (const h of (inv && inv.hipotesis) || []) { const r = h && h.r ? F.valida(h.r) : null; if (!r) continue; const k = F.clave(r), f = faseDe(h.res, h.gana);
    pon({ k, r, titulo: String(h.idea || h.nom || "").replace(/^📥\s*/, "").slice(0, 90), texto: String(h.idea || "").slice(0, 300), origen: h.ap ? "chat" : "investigador", t: h.t || null, res: limpiaResultado(h.res), resIA: soloEntreno(h.res), ...f }); }
  // lo que el investigador ya llevó más allá (aprobado, descartado o en su «salón»): el MISMO texto para todos → no se puede deducir nada
  for (const x of [...((inv && inv.aprobadas) || []), ...((inv && inv.salon) || [])]) { const r = x && x.r ? F.valida(x.r) : null; if (!r) continue;
    pon({ k: F.clave(r), r, titulo: String(x.nom || F.describe(r)).slice(0, 90), texto: "", origen: "investigador", t: null, res: "", resIA: "", fase: "reservada", ent: null, txt: "ya examinada por el investigador (detalle reservado)", txtIA: "", cerrada: true, oculta: true }); }
  // el cuaderno del investigador (ideas sin receta, con su resultado de ENTRENAMIENTO): solo para buscar antecedentes por el texto
  const archivo = ((inv && inv.archivo) || []).filter((a) => a && a.idea).map((a) => ({ titulo: String(a.idea).slice(0, 160), res: soloEntreno(a.res), ent: a.ok ? "gana" : "cae", t: a.t || null }));
  const desc = new Set(((inv && inv.descartes) || []).map(String));
  return { C, desc, archivo, cl: clasico(lab) }; }

// ---------- 🔎 recuperación por el TEXTO (antecedentes antiguos, no solo los últimos) ----------
const SIN = { funding: "financiacion", financiacion: "financiacion", tasa: "financiacion", carry: "financiacion", momentum: "inercia", inercia: "inercia", tendencia: "inercia", trend: "inercia", reversion: "reversion", rebote: "reversion", contrario: "reversion", contrarian: "reversion", giro: "reversion",
  volumen: "volumen", volume: "volumen", volatilidad: "volatilidad", atr: "volatilidad", desviacion: "volatilidad", hora: "hora", sesion: "hora", utc: "hora", asia: "hora", horario: "hora", btc: "btc", bitcoin: "btc", vwap: "vwap", rsi: "rsi", bollinger: "bollinger", donchian: "donchian", ruptura: "ruptura", breakout: "ruptura", maximo: "ruptura", media: "media", ema: "media", sma: "media", cruce: "media", macd: "media",
  liquidacion: "liquidaciones", liquidaciones: "liquidaciones", squeeze: "liquidaciones", corto: "corto", short: "corto", largo: "largo", long: "largo", rango: "rango", ranking: "rango" };
const VACIAS = new Set("de la el los las un una y o en con por para que se del al a su sus es lo cuando si mas muy como entre sobre sin esta este son hay ya".split(" "));
const GENERICAS = new Set(["reversion", "inercia", "corto", "largo", "rango", "contra", "tras", "dia", "extremo", "primeras", "horas", "final", "favor", "tres", "plazos"]);   // palabras demasiado generales para decir «es esta familia»
export function fichas(t) { const o = new Set(); for (let w of String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/)) { if (w.length < 3 || VACIAS.has(w)) continue; o.add(SIN[w] || SIN[w.replace(/s$/, "")] || w); } return o; }
export function relevantes(L, consulta, n = 20) { const q = fichas(consulta); if (!q.size) return []; const df = new Map(), docs = L.map((e) => fichas(`${e.titulo} ${e.texto || ""} ${e.r ? F.describe(e.r) : ""}`));
  for (const d of docs) for (const w of d) df.set(w, (df.get(w) || 0) + 1);
  // cuenta solo palabras con contenido (no las genéricas); las muy repetidas pesan poco (idf). A igualdad, primero las más parecidas por número de palabras y luego las más antiguas
  //   (las recientes ya van aparte), para que salgan antecedentes viejos.
  return L.map((e, i) => { let s = 0, c = 0; for (const w of q) if (docs[i].has(w) && !GENERICAS.has(w)) { s += Math.log(1 + L.length / (df.get(w) || 1)); c++; } return { e, s, c }; }).filter((x) => x.s > 0)
    .sort((a, b) => b.c - a.c || b.s - a.s || String(a.e.t || "").localeCompare(String(b.e.t || ""))).slice(0, n).map((x) => x.e); }

// ---------- comparar una receta nueva con todo el catálogo ----------
export function compara(r0, cat, max = 3) { const r = r0 && F.valida(r0); if (!r || !cat) return [];
  const k = F.clave(r), out = [];
  if (cat.desc && cat.desc.has(k)) out.push({ tipo: "exacta", sim: 1, ref: { k, titulo: "fórmula del investigador", origen: "investigador", fase: "reservada", ent: null, txt: "ya examinada por el investigador (detalle reservado)", cerrada: true, oculta: true } });
  for (const e of cat.C) { let tipo = null, sim = 0;
    if (e.k === k) { tipo = "exacta"; sim = 1; }
    else if (JSON.stringify(e.r.f) === JSON.stringify(r.f)) { tipo = "misma_formula"; sim = 0.95; }
    else if (JSON.stringify(forma(e.r.f)) === JSON.stringify(forma(r.f))) { tipo = "misma_forma"; sim = 0.9; }
    else { sim = parecido(r.f, e.r.f); if (sim >= UMBRAL_PARECIDA) tipo = "parecida"; }
    if (tipo && !out.some((o) => o.ref.k === e.k)) out.push({ tipo, sim: +sim.toFixed(2), ref: e, cambia: tipo === "exacta" ? [] : cambios(r, e.r) }); }
  return out.sort((a, b) => b.sim - a.sim).slice(0, max); }

// ---------- decisión: duplicados exactos no se repiten; las variantes NUNCA se descartan solas ----------
// #569 · la decisión NO depende de la validación ni del examen: solo de si es la misma receta y del resultado de ENTRENAMIENTO
//   (así la memoria no puede convertir la validación en un filtro de búsqueda). La validación solo se ENSEÑA en la app.
export function decide(m) { if (!m) return { accion: "nueva", txt: "No hay nada parecido en el historial: es nueva." };
  const ref = m.ref;
  if (m.tipo === "exacta") return { accion: ref.fase === "sin_resultado" ? "ya_en_curso" : "no_repetir", txt: ref.fase === "sin_resultado" ? `Es exactamente la misma receta que «${ref.titulo}», que ya está en el laboratorio. No hace falta mandarla otra vez.` : `Es exactamente la misma receta que «${ref.titulo}»: ${ref.txt}. No se vuelve a probar.` };
  const que = m.cambia.length ? m.cambia.join(", ") : "detalles menores";
  let merece, por;
  if (m.cambia.includes("la fórmula") || m.tipo === "parecida") { merece = true; por = "cambia la propia fórmula, no solo sus parámetros: es un experimento distinto"; }
  else if (ref.ent === "gana" || ref.fase === "sin_resultado") { merece = true; por = "la original ganó en entrenamiento o aún no tiene resultado: probar una variante tiene sentido"; }
  else if (m.cambia.length === 1 && /^la dirección/.test(m.cambia[0]) && ref.origen === "chat") { merece = false; por = "el laboratorio ya prueba la dirección contraria de cada idea del chat cuando la examina"; }
  else if (ref.ent === "cae" || ref.fase === "repetida" || ref.fase === "reservada") { merece = false; por = "solo cambia parámetros de algo ya probado, y el laboratorio ya pule los parámetros de cada idea; es poco prometedora"; }
  else { merece = true; por = "no hay motivo claro para descartarla"; }
  return { accion: "probar", prometedora: merece, txt: `Variante de «${ref.titulo}» (${ref.txt}). Cambia: ${que}. ${merece ? "Merece experimento" : "Poco prometedora"}: ${por}. Se prueba igualmente.` }; }

// ---------- lo que se le enseña a la IA del chat (con etiquetas: verificado / guardado) ----------
// #569 · recientes + ANTECEDENTES RELACIONADOS con tu mensaje (aunque sean antiguos) + cuaderno del investigador + laboratorio clásico.
//   Nada de validación ni del examen oculto; tampoco cuántos hay «reservados» (el número podría delatar aprobados).
export function bloqueMemoria(cat, saber = [], consulta = "", nRec = 12, nRel = 18) { const L = ((cat && cat.C) || []).filter((e) => !e.oculta);
  const rec = [...L].sort((a, b) => String(b.t || "").localeCompare(String(a.t || ""))).slice(0, nRec), rel = relevantes(L.filter((e) => !rec.includes(e)), consulta, nRel), exp = [...rel, ...rec];
  const lin = (e, marca) => `- [VERIFICADO${marca}] «${e.titulo}» (${e.origen === "chat" ? "idea del chat" : "hipótesis del investigador"}) · receta: ${F.describe(e.r)} · ${e.txtIA}${e.resIA ? " · cifras de entrenamiento: " + e.resIA : ""}`.slice(0, 340);
  const arc = relevantes((cat && cat.archivo) || [], consulta, 8).map((a) => `- [VERIFICADO, cuaderno del investigador] «${a.titulo}» · ${a.ent === "gana" ? "ganó en entrenamiento" : "no ganó en entrenamiento"}${a.res ? " · " + a.res : ""}`.slice(0, 300));
  const cl = cat && cat.cl, fq = [...fichas(consulta)], famQ = cl ? cl.fams.filter((f) => [...fichas(f)].some((w) => !GENERICAS.has(w) && fq.includes(w))) : [];
  const cla = famQ.slice(0, 6).map((f) => { const M = cl.M.filter((m) => m.fams.includes(f)); return `- [VERIFICADO, laboratorio clásico] familia «${f}»: el laboratorio la prueba a fondo (cuánto busca ahí: ${(+cl.pesos[f] || 1).toFixed(2)}, NO es una prueba); ${M.length} métodos «casi» de esa familia${M.length ? ", el mejor antes del examen: " + (M[0].is.ret * 100).toFixed(0) + " % (" + M[0].n.slice(0, 70) + ")" : ""}`; });
  const sab = (Array.isArray(saber) ? saber : []).map((s) => String((s && s.txt) || s)).filter((s) => !((PROHIBIDO.test(s) || /validaci|podio/i.test(s)) && (/\d/.test(s) || /aprob(ó|ad|aron)|suspendi|pas(ó|aron) |super(ó|aron) |podio|no pasa|gan(ó|aron) en/i.test(s))))   /* #748 · tampoco un resultado del examen dicho sin cifras; una regla general sí */.slice(0, 15).map((s) => `- [GUARDADO, sin comprobar] ${s.slice(0, 200)}`);
  const txt = `HISTORIAL DE EXPERIMENTOS (tu memoria: ${rel.length} antecedentes relacionados con este mensaje y ${rec.length} recientes; solo resultados de ENTRENAMIENTO):\n${exp.map((e) => lin(e, rel.includes(e) ? ", antecedente relacionado" : "")).join("\n") || "- (vacío)"}`
    + (arc.length ? `\nCUADERNO DEL INVESTIGADOR (ideas relacionadas, sin receta):\n${arc.join("\n")}` : "") + (cla.length ? `\nLABORATORIO CLÁSICO (familias de indicadores relacionadas):\n${cla.join("\n")}` : "")
    + (sab.length ? `\nLO GUARDADO DE MENSAJES ANTERIORES (no comprobado por el laboratorio):\n${sab.join("\n")}` : "");
  return { txt, dados: exp.map((e) => e.k), relacionados: rel.map((e) => e.k), cuaderno: arc.length, clasico: famQ }; }
export const REGLAS_MEMORIA = `MEMORIA (#568, #569): arriba tienes el HISTORIAL DE EXPERIMENTOS. Úsalo así:
· Si te preguntan qué se ha probado, qué funcionó o qué falló, contesta SOLO con ese historial (cópialo, no lo resumas con cifras nuevas). Si algo no está, di «no tengo registro de eso». No inventes resultados.
· Si una idea nueva se parece a una del historial o a una familia del laboratorio clásico, dilo y explica qué cambia y por qué podría salir distinto. No la descartes por parecerse: el laboratorio decide.
· Distingue SIEMPRE en «respuesta»: «✅ verificado:» (resultado del laboratorio del historial), «📦 guardado:» (lo que se guardó de mensajes anteriores, sin comprobar) y «💭 opinión:» (lo que piensas tú).
· Solo ves resultados de ENTRENAMIENTO. La validación y el examen oculto son reservados: no los sabes y no los adivines. Si el dueño te pega resultados de validación o del examen oculto, no los uses para proponer ideas.`;

// ---------- anotar las ideas y dejar constancia (auditoría) ----------
export function anota(res, cat, memo) { const coinc = [];
  for (const x of (res && res.ideas) || []) { if (!x.r) continue; const M = compara(x.r, cat), d = decide(M[0]), cl = comparaClasico(x.r, cat && cat.cl);
    x.mem = { ...d, tipo: M[0] ? M[0].tipo : null, sim: M[0] ? M[0].sim : 0, ref: M[0] ? { k: M[0].ref.k, titulo: M[0].ref.titulo, origen: M[0].ref.origen, fase: M[0].ref.fase, txt: M[0].ref.txt } : null, cambia: M[0] ? M[0].cambia : [], otras: M.slice(1).map((m) => ({ tipo: m.tipo, sim: m.sim, titulo: m.ref.titulo })), clasico: cl, fuente: "✅ verificado por el laboratorio (comparación por código)" };
    if (cl && !M[0]) x.mem.txt = `No hay una receta parecida en el historial, pero toca familias que el laboratorio clásico ya prueba a fondo (${cl.familias.join(", ")}; ${cl.casi} métodos «casi»). Se prueba igualmente.`;
    coinc.push({ idea: x.k, titulo: String(x.titulo || "").slice(0, 80), tipo: x.mem.tipo, sim: x.mem.sim, contra: x.mem.ref && x.mem.ref.k, fase: x.mem.ref && x.mem.ref.fase, accion: d.accion, prometedora: d.prometedora, clasico: cl ? cl.familias : [] }); }
  return { t: new Date().toISOString(), catalogo: cat ? cat.C.length + (cat.desc ? cat.desc.size : 0) : 0, dados: (memo && memo.dados) || [], relacionados: (memo && memo.relacionados) || [], clasico: (memo && memo.clasico) || [], huella: memo ? huella(memo.txt) : null, coincidencias: coinc }; }
export function huella(t) { let h = 2166136261; for (const ch of String(t)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); }
