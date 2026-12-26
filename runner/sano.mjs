// ============================================================================================
// #752 · 🩺 ¿LE FALTAN CRIPTOS AL LABORATORIO? Las madrugadas del 25 y 26/12/2026 GitHub contestó 503 al leer la copia de precios; el laboratorio lo tomó por
//   «no hay copia», empezó de cero con 10 criptos y guardó eso encima. Con tan pocas aprobó y suspendió métodos, y el dinero real siguió a uno de ellos.
//   Desde ahora: sin copia fiable no se guarda nada; con pocas criptos no se toca el podio; y el bot no abre con un laboratorio incompleto.
// ============================================================================================
export const MIN_UNIVERSO = 0.6, UNIVERSO_GRANDE = 50;   // lo normal es examinar un 85 % de las criptos de Hyperliquid
export const faltanCriptos = (u) => !!(u && +u.total >= UNIVERSO_GRANDE && !(+u.dentro >= MIN_UNIVERSO * +u.total));
// la avería: lo guardado entre estas horas y hasta la recuperación (marca «sano752») salió de unas pocas criptos
export const AVERIA = Date.parse("2026-12-25T03:00:00Z"), SANA = "2026-12-24";
export const averiado = (j) => !!(j && !j.sano752 && Date.parse(j.t) >= AVERIA && j.universo && +j.universo.total >= UNIVERSO_GRANDE);
export const labIncompleto = (L) => faltanCriptos(L && L.universo) || averiado(L);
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
