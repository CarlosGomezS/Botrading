// ============================================================================================
// #752 · 🩺 ¿LE FALTAN CRIPTOS AL LABORATORIO? Las madrugadas del 25 y 26/12/2026 GitHub contestó 503 al leer la copia de precios; el laboratorio lo tomó por
//   «no hay copia», empezó de cero con 10 criptos y guardó eso encima. Con tan pocas aprobó y suspendió métodos, y el dinero real siguió a uno de ellos.
//   Desde ahora: sin copia fiable no se guarda nada; con pocas criptos no se toca el podio; y el bot no abre con un laboratorio incompleto.
// ============================================================================================
export const MIN_UNIVERSO = 0.6, UNIVERSO_GRANDE = 50;   // lo normal es examinar un 85 % de las criptos de Hyperliquid
// #756 · el 60 % dejaba pasar 110 de 153: ahora se piden 9 de cada 10 de las que YA tienen historia suficiente (las muy nuevas no cuentan)
export const MIN_CON_HISTORIA = 0.9, MIN_COPIA = 0.95;
export const faltanCriptos = (u) => { if (!(u && +u.total >= UNIVERSO_GRANDE)) return false; if (!(+u.dentro >= MIN_UNIVERSO * +u.total)) return true; return Number.isFinite(+u.esperan) && +u.esperan > (1 - MIN_CON_HISTORIA) * (+u.dentro + +u.esperan); };
// la avería: lo guardado entre estas horas y hasta la recuperación (marca «sano752») salió de unas pocas criptos
export const AVERIA = Date.parse("2026-12-25T03:00:00Z"), SANA = "2026-12-24";
export const averiado = (j) => !!(j && !j.sano752 && Date.parse(j.t) >= AVERIA && j.universo && +j.universo.total >= UNIVERSO_GRANDE);
// #758 · y hasta que los juzgados con pocas criptos pasen el examen estricto (marca «otra757»), el bot tampoco abre con ese podio
export const labIncompleto = (L) => faltanCriptos(L && L.universo) || averiado(L) || !!(L && L.sano752 && !L.otra757 && L.universo && +L.universo.total >= UNIVERSO_GRANDE);
export const urlCopia = (repo, dia, rama, arch) => `https://raw.githubusercontent.com/${repo}/refs/tags/copia/${dia}/${rama}/${arch}`;
// 📦 la copia de precios sana más reciente de las que se guardan cada día (hasta 10 días atrás). «vale(copia)» decide si tiene bastantes criptos
export async function copiaPrecios({ f, repo, rama, arch, abre, vale, ahora = Date.now(), log = () => {} }) { for (let d = 0; d < 10; d++) { const dia = new Date(ahora - d * 864e5).toISOString().slice(0, 10);
    try { const r = await f(urlCopia(repo, dia, rama, arch), { signal: AbortSignal.timeout(90000) }); if (!r || !r.ok) continue; const j = await abre(r); if (j && vale(j)) { log(`  📦 Uso la copia de seguridad de precios del ${dia}: ${Object.keys(j.c).length} criptos`); return j; } } catch (e) {} } return null; }
// ♻️ vuelve a la memoria del laboratorio del último día sano. Se conserva lo que el bot necesita para vigilar lo que tenga abierto (los métodos de estos días, como retirados)
export function juntaLab(sana, mala, ahora = Date.now()) { const deHoy = [...(mala.aprobadas || []), ...(mala.esperaNota || [])].filter((x) => x && x.k && x.g).map((x) => ({ k: x.k, n: x.n, g: x.g, ...(+x.esc > 0 ? { esc: +x.esc } : {}), hasta: ahora + 40 * 864e5 }));
  const ap = new Set((sana.aprobadas || []).map((x) => x.k)), v = new Set(), ret = [...(mala.retirados || []), ...deHoy, ...(sana.retirados || [])].filter((x) => x && x.k && !ap.has(x.k) && !v.has(x.k) && v.add(x.k));
  return { ...sana, retirados: ret, rondas: Math.max(+sana.rondas || 0, +mala.rondas || 0), sano752: new Date(ahora).toISOString() }; }
export async function recuperaLab(mala, { f, repo, rama, arch, vistasArch, bytes, ahora = Date.now(), espera = (ms) => new Promise((z) => setTimeout(z, ms)) }) { let err = ""; for (let i = 0; i < 4; i++) { try {
      const r = await f(urlCopia(repo, SANA, rama, arch), { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error("HTTP " + r.status); const j = await r.json(); if (!j || !Array.isArray(j.aprobadas) || faltanCriptos(j.universo) || !j.universo) throw new Error("copia dañada");
      const b = await f(urlCopia(repo, SANA, rama, vistasArch), { signal: AbortSignal.timeout(60000) }); if (!b.ok) throw new Error("HTTP " + b.status); const B = Buffer.from(await b.arrayBuffer()); if (B.length !== bytes) throw new Error("copia de lo ya probado dañada");
      return { M: juntaLab(j, mala, ahora), B }; } catch (e) { err = String(e.message).slice(0, 80); await espera(3000 * (i + 1)); } }
  throw new Error("No puedo recuperar la memoria sana del laboratorio: " + err + ". Paro sin tocar nada."); }
// #755 · 🔁 los 3 métodos que aprobaron con muy pocas criptos se examinan UNA vez más, ya con todas (lo pidió el usuario, 26/12/2026). Entran como candidatos nuevos: sin antigüedad
//   ni margen de permanencia (marca «estricto»), así que tienen que pasar el examen entero, ganar al azar y llegar a la nota mínima
// #757 · y también los que entraron o salieron la tarde del 26 con 110 criptos (entre ellos «Sesión», 2o5cjp, que era el n.º 1): la ronda de las 13:30 los juzgó sin todas
export const OTRA_VEZ = ["ts7nse", "1nw4j0v", "1k6mhda", "2o5cjp", "1si3slb", "42vmv0", "10rxqbz"];
export function otraOportunidad(M0, ahora = Date.now()) { if (!M0 || M0.otra757 || !M0.t) return { M: M0, n: 0 }; const mal = faltanCriptos(M0.universo), aprobadas = (M0.aprobadas || []).filter(Boolean).map((x) => (mal || OTRA_VEZ.includes(x.k) ? { ...x, estricto: 1 } : x)), ya = new Set(aprobadas.map((x) => x.k)), espera = (M0.esperaNota || []).filter((x) => x && !OTRA_VEZ.includes(x.k)).map((x) => (mal ? { ...x, estricto: 1 } : x)), L = OTRA_VEZ.filter((k) => !ya.has(k)).map((k) => [...(M0.esperaNota || []), ...(M0.retirados || [])].find((x) => x && x.k === k && x.g)).filter(Boolean).map((x) => ({ k: x.k, n: x.n, g: x.g, desde: new Date(ahora).toISOString(), estricto: 1 }));
  const n = L.length + aprobadas.filter((x) => x.estricto).length; return { M: { ...M0, aprobadas, esperaNota: [...L, ...espera], otra757: new Date(ahora).toISOString() }, n }; }
