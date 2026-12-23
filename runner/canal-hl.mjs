// ============================================================================================
// #744 · 📢 CANAL OFICIAL DE HYPERLIQUID: lo leen el agente (para avisarte) y el bot (para no abrir una moneda que se está votando retirar).
//   Es texto público de fuera: solo se saca de él qué monedas nombra. Lo peor que podría hacer un aviso raro es que una moneda no se abra.
// ============================================================================================
const H = 3600e3, D = 864e5;
export const CANAL = "https://t.me/s/hyperliquid_announcements";
const limpia = (s) => String(s || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&[a-z#0-9]+;/gi, " ").replace(/https?:\S+/g, "").replace(/\s+/g, " ").trim();
export function leeCanal(html, monedas = []) { const M = new Set(monedas), out = []; for (const b of String(html || "").split(/(?=<div class="tgme_widget_message_wrap)/)) { const id = (b.match(/data-post="[^"/]+\/(\d+)"/) || [])[1], tx = (b.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/) || [])[1], t = Date.parse((b.match(/<time[^>]*datetime="([^"]+)"/) || [])[1]); if (!id || !tx) continue;
    const txt = limpia(tx).slice(0, 900), cs = [...new Set((txt.match(/\bk?[A-Z][A-Z0-9]{1,14}\b/g) || []).filter((c) => M.has(c)))], tipo = /delist/i.test(txt) ? "retira" : /max(imum)? leverage/i.test(txt) ? "palanca" : /network upgrade|downtime|maintenance|outage|degraded|halt/i.test(txt) ? "red" : "otro"; out.push({ id, t: t || null, tipo, cs, txt }); }
  return out.sort((a, b) => +b.id - +a.id).slice(0, 15); }
// cuándo es la votación (el año sale de la fecha del aviso). Sin fecha → null
export function cuandoVotan(p) { const m = String(p.txt).match(/around (\d{1,2}):(\d{2}) UTC on (\d{1,2} \w+)/i); if (!m) return null; const a = new Date(p.t || Date.now()).getUTCFullYear(); let t = Date.parse(`${m[3]} ${a} ${m[1].padStart(2, "0")}:${m[2]} UTC`); if (p.t && t < p.t - 60 * D) t = Date.parse(`${m[3]} ${a + 1} ${m[1].padStart(2, "0")}:${m[2]} UTC`); return Number.isFinite(t) ? t : null; }
// monedas que se están votando AHORA para retirarlas (de todo Hyperliquid, no solo las tuyas)
export const enVotacion = (posts, ahora = Date.now()) => [...new Set((posts || []).filter((p) => p.tipo === "retira" && /vote on whether to delist/i.test(p.txt) && (cuandoVotan(p) ? ahora < cuandoVotan(p) + 6 * H : p.t && ahora - p.t < 3 * D)).flatMap((p) => { const m = p.txt.match(/delist ([\w, ]+?) around/i); return m ? m[1].split(/,|\band\b/).map((x) => x.trim()).filter(Boolean) : p.cs; }))];
// 🗳️ para el bot: qué monedas NO abrir ahora. Si el canal no contesta devuelve null: el bot sigue como siempre (es una precaución extra, no un requisito)
export async function vetadasPorVoto(monedas, { f = (...a) => globalThis.fetch(...a), ahora = Date.now(), ms = 8000 } = {}) { try { const r = await f(CANAL, { signal: AbortSignal.timeout(ms) }); if (!r || !r.ok) return null; const P = leeCanal(await r.text(), monedas); return P.length ? new Set(enVotacion(P, ahora)) : null; } catch (e) { return null; } }
