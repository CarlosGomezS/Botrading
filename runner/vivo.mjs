// #788 · 👂 VELAS EN DIRECTO. Se enciende unos minutos antes de la hora, escucha la vela de 1 h de todas las criptos por el canal público de Hyperliquid y, 3 segundos después
//   de la hora, deja en un archivo las que tiene SEGURO bien. Sin claves, sin cuenta y sin órdenes. Lo que falte lo pide hl-real.mjs como siempre. Ante cualquier duda, no apunta la vela.
import { writeFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const H = 3600e3, API = "https://api.hyperliquid.xyz/info", CANAL = "wss://api.hyperliquid.xyz/ws";
export const ANTES_MAX = 12 * 60e3, ANTES_MIN = 40e3, MARGEN = 3000, PIDE_ANTES = 110e3, CALLADO = 8000;
export const deps = { WebSocket: null, fetch: (...a) => globalThis.fetch(...a), ahora: () => Date.now(), espera: (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms))), log: (t) => console.log(t) };
// una vela vale solo si es de ESTA hora, de 1 h, con su cierre exacto y números con sentido
export function velaOk(k, c, t) { if (!k || k.s !== c || k.i !== "1h" || +k.t !== t || +k.T !== t + H - 1) return null; const x = [t, +k.c, +k.v, +k.h, +k.l, +k.o]; if (!x.every(Number.isFinite) || !(x[1] > 0) || x[2] < 0 || !(x[5] > 0) || !(x[4] > 0) || x[3] < Math.max(x[1], x[5]) || x[4] > Math.min(x[1], x[5])) return null; return x; }
export async function escucha(U) {
  const ini = deps.ahora(), fin = Math.ceil(ini / H) * H, falta = fin - ini, t = fin - H; if (falta > ANTES_MAX || falta < ANTES_MIN) return { fin, velas: {}, motivo: "no es el momento" };
  const WS = deps.WebSocket || globalThis.WebSocket; if (!WS) return { fin, velas: {}, motivo: "sin canal" };
  // tanda: cada conexión. Una vela oída en una conexión que se cortó ya no vale, porque pudo cambiar mientras estaba cortada
  const V = new Map(), subs = new Map(); let ws = null, tanda = 0, abierto = false, ultimo = 0, cortes = 0, acaba = false;
  const conecta = () => { const mia = ++tanda; abierto = false; let caida = false; const s = (ws = new WS(CANAL)); const cae = () => { if (caida || acaba || mia !== tanda) return; caida = true; abierto = false; cortes++; tanda++; setTimeout(() => { if (!acaba) conecta(); }, 1000); };
    s.onopen = async () => { if (mia !== tanda) return; abierto = true; ultimo = deps.ahora(); for (const c of U) { if (mia !== tanda || acaba) return; try { s.send(JSON.stringify({ method: "subscribe", subscription: { type: "candle", coin: c, interval: "1h" } })); } catch (e) { return cae(); } await deps.espera(12); } };
    s.onmessage = (e) => { if (mia !== tanda) return; ultimo = deps.ahora(); let m; try { m = JSON.parse(e.data); } catch (z) { return; } if (m.channel === "subscriptionResponse") { const q = m.data && m.data.subscription; if (m.data && m.data.method === "subscribe" && q && q.type === "candle") subs.set(q.coin, mia); } else if (m.channel === "candle") for (const k of [].concat(m.data)) if (k && +k.t === t) V.set(k.s, { k, g: mia }); };
    s.onclose = cae; s.onerror = cae; };
  conecta(); const pulso = setInterval(() => { try { if (abierto) ws.send('{"method":"ping"}'); } catch (e) {} }, 15000); if (pulso.unref) pulso.unref();
  try {
    // las que apenas se mueven no mandan nada: se les pregunta una vez, ya suscritas. Si después cambian, el canal lo dice y manda lo del canal
    await deps.espera(fin - PIDE_ANTES - deps.ahora()); const g0 = tanda, callan = U.filter((c) => subs.get(c) === g0 && !(V.get(c) && V.get(c).g === g0)).slice(0, 45);
    await Promise.all([0, 1, 2, 3].map(async (j) => { for (let i = j; i < callan.length; i += 4) { const c = callan[i]; try { const r = await deps.fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: c, interval: "1h", startTime: t, endTime: fin - 1 } }), signal: AbortSignal.timeout(8000) }); if (!r.ok) continue; const k = (await r.json()).find((x) => +x.t === t); if (k && tanda === g0 && !(V.get(c) && V.get(c).g === g0)) V.set(c, { k, g: g0 }); } catch (e) {} } }));
    await deps.espera(fin + MARGEN - deps.ahora());
    if (!abierto || deps.ahora() - ultimo > CALLADO) return { fin, velas: {}, cortes, motivo: "canal callado o cortado al dar la hora" };
    const velas = {}; for (const c of U) { const z = V.get(c); if (!z || z.g !== tanda || subs.get(c) !== tanda) continue; const x = velaOk(z.k, c, t); if (x) velas[c] = x; } return { fin, velas, cortes };
  } finally { acaba = true; clearInterval(pulso); try { ws.close(); } catch (e) {} } }
async function corre(archivo) { const r = await deps.fetch(`https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/caza-lab/caza-lab.json?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) }), j = r.ok ? await r.json() : {}, U = (Array.isArray(j.criptos) ? j.criptos : []).filter((c) => typeof c === "string"); if (!U.length) return deps.log("👂 Sin lista de criptos: la ronda pedirá las velas como siempre.");
  const o = await escucha(U), n = Object.keys(o.velas).length; if (n) writeFileSync(archivo, JSON.stringify({ fin: o.fin, velas: o.velas })); deps.log(`👂 Velas en directo: ${n} de ${U.length} criptos${o.cortes ? ` · ${o.cortes} cortes` : ""}${o.motivo ? ` · ${o.motivo}` : ""}`); }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) corre(process.argv[2] || "/tmp/velas-vivo.json").catch((e) => console.log("👂 Velas en directo: no se ha podido (" + String(e.message).slice(0, 80) + "); la ronda las pide como siempre.")).finally(() => process.exit(0));
