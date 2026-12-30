// v432 · 💧 HYPERLIQUID CON DINERO REAL. Sigue al método n.º 1 del podio del laboratorio de cripto de muchas operaciones (caza-lab.json).
// Se ejecuta al empezar cada hora (las velas son de 1 h, igual que en el laboratorio):
//  1) cierra las posiciones que ya han cumplido su tiempo (p. ej. 16 h);
//  2) mira la señal del método en la vela que acaba de cerrar, para cada cripto del laboratorio, y abre en las plazas libres.
// Seguridad:
//  · usa una «clave de agente» (API wallet) de Hyperliquid: puede operar pero NO puede retirar dinero;
//  · nunca usa más dinero del que hay en la cuenta (sin apalancamiento: entre todas las posiciones, como mucho el saldo);
//  · freno: si la cuenta cae por debajo de la mitad de lo ingresado, cierra todo y no abre más;
//  · los registros son públicos: nunca escriben importes, criptos ni direcciones (eso va por Telegram y al estado cifrado).
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync, rmSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import { senales, FILTROS, ema, atr, medianaMovil, atrDiario, contextoFiltros, pesoVol, OBJ_VOL, vol24, finEnContra, VOL24_MIN, FIN_DIA_MAX } from "./caza-hl2.mjs";
import { pesoDe, desdeCache, aCache, cacheValida, volSemana } from "./caza-hl.mjs";
import * as FX from "./formula.mjs";
import { ramaExiste } from "./rama-viva.mjs"; import { labIncompleto } from "./sano.mjs"; /* #752 */ import { vetadasPorVoto } from "./canal-hl.mjs";   /* #744 */
import { validaAprobaciones, CRITERIOS as CRITERIOS_EXAMEN, PROTOCOLO as PROTOCOLO_EXAMEN } from "./examen.mjs";   /* #571 · 2A · decisión 1A · #653 */
const env = (k) => (process.env[k] || "").trim(), REPO = env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading", TOKEN = env("GITHUB_TOKEN");
const INFO = "https://api.hyperliquid.xyz/info", EXCH = "https://api.hyperliquid.xyz/exchange", H = 3600e3, VELAS = 1200, VELAS_LARGO = 2640, MIN_ORDEN = 11, SLIP = 0.02, SLIP_ABRE = 0.005;   // v459 · al ABRIR solo se acepta un 0,5 % peor que el precio (si se ha disparado, no entra); al CERRAR, 2 % para asegurar el cierre
const RAMA = "hl-real", ARCH = "hl-real.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
// v460 · 🧪 dependencias externas en un solo sitio: las pruebas automáticas las sustituyen por un Hyperliquid y un GitHub de mentira
export const deps = { fetch: (...a) => globalThis.fetch(...a), firma: null, direccion: null, guardar: null, aviso: null, metodo: null, senales: null, espera: (ms) => sleep(ms), guardaVivo: null };
const F = (...a) => deps.fetch(...a);
// #759 · 🔁 un fallo pasajero de GitHub al leer (503, corte…) se reintenta 2 veces antes de rendirse; si sigue, la ronda hace lo de siempre: no abrir. Un 404 no se reintenta (quiere decir «no existe»)
export async function leeGit(rama, arch, ms = 20000) { let r = null, err = null; for (let i = 0; i < 3; i++) { if (i) await deps.espera(2500 * i); try { r = await F(`https://raw.githubusercontent.com/${REPO}/${rama}/${arch}?t=${Date.now()}`, { signal: AbortSignal.timeout(ms) }); if (r.ok || r.status === 404) return r; err = null; } catch (e) { r = null; err = e; } } if (r) return r; throw err || new Error("sin respuesta"); }
// v1.0 · 🚦 RITMO (universo de ~100 criptos): Hyperliquid deja 1.200 de peso por minuto y por IP; se va a ritmo para no recibir «429» a mitad de ronda
export const PESO_MIN = 900; const usado = [];
async function ritmo(w) { for (;;) { const t = Date.now(); while (usado.length && t - usado[0][0] > 60e3) usado.shift(); const s = usado.reduce((a, x) => a + x[1], 0); if (s + w <= PESO_MIN || !usado.length) { usado.push([t, w]); return; } const t1 = Date.now(); await deps.espera(Math.max(200, 60e3 - (t - usado[0][0]) + 50)); if (Date.now() - t1 < 100) { usado.length = 0; } } }   /* si la espera no espera (pruebas), no se queda dando vueltas */
const pesoInfo = (b) => (b && ["l2Book", "allMids", "clearinghouseState", "orderStatus", "spotClearinghouseState", "exchangeStatus"].includes(b.type) ? 2 : pesoDe(b));
async function info(body) { await ritmo(pesoInfo(body)); for (let i = 0; i < 5; i++) { try { const r = await F(INFO, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await deps.espera(3000 * (i + 1)); continue; } if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); } catch (e) { if (i === 4) throw e; await deps.espera(2000 * (i + 1)); } } }

// ---------- firma de órdenes (igual que el SDK oficial de Python: msgpack + keccak + EIP-712 «Agent») ----------
let ETH = null, MP = null;
async function libs() { if (!ETH) { ETH = await import("ethers"); MP = await import("@msgpack/msgpack"); } }
export async function firma(accion, nonce, pk, vence) {   // #793 · vence: hora límite de la orden (igual que «expires_after» del SDK oficial); sin ella, la firma es la de siempre
  await libs(); const { keccak256, Wallet, getBytes } = ETH;
  const m = MP.encode(accion), b = new Uint8Array(m.length + (vence ? 18 : 9)); b.set(m, 0); new DataView(b.buffer).setBigUint64(m.length, BigInt(nonce)); b[m.length + 8] = 0; if (vence) { b[m.length + 9] = 0; new DataView(b.buffer).setBigUint64(m.length + 10, BigInt(vence)); }
  const w = new Wallet(pk), sig = await w.signTypedData({ chainId: 1337, name: "Exchange", verifyingContract: "0x0000000000000000000000000000000000000000", version: "1" }, { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }] }, { source: "a", connectionId: keccak256(b) });
  const s = ETH.Signature.from(sig); return { r: s.r, s: s.s, v: s.v };
}
let CAND_ACT = null, ENVIADO = false, MX_ACT = false;   // v1.0 · G-4.3 · candado de esta ronda y si ya se ha mandado algo a Hyperliquid
// v1.0 · G8-1 · número de orden (nonce) SIEMPRE creciente: aunque dos firmas cayeran en el mismo milisegundo (o el reloj retrocediera), nunca se repite
let ULT_NONCE = 0; export const siguienteNonce = (ahora = Date.now()) => (ULT_NONCE = Math.max(ahora, ULT_NONCE + 1));
// #793 · ⌛ una orden que ABRE (o añade) caduca a los 30 s: si se queda atascada por el camino, Hyperliquid la rechaza en vez de abrirla tarde a otro precio. Cierres y stops NUNCA caducan
export const VENCE_MS = 30e3;
async function exchange(accion, pk, caduca = false) { ENVIADO = true; const nonce = siguienteNonce(), vence = caduca ? Date.now() + VENCE_MS : 0, signature = await (deps.firma || firma)(accion, nonce, pk, vence || undefined);
  const r = await F(EXCH, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: accion, nonce, signature, vaultAddress: null, ...(vence ? { expiresAfter: vence } : {}) }), signal: AbortSignal.timeout(20000) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {} return { http: r.status, j, t }; }
// precio y tamaño en el formato que acepta Hyperliquid (perpetuos: 5 cifras significativas y como mucho 6 − szDecimals decimales)
export const aTexto = (x) => { let s = Number(x).toFixed(8); if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, ""); return s === "-0" ? "0" : s; };
export const precioOk = (px, szd) => +(+Number(px).toPrecision(5)).toFixed(Math.max(0, 6 - szd));
export const tamOk = (sz, szd) => Math.floor(sz * 10 ** szd + 1e-9) / 10 ** szd;
function orden(a, compra, px, sz, reduce, cl) { return { a, b: compra, p: aTexto(px), s: aTexto(sz), r: !!reduce, t: { limit: { tif: "Ioc" } }, ...(cl ? { c: cl } : {}) }; }   // #599 · «c» = número propio de la orden (cloid), siempre la última clave (así se firma en Hyperliquid)
// #599 · 🔖 NÚMERO PROPIO (cloid) en cada apertura: se guarda en la intención ANTES de mandarla y Hyperliquid lo devuelve en el historial de ejecuciones.
//   Así, tras una respuesta dudosa, una posición idéntica abierta a mano (misma cripto, lado, minuto y tamaño) ya no se confunde con la del bot.
//   Modo estricto solo cuando el historial demuestra que Hyperliquid devuelve los números (alguna ejecución lo lleva); si no, la regla de siempre
//   (pero sin contar nunca una ejecución que lleva el número de OTRA orden).
export const nuevoCl = () => "0x" + randomBytes(16).toString("hex");
export const deIntento = (i, fl) => { const cl = i && /^0x[0-9a-f]{32}$/.test(String(i.cl || "")) ? i.cl : null; if (!cl) return () => true;
  const estricto = (fl || []).some((z) => z && /^0x[0-9a-f]{32}$/i.test(String(z.cloid || ""))); return (z) => (estricto ? String(z.cloid || "").toLowerCase() === cl : !z.cloid || String(z.cloid).toLowerCase() === cl); };
// v441 · 🛡️ STOP DE EMERGENCIA guardado en Hyperliquid (funciona aunque el bot esté caído): orden de cierre a mercado si el precio va un 25 % en contra
export const STOP_EMERG = 0.25;
// #578 · auditoría #577 (hallazgo 5): GitHub corta la ronda a los 12 min (timeout 720). Si va tarde, no se abre nada más: abrir + poner el stop
//   tarda segundos, así que con este margen nunca queda una posición recién abierta sin stop por un corte.
export const LIMITE_ABRIR_MS = 8 * 60e3; const T_PROCESO = Date.now();
// v1.0 · 📜 lo que decide el bot, con criptos y motivos, va SOLO al diario cifrado de la app (DIARIO_LOG), nunca al registro público de GitHub
import { appendFileSync as _apD } from "node:fs";
// #710 · 🛑 el stop que se cuenta en el diario es el que está puesto DE VERDAD en Hyperliquid (sp, ya movido a su trailing), no siempre el de emergencia
export function textoStop({ lado, ent, sz, sp, dist }) { const px = +sp > 0 ? +sp : ent * (1 - lado * dist), g = lado * (px / ent - 1), d = (Math.abs(g) * 100).toFixed(1).replace(".", ","), usd = (sz * Math.abs(px - ent)).toFixed(2).replace(".", ",");
  return g > 0 ? `stop ya en ganancia, a ${d} % de la entrada (si salta, ≈ +${usd} $)` : `stop a ${d} % de la entrada (si salta, ≈ −${usd} $)`; }
export function privado(txt) { if (deps.privado) return deps.privado(txt); const F0 = process.env.DIARIO_LOG; if (!F0) return; try { _apD(F0, JSON.stringify([Date.now(), "💧 " + String(txt).slice(0, 400)]) + "\n"); } catch (e) {} }
export function ordenStop(a, lado, entrada, sz, szd, dist = STOP_EMERG) { const tp = entrada * (lado > 0 ? 1 - dist : 1 + dist), lim = tp * (lado > 0 ? 0.9 : 1.1);
  return { a, b: lado < 0, p: aTexto(precioOk(lim, szd)), s: aTexto(sz), r: true, t: { trigger: { isMarket: true, triggerPx: aTexto(precioOk(tp, szd)), tpsl: "sl" } } }; }
// v1.0 · H-001 · el saldo tiene que llegar BIEN (un número ≥ 0). Si falta o es raro, no se toma como 0 € (eso echaría el freno y cerraría todo):
//   la ronda se para sin abrir, cerrar ni echar el freno, y avisa. Las posiciones siguen protegidas por sus stops, que están en Hyperliquid.
export function saldoValido(st) { const v = st && st.marginSummary ? st.marginSummary.accountValue : undefined, n = v === null || v === undefined || (typeof v === "string" && !v.trim()) ? NaN : +v;
  if (!Number.isFinite(n) || n < 0) throw new Error("Hyperliquid ha devuelto el saldo incompleto o no válido. Esta hora no hago nada (ni abro, ni cierro, ni echo el freno); tus posiciones siguen con sus stops.");
  return n; }
// v1.0 · H-004 · SALDO 0 SOSPECHOSO: la cuenta de futuros dice 0, no hay nada abierto y sí hay dinero ingresado. Sin posiciones no se puede perder
//   todo, así que lo normal es que el dinero esté en otro sitio (p. ej. en Spot, con la cuenta en modo «Unified»). No se da por bueno: esta hora no se
//   hace nada (ni se abre, ni se echa el freno) y se avisa de dónde está el dinero.
export const saldoCeroSospechoso = (eq, pos, neto, ledOk) => eq === 0 && Array.isArray(pos) && pos.length === 0 && !!ledOk && neto > 0;
export function msgSaldoCero(spot) { return spot > 0 ? "Futuros a 0 $ y tu dinero está en Spot (¿cuenta «Unified»?). En Hyperliquid: Account Type → Manual y pasa el USDC a Perps. No hago nada."
  : "Futuros a 0 $ sin nada abierto y con dinero ingresado: no lo doy por bueno. Esta hora no hago nada (ni echo el freno)."; }
// v1.0 · 💵 LO INGRESADO NETO = el dinero en dólares (USDC) que ENTRA en la cuenta desde fuera, menos el que SALE.
//   Antes solo se contaban los «deposit» y «withdraw» del puente de Arbitrum. Un ingreso que llega por otro camino (p. ej. con la cuenta
//   en modo «Unified»: envío o traspaso al saldo de la cuenta) no se contaba, y el freno quedaba calculado sobre menos dinero del ingresado.
//   · deposit / withdraw: como siempre
//   · internalTransfer, subAccountTransfer, spotTransfer, send: suman si llegan A ESTA cuenta desde otra, restan si salen a otra.
//     Los movimientos dentro de la propia cuenta (de spot a futuros, entre sus propios mercados) no son ingresos y no cuentan.
//   · solo USDC: una cripto recibida en spot no está en el saldo de futuros que mira el freno; si se contara, podría echarlo sin motivo.
const esYo = (a, yo) => typeof a === "string" && a.toLowerCase() === yo;
export function usdcDe(d) { if (!d) return 0; const t = d.type;
  if (t === "internalTransfer" || t === "subAccountTransfer") return Math.abs(+d.usdc || 0);
  const tok = String(d.token || "").toUpperCase(); if (tok && !/^USDC(:|$)/.test(tok)) return 0;
  const v = d.amount != null ? +d.amount : d.usdcValue != null ? +d.usdcValue : d.usdc != null ? +d.usdc : NaN; return Number.isFinite(v) ? Math.abs(v) : 0; }
export const TRASPASOS = ["internalTransfer", "subAccountTransfer", "spotTransfer", "send"];
export function netoIngresado(led, yo) { const w = String(yo || "").toLowerCase(); let n = 0;
  for (const u of Array.isArray(led) ? led : []) { const d = (u && u.delta) || {};
    if (d.type === "deposit") n += +d.usdc || 0;
    else if (d.type === "withdraw") n -= +d.usdc || 0;
    else if (TRASPASOS.includes(d.type)) { const entra = esYo(d.destination, w), sale = esYo(d.user, w); if (entra === sale) continue; const v = usdcDe(d); n += entra ? v : -v; } }
  return n; }
// diagnóstico (va SOLO en el estado cifrado): los últimos movimientos del historial, con su tipo, sus campos y su importe en USDC; sin direcciones
export function ledDiag(led, yo) { const w = String(yo || "").toLowerCase();
  return (Array.isArray(led) ? led : []).slice(-15).map((u) => { const d = (u && u.delta) || {}; const entra = esYo(d.destination, w), sale = esYo(d.user, w);
    return { t: u && u.time, tipo: String(d.type || "?").slice(0, 40), campos: Object.keys(d).filter((k) => !/^(user|destination|hash)$/.test(k)).slice(0, 15), usdc: Math.round(usdcDe(d) * 100) / 100 || (d.usdc != null ? Math.round(+d.usdc * 100) / 100 : null), dir: d.destination || d.user ? (entra && sale ? "propio" : entra ? "entra" : sale ? "sale" : "ajeno") : undefined }; }); }
// v1.0 · H-002 · los stops que el bot manda en esta ronda (cripto, lado, cantidad y precio EXACTOS que se enviaron): una orden nueva solo es del bot si cuadra con uno de estos
const PUESTOS = [];
export const cuadraConPuesto = (o, a) => PUESTOS.some((p) => p.a === a && o.side === p.side && Math.abs(+(o.sz ?? o.origSz) - p.sz) <= p.sz * 0.001 && Math.abs(+o.triggerPx / p.trig - 1) < 0.001);
// v2.0 · #567 · 3.ª auditoría, punto 5: si la respuesta de un stop se pierde, puede que Hyperliquid SÍ lo haya puesto. Antes de mandarlo otra vez se mira.
// #588 · auditoría #587 (N-09): solo cuenta un «Stop Market» declarado (antes valía un tipo vacío o un «Stop Limit», que puede no ejecutarse)
// #587 · auditoría #586 (M-02): además del tamaño, el TIPO (stop a mercado) y el PRECIO de disparo esperado (±0,2 %), como en la revisión de stops
export async function stopYaPuesto(yo, coin, lado, sz, trig = null) { const oo = ordDe(await info({ type: "frontendOpenOrders", user: yo }));
  return Array.isArray(oo) && oo.some((o) => o && o.coin === coin && o.isTrigger === true && o.reduceOnly === true && o.side === (lado > 0 ? "A" : "B") && Math.abs(+o.sz - +sz) <= Math.abs(+sz) * 0.001 + 1e-12
    && o.orderType === "Stop Market" && (!(+trig > 0) || Math.abs(+o.triggerPx / +trig - 1) < 0.002)); }
// #588 · auditoría #587 (N-01): una respuesta 200 SIN la lista de posiciones (o de órdenes) NO es «no hay nada»: es un error. Antes se convertía en []
//   y podía quitar stops de posiciones vivas o darlas por cerradas. Ahora lanza error y cada sitio hace lo de un fallo de lectura (no tocar nada).
export const posDe = (st) => { if (!st || !Array.isArray(st.assetPositions)) throw new Error("estado de la cuenta incompleto"); return st.assetPositions; };
// #619 · 🧹 STOPS HUÉRFANOS al parar o con el freno (auditoría externa, crítico 3): esos caminos cierran todo y terminan la ronda ANTES del repaso
//   de stops, así que los stops del bot de las posiciones ya cerradas se quedaban colgados en Hyperliquid. Se quitan aquí, y SOLO los suyos
//   (apuntados en «misStops») de criptos sin posición abierta. Se comprueba después; los que no se puedan quitar siguen apuntados para otra ronda.
//   Si no se puede leer la cuenta, no se toca nada.
// #619 · 🔗 tipo de margen de una cripto en tu cuenta («cross» o «isolated»); null si no se puede saber (entonces no se abre)
export async function margenDe(yo, coin) { try { const d = await info({ type: "activeAssetData", user: yo, coin }), t = d && d.leverage && d.leverage.type; return t === "cross" || t === "isolated" ? t : null; } catch (e) { return null; } }
export const esStopO = (o) => /^stop (market|limit)$/i.test(String((o && o.orderType) || "").trim());
export async function quitaHuerfanos(yo, PK, idx, misStops) { const mios = new Set(Array.isArray(misStops) ? misStops : []); if (!mios.size) return { ok: true, n: 0, quedan: [] };
  let ab, oo; try { ab = posDe(await info({ type: "clearinghouseState", user: yo })).map((x) => x.position).filter((p) => +p.szi !== 0); oo = ordDe(await info({ type: "frontendOpenOrders", user: yo })); } catch (e) { return { ok: false, n: 0, quedan: [...mios] }; }
  const canc = oo.filter((o) => esStopO(o) && mios.has(o.oid) && !ab.some((p) => p.coin === o.coin) && idx.has(o.coin)).map((o) => ({ a: idx.get(o.coin).a, o: o.oid }));
  if (canc.length) await exchange({ type: "cancel", cancels: canc }, PK).catch(() => {});
  let vivas = canc; if (canc.length) try { const o2 = ordDe(await info({ type: "frontendOpenOrders", user: yo })); vivas = canc.filter((x) => o2.some((o) => o.oid === x.o)); } catch (e) {}
  const fuera = new Set(canc.filter((x) => !vivas.includes(x)).map((x) => x.o));
  return { ok: !vivas.length, n: fuera.size, quedan: oo.filter((o) => mios.has(o.oid) && !fuera.has(o.oid)).map((o) => o.oid) }; }
export const ordDe = (oo) => { if (!Array.isArray(oo)) throw new Error("lista de órdenes incompleta"); return oo; };
// #587 · auditoría #586 (C-01/C-02): solo una respuesta HTTP 2xx cuenta. Un 5xx (aunque traiga texto dentro) es DESCONOCIDO: ni confirma ni rechaza.
const http2xx = (res) => !!res && +res.http >= 200 && +res.http < 300;
async function ponStop(a, lado, entrada, sz, szd, pk, dist = STOP_EMERG) { const os = ordenStop(a, lado, entrada, sz, szd, dist); PUESTOS.push({ a, side: os.b ? "B" : "A", sz: +os.s, trig: +os.t.trigger.triggerPx });
  const res = await exchange({ type: "order", orders: [os], grouping: "na" }, pk);
  // v465 · solo cuenta como puesto si Hyperliquid lo CONFIRMA de forma explícita (en espera de activarse, en el libro o ejecutado); una respuesta incompleta no vale
  const st = http2xx(res) && res.j && res.j.status === "ok" && res.j.response && res.j.response.data && res.j.response.data.statuses && res.j.response.data.statuses[0]; return !!(st && !st.error && (st === "waitingForTrigger" || st.waitingForTrigger || st.resting || st.filled)); }
// #596 · auditoría #594 (ALTO-01): la entrada y su stop JUNTOS en una sola acción («normalTpsl»): Hyperliquid pone el stop en cuanto se llena la
//   entrada, así que si el proceso muere justo después del fill la posición YA tiene stop. Si Hyperliquid rechaza el envío conjunto, se apunta y se
//   vuelve al sistema de siempre (stop aparte, al momento). El stop conjunto solo cuenta si luego se VE puesto con el tamaño exacto.
export const TPSL_JUNTOS = true;
export const REINTENTOS = 2, REINTENTO_MS = 12e3, SIN_PAREJA = /could not immediately match/i;   /* #712 */
async function mandar(o, pk, hijo = null) { const res = await exchange({ type: "order", orders: hijo ? [o, hijo] : [o], grouping: hijo ? "normalTpsl" : "na" }, pk, !o.r);
  const SS = http2xx(res) && res.j && res.j.status === "ok" && res.j.response && res.j.response.data && res.j.response.data.statuses, st = SS && SS[0], s1 = hijo && SS ? SS[1] : null;
  const hijoOk = !!(s1 && !s1.error && (s1 === "waitingForTrigger" || s1.resting || s1.waitingForTrigger)), tpslMal = !!(hijo && http2xx(res) && ((res.j && res.j.status === "err" && /tpsl|group/i.test(String(res.j.response))) || (st && st.error && /tpsl|group/i.test(String(st.error)))));
  if (st && st.filled) return { ok: true, px: +st.filled.avgPx, sz: +st.filled.totalSz, hijoOk };
  // v479 · RECHAZO EXPLÍCITO = Hyperliquid dice que no (error en la orden, o la acción entera devuelta con «err»). Cualquier otra cosa (HTTP 5xx, sin respuesta,
  //   «ok» sin estado de la orden…) es un resultado DESCONOCIDO: la orden podría haberse ejecutado.
  const rechazo = http2xx(res) && !!((st && st.error) || (res.j && res.j.status === "err"));
  return { ok: false, rechazo, tpslMal, err: st && st.error ? String(st.error).slice(0, 120) : res.j && res.j.response ? String(res.j.response).slice(0, 120) : "HTTP " + res.http + " " + String(res.t).slice(0, 100) }; }

// ---------- datos en directo: las mismas series que usa el laboratorio (velas de 1 h + financiación) ----------
export const radarDe = (S) => ({ t: Date.now(), q: S.reduce((a, z) => a + (+z.q || 0), 0), m: S.filter((z) => (z.sinF || []).length).map((z) => { const l = z.sinF.filter((c) => (z.a || []).includes("▲" + c)).length; return { f: z.filtro || null, l, c: z.sinF.length - l }; }) });
// v1.0 · 💾 CACHÉ EN VIVO (rama pública hl-vivo: solo velas y financiación de mercado de las criptos del laboratorio, nada tuyo).
//   Con ~100 criptos, pedir cada hora las 1.200 velas y su financiación de todas pasaría del límite de Hyperliquid (unos 15 min de espera).
//   Se guarda lo descargado y cada hora solo se piden las últimas VIVO_REFRESCO horas (si la caché es de hace poco); si no, la serie entera.
//   Si el tiempo de datos (VIVO_MIN) se acaba, las criptos que falten no dan señal esta hora (BTC va siempre la primera).
export const VIVO_RAMA = "hl-vivo", VIVO_ARCH = "hl-vivo.json.gz", VIVO_REFRESCO = 3, VIVO_MIN = 6;
async function leeVivo() { try { const r = await leeGit(VIVO_RAMA, VIVO_ARCH, 30000); if (!r.ok) return {};
    const { gunzipSync } = await import("node:zlib"), j = cacheValida(JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"))); return (j && j.c) || {}; } catch (e) { return {}; } }
async function guardaVivo(c) { if (deps.guardaVivo) return deps.guardaVivo(c); if (!TOKEN || !Object.keys(c).length) return false;
  try { const { gzipSync } = await import("node:zlib"), sh = (x) => execSync(x, { stdio: "pipe", encoding: "utf8" }), pub = path.join(process.cwd(), ".pubhlvivo"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub);
    writeFileSync(path.join(pub, VIVO_ARCH), gzipSync(Buffer.from(JSON.stringify({ v: 1, t: new Date().toISOString(), c })))); const g = (x) => sh(`git -C "${pub}" ${x}`);
    g(`init -q -b ${VIVO_RAMA}`); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add " + VIVO_ARCH); g('commit -q -m "datos en vivo"');
    for (let i = 0; i < 2; i++) { try { g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git ${VIVO_RAMA}`); return true; } catch (e) { await sleep(2000); } } } catch (e) {} return false; }
// #708 · 🌙 LA FINANCIACIÓN SE BAJA ANTES (a menos cuarto) y a la hora en punto solo falta la última vela: la mitad de peticiones, así caben TODAS.
//   La financiación de la hora h se paga AL EMPEZAR esa hora, así que a menos cuarto ya se conoce y no vuelve a cambiar. Si la preparación no se
//   ha hecho, la hora en punto la pide como siempre. La copia guarda siempre la historia larga que ya tenga (cambiar de método no obliga a bajar todo).
//   finF = hasta dónde se GUARDA la financiación (una hora más que las velas); las señales solo miran horas anteriores a «fin».
const cacheAlDia = (e, fin) => { if (!e || !Array.isArray(e.k)) return 0; for (let i = e.k.length - 1; i >= 0; i--) if (Array.isArray(e.k[i]) && +e.k[i][0] > 0) { const u = +e.t0 + i * H; return u >= fin - 48 * H ? u : 0; } return 0; };
// #788 · 👂 velas en directo: las deja runner/vivo.mjs en un archivo de esta misma máquina. Solo valen si son de la hora que se acaba de cerrar; si no, se piden como siempre
let VD = null; export function velasDirecto(fin) { if (!VD) { VD = { fin: 0, velas: {}, n: 0 }; const a = env("VELAS_VIVO"); if (a) try { const j = JSON.parse(readFileSync(a, "utf8")); if (j && Number.isFinite(+j.fin) && j.velas && typeof j.velas === "object") VD = { fin: +j.fin, velas: j.velas, n: 0 }; } catch (e) {} } return VD.fin === fin ? VD.velas : null; }
export const _olvidaDirecto = () => { VD = null; };
export function velaDirecta(c, fin) { const v = velasDirecto(fin), x = v && Object.hasOwn(v, c) ? v[c] : null; return Array.isArray(x) && x.length === 6 && +x[0] === fin - H && x.every(Number.isFinite) && x[1] > 0 && x[2] >= 0 && x[5] > 0 && x[4] > 0 && x[3] >= Math.max(x[1], x[5]) && x[4] <= Math.min(x[1], x[5]) ? x : null; }
// cada cripto se vuelve a pedir entera a Hyperliquid una vez cada 6 h (en la preparación), por si alguna vela se hubiera corregido después
const tocaRepaso = (c, fin) => env("REPASA_VELAS") === "1" && ([...c].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 997, 7) + fin / H) % 6 === 0;
async function velasDe(c, dk, ini, fin, k) { const v = await info({ type: "candleSnapshot", req: { coin: c, interval: "1h", startTime: dk, endTime: fin - 1 } }); for (const x of v || []) if (+x.t < fin && +x.t >= ini) k.set(+x.t, [+x.c, +x.v || 0, +x.h, +x.l, +x.o || 0]); }
async function serie(c, fin, e, vel = VELAS, prep = false) {
  const ini = fin - vel * H, iniG = fin - VELAS_LARGO * H, finF = fin + H, tope = prep ? finF : fin;
  let z = null; if (e) { const m = desdeCache(e), { k, f } = m; for (const t of [...k.keys()]) if (t < iniG || t >= fin) k.delete(t); for (const t of [...f.keys()]) if (t < iniG || t >= finF) f.delete(t);
    const uk = k.size ? Math.max(...k.keys()) : 0, uf = f.size ? Math.max(...f.keys()) : 0;
    if (uk >= fin - 48 * H && (vel <= VELAS || Math.min(...k.keys()) <= ini + 48 * H)) z = { k, f, uk, uf: uf >= fin - 48 * H && (vel <= VELAS || Math.min(...f.keys()) <= ini + 48 * H) ? uf : 0 }; }
  const k = z ? z.k : new Map(), f = z ? z.f : e && e.semF ? desdeCache({ ...e, k: [] }).f : new Map();
  for (const t of [...f.keys()]) if (t < iniG || t >= finF) f.delete(t);
  const uf = z ? z.uf : f.size && Math.max(...f.keys()) >= fin - 48 * H && Math.min(...f.keys()) <= ini + 48 * H ? Math.max(...f.keys()) : 0;
  const dv = !prep && z && z.uk >= fin - 2 * H ? velaDirecta(c, fin) : null; if (dv) { k.set(fin - H, [dv[1], dv[2], dv[3], dv[4], dv[5]]); VD.n++; }   /* #788 · solo si no falta ninguna hora de en medio */
  else if (prep && z && tocaRepaso(c, fin)) await velasDe(c, Math.max(ini, Math.min(z.uk, fin - 8 * H)), ini, fin, k).catch(() => {});
  else if (!(prep && z)) await velasDe(c, z ? Math.max(ini, z.uk - VIVO_REFRESCO * H) : ini, ini, fin, k);   /* en la preparación, las que ya están guardadas no piden velas: la última aún no ha cerrado */
  if (uf < tope - H) { let t = uf ? Math.max(ini, uf - VIVO_REFRESCO * H) : ini; /* v475 · la financiación de TODA la ventana (antes solo las últimas 500 h; lo anterior contaba como 0) */ for (let g = 0; g < Math.max(4, Math.ceil(vel / 500) + 1) && t < tope; g++) { const r = await info({ type: "fundingHistory", coin: c, startTime: t }); if (!r || !r.length) break; for (const x of r) { const h = Math.floor(+x.time / H) * H; if (h < finF) f.set(h, +x.fundingRate); } const last = +r[r.length - 1].time; if (last <= t || last >= tope - H) break;   /* ya está la última hora: no se pide otra página vacía */ t = last + 1; } }
  return { k, f };
}
const guardaSerie = (d, fin) => aCache("hl", d.k, d.f, fin - VELAS_LARGO * H, fin + H);
// #708 · 🌱 SEMILLA: la historia que el laboratorio ya tiene guardada (rama pública hl-datos). Solo se lee si falta alguna cripto en la copia en vivo.
//   Velas: solo las que son de Hyperliquid (las de OKX no se mezclan, se piden a Hyperliquid). Financiación: siempre es de Hyperliquid.
async function siembra(CA, faltan) { if (!faltan.length) return CA; try { const r = await F(`https://raw.githubusercontent.com/${REPO}/hl-datos/hl-datos.json.gz?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) }); if (!r.ok) return CA;
    const { gunzipSync } = await import("node:zlib"), j = cacheValida(JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"))); if (!j) return CA; const o = { ...CA };
    for (const c of faltan) { const e = j.c[c]; if (e) o[c] = e.s === "hl" ? e : { ...e, s: "hl", k: [], semF: 1 }; } return o; } catch (e) { return CA; } }
// v475 · 🕳️ INTEGRIDAD DE LOS DATOS EN VIVO (los mismos controles que el laboratorio): al menos el 80 % de las velas, la ÚLTIMA vela presente,
//   como mucho 24 h seguidas sin velas, financiación presente desde el principio, sin huecos de más de 24 h y con un dato de las últimas 24 h.
//   Si una cripto no los cumple, NO da señal esta hora; si es BTC, no se abre nada (senalesVivas ya lo exige).
export const HUECO_VIVO = 24;
export function integridadViva(T, d) { if (!d || !d.k || !d.f) return { ok: false, motivo: "sin datos" }; { let nk = 0; for (const t of T) { const x = d.k.get(t); if (x && x[0] > 0) nk++; } if (nk < T.length * 0.8) return { ok: false, motivo: "faltan velas" }; }   /* #708 · se cuentan solo las de la ventana (la copia puede ser más larga) */
  const fin = T[T.length - 1]; if (!(d.k.get(fin) && d.k.get(fin)[0] > 0)) return { ok: false, motivo: "falta la última vela" };
  let hv = 0, hf = 0, mv = 0, mf = 0;   // huecos seguidos de velas y de financiación (la financiación cuenta también el hueco del principio)
  for (const t of T) { const x = d.k.get(t), f = d.f.get(t); if (x && x[0] > 0) hv = 0; else hv++; if (f != null && Number.isFinite(f)) hf = 0; else hf++; mv = Math.max(mv, hv); mf = Math.max(mf, hf); }
  if (mv > HUECO_VIVO) return { ok: false, motivo: `${mv} h seguidas sin velas` };
  if (mf > HUECO_VIVO) return { ok: false, motivo: `financiación: ${mf} h seguidas sin datos` };
  return { ok: true }; }
let VIVAS = null;   // #708 · cuántas criptos se han podido mirar en la última ronda (para la app)
// #708 · 🌙 PREPARACIÓN (vuelta de menos cuarto, sin claves ni órdenes: solo datos públicos): baja la financiación de todas y completa las que falten,
//   con historia larga. Si ya está hecha, no pide nada. Termina siempre antes de la hora en punto.
export const PREP_DESDE = 40, PREP_HASTA = 55, PREP_MIN = 8;
export async function prepara(ahora = Date.now(), t0 = T_PROCESO) { const m = new Date(ahora).getUTCMinutes(); if (m < PREP_DESDE || m >= PREP_HASTA) return null;
  const fin = Math.floor(ahora / H) * H, limite = Math.min(ahora + PREP_MIN * 60e3, fin + 57 * 60e3, t0 + 10 * 60e3);   /* nunca pasa de los 12 min que tiene la vuelta */
  let U = []; try { const r = await F(`https://raw.githubusercontent.com/${REPO}/caza-lab/caza-lab.json?t=${ahora}`, { signal: AbortSignal.timeout(20000) }); if (r.ok) { const j = await r.json(); U = Array.isArray(j.criptos) ? j.criptos.filter((c) => typeof c === "string") : []; } } catch (e) {}
  if (!U.length) return null; const CA0 = (await leeVivo()) || {}, sinCopia = U.filter((c) => !cacheAlDia(CA0[c], fin) || +CA0[c].t0 > fin - VELAS_LARGO * H + 48 * H), CA = await siembra(CA0, sinCopia), nueva = { ...CA0 }, sc = new Set(sinCopia);
  let ok = 0, cambia = false; for (const c of [...U].sort((a, b) => (a === "BTC" ? -1 : b === "BTC" ? 1 : sc.has(a) - sc.has(b)))) { if (Date.now() > limite) break;
    const e = CA[c]; if (!sc.has(c) && e.f && e.f[(fin - +e.t0) / H] != null && !tocaRepaso(c, fin)) { ok++; continue; }   /* ya preparada */
    try { const d = await serie(c, fin, e, VELAS_LARGO, true); if (!d.k.size) continue; nueva[c] = guardaSerie(d, fin); cambia = true; ok++; } catch (er) {} }
  if (cambia) await guardaVivo(nueva).catch(() => false); log(`🌙 Datos preparados para la hora en punto: ${ok} de ${U.length} criptos`); return { ok, de: U.length }; }
async function datosVivos(U, vel = VELAS, { parcial = false } = {}) {   /* #748 · parcial: solo unas pocas monedas; conserva la copia de las demás y no cuenta como «criptos miradas» */
  const fin = Math.floor(Date.now() / H) * H, T = []; for (let t = fin - vel * H; t < fin; t += H) T.push(t);
  const t0 = Date.now(), CA0 = (await leeVivo()) || {}, al = Object.fromEntries(U.map((c) => [c, cacheAlDia(CA0[c], fin)])), CA = await siembra(CA0, U.filter((c) => !al[c]));
  const nueva = parcial ? { ...CA0 } : Object.fromEntries(U.filter((c) => CA0[c]).map((c) => [c, CA0[c]]));   /* #619 · las que no dé tiempo a bajar (o fallen) conservan su copia: antes se borraban y la hora siguiente había que bajarlas enteras */
  // #708 · orden: BTC; luego las guardadas, primero la que lleva más tiempo sin actualizarse (la que se quedó fuera va antes); al final las que no tienen copia (cuestan más)
  const orden = [...U].sort((a, b) => (a === "BTC" ? -1 : b === "BTC" ? 1 : (al[a] || Infinity) - (al[b] || Infinity) || 0));
  const M = {}, fuera = []; let sinTiempo = 0; const cola = [...orden], una = async (q) => { const c = cola[q], ult = q >= orden.length; if (c !== "BTC" && Date.now() - t0 > VIVO_MIN * 60e3) { if (!ult) sinTiempo++; else fuera.push(c); return; }   /* #778 */
    let d; try { d = await serie(c, fin, nueva[c] && ult ? nueva[c] : CA[c], vel); } catch (e) { if (!ult) cola.push(c); else fuera.push(c); return; }   /* #708 · una segunda oportunidad al final (antes, un fallo de red la dejaba fuera la hora entera) */
    if (d.k.size || !nueva[c]) nueva[c] = guardaSerie(d, fin); const iv = integridadViva(T, d); if (!iv.ok) { if (!ult && iv.motivo === "falta la última vela") cola.push(c); else fuera.push(`${c} (${iv.motivo})`); return; }
    const C = new Float64Array(T.length), F = new Float64Array(T.length), V = new Float64Array(T.length), Hi = new Float64Array(T.length), Lo = new Float64Array(T.length), O = new Float64Array(T.length), R = new Uint8Array(T.length); let last = NaN, lastF = 0;
    T.forEach((t, i) => { const x = d.k.get(t); if (x && x[0] > 0) { R[i] = 1; O[i] = x[4] > 0 ? x[4] : last; last = x[0]; V[i] = x[1]; Hi[i] = x[2]; Lo[i] = x[3]; } else { Hi[i] = Lo[i] = O[i] = last; } C[i] = last; { const f = d.f.get(t); if (f != null && Number.isFinite(f)) lastF = f; F[i] = lastF; } });
    M[c] = { C, F, V, Hi, Lo, O, R, ultima: d.k.has(fin - H) }; };
  // #778 · de 3 en 3 (Bitcoin, solo y la primera): si Hyperliquid tarda en contestar, ya no se queda más de la mitad sin mirar. El tope de peticiones por minuto es el mismo
  let qS = 1; if (cola.length) await una(0); await Promise.all([1, 2, 3].map(async () => { while (qS < cola.length) await una(qS++); }));   /* #596 · R = 1 en las horas con vela DE VERDAD (no rellenada) */
  if (fuera.length) log(`Datos en vivo incompletos, sin señal esta hora: ${fuera.length} cripto${fuera.length === 1 ? "" : "s"}`);   /* v478 · registro público: solo cuántas */
  if (sinTiempo) log(`Datos en vivo: ${sinTiempo} cripto${sinTiempo === 1 ? "" : "s"} sin tiempo para descargarse esta hora (sin señal)`);
  if (!parcial) VIVAS = { n: U.filter((c) => M[c]).length, de: U.length, t: Date.now(), h: fin, sin: U.filter((c) => !M[c]) };   /* #778 · cuáles faltan (solo va en el estado cifrado) */ if (!parcial) log(`Criptos miradas esta hora: ${VIVAS.n} de ${VIVAS.de} (en ${Math.round((Date.now() - t0) / 1000)} s${VD && VD.n ? ` · ${VD.n} en directo` : ""})`);   /* #708 · solo cuántas */
  await guardaVivo(nueva).catch(() => false);
  return { T, M, U: U.filter((c) => M[c]), fin };
}

// #778 · 🔎 qué criptos no se pudieron mirar cada hora (así el agente sabe por qué no entró una señal). La segunda pasada corrige lo de su hora
export function apuntaSinMirar(prev, v) { const A = prev && Array.isArray(prev.L) ? prev : { t0: v.h || v.t, L: [] }, L = A.L.filter((x) => x && x.h !== v.h); if ((v.sin || []).length) L.push({ h: v.h, n: v.n, de: v.de, cs: v.sin.slice(0, 400) }); return { t0: A.t0, L: L.slice(-48) }; }
export const SEGUNDA_MIN = 40, faltaMucho = (v) => !!(v && !v.seg && +v.de > 0 && +v.n < +v.de * 0.9);   // segunda pasada: solo si faltó más de un 10 % y antes del minuto 40
// ---------- el método del podio ----------
// v435 · ⚙️ AJUSTES (rama hl-ctl, públicos: solo porcentajes y opciones, nunca importes)
export const CTL0 = { estado: "on", uso: 100, plazas: 0, freno: 0.5, puesto: 1, esp: false, recarga: true };
export function validaCtl(c, prev = CTL0) { const o = { ...CTL0, ...(prev || {}) }; c = c || {};
  if (["on", "pausa", "parado"].includes(c.estado)) o.estado = c.estado; if ([25, 50, 75, 100].includes(+c.uso)) o.uso = +c.uso;
  if ([0, 1, 2, 3, 4, 5].includes(+c.plazas)) o.plazas = +c.plazas; if ([0.25, 0.35, 0.5].includes(+c.freno)) o.freno = +c.freno; if ([1, 2, 3].includes(+c.puesto)) o.puesto = +c.puesto; if (typeof c.esp === "boolean") o.esp = c.esp; o.esp = o.esp === true; if (["podio", "tendencia", "trailing"].includes(c.motor)) o.motor = c.motor;   /* #629 · 🧭 motor */ if (typeof c.recarga === "boolean") o.recarga = c.recarga; o.recarga = o.recarga !== false;
  /* v2.0 · #567 · 🔓 rearme del freno: una fecha (no futura); solo cuenta si es más nueva que la guardada */ if (typeof c.rearme === "string" && Date.parse(c.rearme) > 0 && Date.parse(c.rearme) <= Date.now() + 10 * 60e3 && !(Date.parse(o.rearme) >= Date.parse(c.rearme))) o.rearme = new Date(Date.parse(c.rearme)).toISOString();
  /* #621 · 🤝 «son del bot»: botón aparte para adoptar posiciones que el bot no reconoce (antes bastaba con tocar CUALQUIER ajuste, p. ej. Pausa) */ if (typeof c.adopta === "string" && Date.parse(c.adopta) > 0 && Date.parse(c.adopta) <= Date.now() + 10 * 60e3 && !(Date.parse(o.adopta) >= Date.parse(c.adopta))) o.adopta = new Date(Date.parse(c.adopta)).toISOString(); return o; }   /* v1.0 · 🎲 esp = modo especulativo */
// v460 · 🔒 FALLA CERRADO: si no se pueden leer TUS ajustes, se devuelve ok:false (nunca los de fábrica). Quien llama decide: no abrir nada.
// v461 · solo valen unos ajustes COMPLETOS y dentro de rango (nada se rellena con los de fábrica)
export const ctlCompleto = (j) => !!j && typeof j === "object" && ["on", "pausa", "parado"].includes(j.estado) && [25, 50, 75, 100].includes(+j.uso) && [0, 1, 2, 3, 4, 5].includes(+j.plazas) && [0.25, 0.35, 0.5].includes(+j.freno) && [1, 2, 3].includes(+j.puesto);
// #580 · 🛑 «Cerrar todo» esperaba a la hora siguiente: la ronda que lanza el botón leía los ajustes por raw.githubusercontent.com, que puede tardar
//   en enseñar lo recién guardado (el 11/12 leyó «activo» 10 s después de guardar «parado»). Ahora se leen por la API de GitHub (al momento) y, si la
//   ronda sabe la hora del guardado que la ha lanzado (CTL_T), espera hasta verlo. Si la API falla, se usa raw como antes.
export async function leeCtl(despues = null) { const quiere = despues ? Date.parse(despues) : NaN; let ult = null;
  for (let i = 0; i < (Number.isFinite(quiere) ? 8 : 3); i++) { try {
    let r = null; if (TOKEN) { try { r = await F(`https://api.github.com/repos/${REPO}/contents/ctl.json?ref=hl-ctl`, { headers: { Accept: "application/vnd.github.raw+json", Authorization: "Bearer " + TOKEN }, signal: AbortSignal.timeout(15000) }); if (!r.ok) r = null; } catch (e) { r = null; } }
    if (!r) r = await F(`https://raw.githubusercontent.com/${REPO}/hl-ctl/ctl.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
    if (r.ok) { const j = await r.json(); if (!ctlCompleto(j)) return { ok: false, motivo: "tus ajustes guardados están incompletos o no son válidos" };
      const o = { ok: true, ctl: validaCtl({}, j) }; if (!Number.isFinite(quiere) || Date.parse(j.t) >= quiere - 1000) return o; ult = o; }
    else if (r.status === 404) return { ok: false, motivo: "no hay ajustes guardados" }; } catch (e) {} await deps.espera(Number.isFinite(quiere) ? 4000 : 1500 * (i + 1)); }
  // #587 · auditoría #586 (C-03): si esta ronda la lanzó un guardado (CTL_T) y ese guardado aún no se ve, NO se usan los ajustes viejos como si fueran
  //   los buenos (un «activo» viejo podía pisar el «parado» recién guardado): ajustes no leídos → no se abre nada; la ronda siguiente ya los verá.
  if (ult) return { ok: false, motivo: "los ajustes que acabas de guardar aún no se ven" }; return { ok: false, motivo: "no se han podido leer los ajustes" }; }
export function filtraVersiones(c, vs0) { const vs = { ...(vs0 && typeof vs0 === "object" ? vs0 : {}) }, v = c && c._v && typeof c._v === "object" ? c._v : {}, out = {}, ahora = Date.now();
  for (const [k, val] of Object.entries(c || {})) { if (k === "_v") continue; const conV = Number.isFinite(+v[k]) && +v[k] > 0, t = conV ? Math.min(+v[k], ahora + 10 * 60e3) : Math.max(ahora, (+vs[k] || 0) + 1);   /* sin versión (Telegram, app vieja): siempre vale */
    if (conV && +vs[k] >= t) continue; out[k] = val; vs[k] = t; }
  return { c: out, vs }; }
// #621 · 🔐 la hora del guardado que lanza una ronda («Parar») solo vale si llega FIRMADA con tu contraseña (orden cifrada de hl-ctl.yml). Una hora
//   suelta y sin firmar se ignora: con una hora inventada, cualquiera que pudiera lanzar tareas podía dejar al bot sin abrir nada esa hora.
export async function ctlTFirmado() { const t = env("CTL_T"), o = env("ORDEN"); if (!t && !o) return null;
  if (o) { const { abreOrden } = await import("./real-cfg.mjs"), O = await abreOrden(o, [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")], ["ronda"]); if (O.ok && typeof O.j.ctl_t === "string" && Date.parse(O.j.ctl_t) > 0) return O.j.ctl_t; }
  if (t) log("Hora de guardado sin firmar: la ignoro (uso los ajustes guardados)."); return null; }
export async function guardaAjustes() { let c = {};
  // #619 · 🔐 el cambio llega CIFRADO con tu contraseña (lo cifra la app o el /parar de Telegram); uno en claro o caducado no se guarda
  { const { abreOrden } = await import("./real-cfg.mjs"), O = await abreOrden(env("CAMBIO"), [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")], ["ajustes"]);
    if (!O.ok) { log("Ajuste rechazado: " + O.err); throw new Error("ajuste rechazado: " + O.err); }
    c = O.j.cambio; if (!c || typeof c !== "object" || Array.isArray(c)) { log("Ajuste no válido."); throw new Error("ajuste no válido"); } }
  // v460 · nunca se escriben ajustes encima de los tuyos sin haberlos leído bien (si no existen todavía, se parte de «en pausa»)
  const lc = await leeCtl(); if (!lc.ok && lc.motivo !== "no hay ajustes guardados") { log("No he podido leer tus ajustes actuales: NO guardo nada para no pisarlos. Vuelve a intentarlo en un momento."); throw new Error("ajustes no leídos"); }
  // v2.0 · #567 · 🧾 VERSIONES POR AJUSTE (3.ª auditoría, punto 3): la app manda con cada ajuste la hora en que lo pulsaste (c._v). Un cambio MÁS VIEJO que
  //   el que ya está guardado se ignora: un «Parar» o un «Activo» reenviado desde otro móvil (o atascado en GitHub) no pisa uno más nuevo.
  const base = lc.ok ? lc.ctl : { ...CTL0, estado: "pausa" }, { c: c2, vs } = filtraVersiones(c, base.vs);
  const o = { ...validaCtl(c2, base), vs, t: new Date().toISOString() };
  const ign = Object.keys(c).filter((k) => k !== "_v" && !(k in c2)); if (ign.length) log(`Cambios ignorados por ser más viejos que los guardados: ${ign.join(", ")}`);
  try { if (process.env.GITHUB_OUTPUT && o.estado === "parado" && "estado" in c2) { const { encrypt } = await import("./real-cfg.mjs"), ord = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "ronda", ctl_t: o.t, t: new Date().toISOString() }), env("REAL_VIEW_PASS"))) });   /* #621 · 🔐 firmada */
    _apD(process.env.GITHUB_OUTPUT, "parado=1\nctl_t=" + o.t + "\norden=" + ord + "\n"); } } catch (e) {}   // solo entonces se cierra todo al momento
  if (!TOKEN) { log(JSON.stringify(o)); throw new Error("falta el token de GitHub: los ajustes NO se han guardado"); }   // v468 · nunca un «guardado» que no lo es
  const sh = (x) => execSync(x, { stdio: "pipe", encoding: "utf8" }), pub = path.join(process.cwd(), ".pubhlctl"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, "ctl.json"), JSON.stringify(o));
  const g = (x) => sh(`git -C "${pub}" ${x}`); g("init -q -b hl-ctl"); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add ctl.json"); g(`commit -q -m "ajustes hyperliquid"`);
  for (let i = 0; i < 4; i++) { try { g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git hl-ctl`); log(`Ajustes guardados: ${o.estado} · usa ${o.uso} % · posiciones ${o.plazas || "auto"} · freno −${o.freno * 100} % · método n.º ${o.puesto}`); return; } catch (e) { await sleep(3000); } }
  throw new Error("no he podido guardar los ajustes (4 intentos)"); }   // v467 · que GitHub marque la ejecución como fallida y llegue el aviso: nunca un «guardado» (ni un rearme del freno) que no lo es
// v467 · 🧊 cuarentena ESTRICTA: solo la pasa un método con cuar.ok === true o cuar.exento === true; sin datos de cuarentena = NO (y nunca se tira del podio antiguo)
// v1.0 · R6-11 · valor (a precio de compra, en USDC) de lo que tengas en Spot que NO sea USDC: si cambias USDC por otra cripto, sigue siendo tu dinero
// v2.0 · #562 · (auditoría externa, punto 7) las criptos en Spot se valoran a precio ACTUAL (cantidad × precio de su par contra USDC);
//   antes con su precio de compra (entryNtl), que podía inflar la cuenta y retrasar el freno. Si no hay precio de una, se usa el de compra (como antes).
export const preciosSpot = (meta) => { const out = {}; try { const [m, ctx] = Array.isArray(meta) ? meta : []; const U = (m && m.universe) || [];
  U.forEach((u, i) => { if (!u || !Array.isArray(u.tokens) || u.tokens[1] !== 0) return; const c = ctx && ctx[u.index != null ? u.index : i] || ctx && ctx[i], px = +(c && (c.markPx || c.midPx)); if (px > 0 && out[u.tokens[0]] == null) out[u.tokens[0]] = px; }); } catch (e) {} return out; };
// v2.0 · #567 · 3.ª auditoría, punto 12: si una cripto de Spot no tiene precio actual, su valor de compra puede inflar la cuenta y retrasar el freno.
//   Devuelve lo que valen (a precio de compra) las que no tienen precio. Si es más del 5 % de la cuenta, NO se abre nada nuevo esa hora.
export const spotSinPrecio = (bal, px = {}) => (Array.isArray(bal) ? bal : []).filter((b) => b && !/^USDC$/i.test(b.coin) && +b.total > 0 && !(px && +px[b.token] > 0)).reduce((a, b) => a + (+b.entryNtl > 0 ? +b.entryNtl : 0), 0);
export const valorSpotOtros = (bal, px = {}) => (Array.isArray(bal) ? bal : []).filter((b) => b && !/^USDC$/i.test(b.coin) && +b.total > 0).reduce((a, b) => { const p = px && +px[b.token]; return a + (p > 0 ? +b.total * p : +b.entryNtl > 0 ? +b.entryNtl : 0); }, 0);
// v2.0 · #563 · 🧊 solo cuentan los métodos que han pasado DE VERDAD la cuarentena de 21 días con datos nuevos (cuar.ok === true); los exentos antiguos, no.
// v2.0 · #565 · decisión del usuario («quiero que siga operando, al menos 1»): mientras NINGUNO la haya pasado, el bot sigue al PROVISIONAL,
//   que es el n.º 1 del podio del momento (caza-lab.mjs → eligeProvisional, con su caducidad de la #562). En cuanto uno pase la cuarentena, solo esos.
//   Lo hace más seguro que antes el examen endurecido de la #564 (0 de 16 mercados al azar aprueban algo).
export const cuarentenaOk = (z) => !!(z && z.cuar && typeof z.cuar === "object" && z.cuar.ok === true);
// v2.0 · #567 · 3.ª auditoría, punto 1: TODA orden pendiente que pueda abrir o aumentar una posición (no reduceOnly), también las condicionales,
//   cuenta para el tope de exposición. Si alguna no se puede valorar (sin precio), ok = false y no se abre ni recarga nada.
export function exposicionPendiente(oo, mids = {}) { let v = 0, ok = Array.isArray(oo);
  for (const o of ok ? oo : []) { if (!o || o.reduceOnly === true) continue; const px = +o.limitPx > 0 ? +o.limitPx : +o.triggerPx > 0 ? +o.triggerPx : +mids[o.coin], x = Math.abs(+o.sz) * px;
    if (!(Number.isFinite(x) && px > 0)) { ok = false; continue; } v += x; }
  return { v, ok }; }
// #680 · 💶 DECISIÓN DEL USUARIO (20/12/2026, avisado del riesgo): el dinero real sigue al n.º 1 del podio YA, sin esperar a la cuarentena, y con
//   fiabilidad mínima 1,5 (igual que el laboratorio) en vez de 3. Primero los que ya han pasado su cuarentena; si no hay, el n.º 1 aprobado.
export const SIN_CUARENTENA_REAL = true, T_REAL = 1.5, T_SALIDA_REAL = 1.2;   /* #685 · el que ya sigue no se suelta hasta bajar de 1,2 (como el podio) */
export const CRITERIOS_REAL = Object.freeze({ ...CRITERIOS_EXAMEN, t: T_REAL });
// #712 · 🧊 SUSPENDER la cuarentena SÍ quita el dinero real (decisión del usuario 22/12): no se espera a que la pase, pero si la termina y no la pasa
//   (sus días cumplidos con sus operaciones mínimas, o el doble de días sin llegar a ellas), el bot deja de seguirlo. Misma regla que el laboratorio (provFalla).
export const suspendeCuar = (x) => { const c = x && x.cuar; if (!c || typeof c !== "object" || c.ok === true) return false; const d = +c.dias || 0, D = +c.dmin || 30; return d >= 2 * D || (d >= D && (+c.n || 0) >= (+c.min || Infinity)); };
export function listaReal(aprobadas) { const A = (Array.isArray(aprobadas) ? aprobadas : []).filter((x) => !suspendeCuar(x)), R = A.filter(cuarentenaOk); if (R.length) return R; const P = A.filter((z) => z && z.cuar && typeof z.cuar === "object" && z.cuar.provisional === true && z.cuar.exento === true).slice(0, 1); return P.length ? P : SIN_CUARENTENA_REAL ? A.slice() : []; }
// #680 · en el orden del PODIO (el n.º 1 es el que ve el usuario arriba), no en el orden en que se aprobaron
export function ordenPodio(L) { const A = (L && Array.isArray(L.aprobadas) ? L.aprobadas : []).slice(), pos = new Map(); [...((L && L.podio) || []), ...((L && L.podioTr) || [])].forEach((x, i) => { if (x && x.k != null && !pos.has(x.k)) pos.set(x.k, i); }); return A.map((x, i) => ({ x, i })).sort((p, q) => (pos.has(p.x && p.x.k) ? pos.get(p.x.k) : 1e6 + p.i) - (pos.has(q.x && q.x.k) ? pos.get(q.x.k) : 1e6 + q.i)).map((z) => z.x); }
// #653 · puerta de producción: ningún candidato alternativo de caza-lab.json o investigador.json puede operar dinero real
//   sin cumplir directamente CRITERIOS de examen.mjs (t ≥ 3, n ≥ 30, pf ≥ 1, ret > 0, caída < 30 %, costes dobles > 0),
//   aunque aprobaciones.json esté vacío y aunque el laboratorio o el investigador usen umbrales distintos.
export function cumpleProduccion(x, C = CRITERIOS_REAL) {   /* #680 · t ≥ 1,5 (antes 3) */
  if (!x || typeof x !== "object") return false;
  const o = x.o && typeof x.o === "object" ? x.o : x.ex && x.ex.oc && typeof x.ex.oc === "object" ? x.ex.oc : null;
  if (!o) return false;
  const n = +o.n, t = +o.t, pf = +o.pf, ret = +o.ret;
  const dd = Math.abs(+(o.dd ?? (x.is && x.is.dd) ?? (x.ex && x.ex.is && x.ex.is.dd) ?? NaN));
  const c2 = +(x.c2 && x.c2.ret != null ? x.c2.ret : x.ex && x.ex.c2 && x.ex.c2.ret != null ? x.ex.c2.ret : o.c2ret ?? NaN);
  return Number.isFinite(n) && n >= C.n
    && Number.isFinite(t) && t >= C.t
    && Number.isFinite(pf) && pf >= C.pf
    && Number.isFinite(ret) && ret > 0
    && Number.isFinite(dd) && dd < C.ddMax
    && Number.isFinite(c2) && c2 > 0;
}
// v1.0 · 🎲 MODO ESPECULATIVO (26/11/2026, pedido expresamente por el usuario: «todo SUPER agresivo»): mientras NINGÚN método haya pasado la
//   cuarentena, en vez de no operar se siguen a la vez los 3 mejores «casi aprobados» del laboratorio (ideas distintas), los que en la parte
//   OCULTA del examen ganaron con bastantes operaciones. No han superado la prueba contra la suerte: es más arriesgado. Siguen todos los frenos.
export const ESP_N = 3;
export const MAX_CORTOS = +process.env.HL_MAX_CORTOS > 0 ? +process.env.HL_MAX_CORTOS : 5;   // #623 · 🛡️ como mucho N cortos a la vez · #700 de 3 a 5 (decisión del usuario: mercado bajista, casi todo serán cortos)
// v1.0 · #514 · «usable»: un método cuya receta de IA ya no existe NO se puede calcular → antes se saltaba en silencio y el bot vigilaba con 2 de 3;
//   ahora se elige el siguiente, para vigilar SIEMPRE con 3 que funcionen
export function iaUsable(IA) { const ids = new Set((IA || []).map((r) => r && r.id)); return (x) => !!x && !!x.g && (!x.g.ia || ids.has(x.g.ia)) && (!x.g.iab || ids.has(x.g.iab)); }
// v1.0 · #520 · 🔄 de las «casi» del laboratorio solo valen las examinadas con datos de los últimos 3 días (cifras frescas, no las del día en que se encontraron)
export const CASI_FRESCA_MS = 3 * 864e5;
export const casiFresca = (x, ahora = Date.now()) => !(x && +x.v >= 466) || (!!x.tb && ahora - Date.parse(x.tb) < CASI_FRESCA_MS);
// v1.0 · #543 · 🏆 PODIO QUE NO SALTA POR NADA: cada ronda mira lo que hay y solo cambia un método si otro lo SUPERA claramente (+3 puntos en los
//   últimos 6 meses). Los que ya estaban siguen mientras sigan siendo válidos. «ant» = los que se usaron la última vez (lo guarda el bot en su estado).
export const ESP_MARGEN = 0.03;
// #619 · 🏷️ ETIQUETA ESTABLE de cada método (auditoría externa, crítico 2): la de un invento del investigador llevaba DENTRO sus umbrales («th»),
//   que se recalculan cada 4 horas: el mismo método salía con etiquetas distintas y sus operaciones reales nunca se sumaban (ni 20 para contar,
//   ni 30 para apartarlo). Ahora un invento es siempre «inv:» + la huella de su fórmula (la misma que usa el investigador). Las etiquetas viejas
//   guardadas se traducen al leerlas. Los métodos del laboratorio clásico no llevan umbrales: su etiqueta no cambia.
export const kEstable = (k) => { const s = String(k == null ? "" : k); if (!s.startsWith("esp:{")) return k;
  try { const g = JSON.parse(s.slice(4)), r = g && g.inv ? FX.valida(g.inv) : null; if (r) return "inv:" + FX.clave(r); } catch (e) {} return k; };
export const identEsp = (x) => (x && x.ik) || kEstable("esp:" + JSON.stringify(x && x.g));
// #619 · 💸 financiación de cada operación real, IGUAL que en la app (#617): Hyperliquid junta los pagos antiguos en UNA fila por día (a las 00:00,
//   con «nSamples»); esa fila se reparte entre las operaciones de esa moneda según las horas que estuvo abierta cada una ese día. Las de cada hora, a la suya.
// #621 · y con las que SIGUEN ABIERTAS: una fila del día se reparte también con ellas (antes se cargaba entera a la cerrada), y un pago de cada hora va
//   primero a la operación abierta EN ESE MOMENTO; el margen de 1 minuto solo si no hay ninguna (antes podía ir a la que cerró 30 s antes).
export function financiacion(ops, funding, abiertas = []) { const out = new Map(ops.map((o) => [o.c + "@" + o.t0, 0])), H1 = 3600e3, todas = [...ops, ...(abiertas || [])];
  const suma = (o, v) => { const k = o.c + "@" + o.t0; if (out.has(k)) out.set(k, out.get(k) + v); };
  for (const z of Array.isArray(funding) ? funding : []) { const d = z && z.delta; if (!d) continue; const v = +d.usdc || 0, t = +z.time, ns = +d.nSamples || 1, os = todas.filter((o) => o.c === d.coin); if (!os.length || !v) continue;
    if (ns > 1) { const t1 = t + 24 * H1, w = os.map((o) => Math.max(0, Math.min(o.t1, t1) - Math.max(o.t0, t))), W = w.reduce((a, b) => a + b, 0); if (W > 0) os.forEach((o, i) => suma(o, (v * w[i]) / W)); }
    else { const o = os.find((o) => t >= o.t0 && t <= o.t1) || os.find((o) => !o.abierta && t >= o.t0 && t <= o.t1 + 60e3); if (o) suma(o, v); } }
  return out; }
// #580 · la «idea» de un método es su primera pieza SIN las comillas «»: «Ruptura X» y «Ruptura X + Carry Cross» (variante de la misma receta, con
//   las mismas operaciones) contaban como ideas distintas porque el « + » iba dentro de las comillas, y el podio llevaba dos casi iguales.
export const ideaEsp = (x) => String((x && x.n) || "").replace(/[«»]/g, "").split(" + ")[0].trim();
// #581 · 🏆 PODIO ESPECULATIVO ORDENADO POR EL EXAMEN OCULTO (lo pidió el usuario el 13/12): solo entran los que GANAN en el examen oculto (los últimos
//   3 meses, que no se usaron para crearlos) con al menos 20 operaciones y ganando más de lo que pierden, después de costes; y van primero los que
//   mejor van en él. Antes se ordenaban por los últimos 6 meses (que ya incluían esos 3) y uno podía estar en el podio perdiendo en el examen.
//   El que ya está solo se cambia si otro le supera claramente (3 puntos). El examen de verdad para aprobar con dinero «demostrado» no cambia.
export const OC_MIN_N = 20;
export const ocR = (x) => (x && x.o && Number.isFinite(+x.o.ret) ? +x.o.ret : -Infinity);
// #583 · 🎯 ORDEN POR CONFIANZA (13/12, el usuario: «lo mejor para mi dinero»): ordenar solo por el examen oculto premiaba la SUERTE (con ~60 métodos,
//   alguno sale muy bien en 3 meses por casualidad). Ahora cuenta la PEOR de las dos mitades (los 3 meses de antes del examen y los 3 del examen,
//   en % al mes) y se rebaja si tiene pocas operaciones en el examen (× n / (n + 30): con 20 operaciones cuenta un 40 %, con 90 un 75 %).
//   Tiene que ganar en LAS DOS mitades. Así va primero el método constante y con muchas operaciones, no el que tuvo una racha.
//   (b son los últimos 6 meses y o los últimos 3, en el laboratorio y en el investigador: los 3 de antes = (1 + b) / (1 + o) − 1.)
export const CONF_N0 = 30, CONF_MARGEN = 0.005;
export const mitades = (x) => { if (!x || !x.b || !x.o || !Number.isFinite(+x.b.ret) || !Number.isFinite(+x.o.ret) || +x.o.ret <= -1) return null; const pre = (1 + +x.b.ret) / (1 + +x.o.ret) - 1, mes = (r) => (r > -1 ? Math.pow(1 + r, 1 / 3) - 1 : -1); return { antes: mes(pre), examen: mes(+x.o.ret) }; };
export const confianza = (x) => { const m = mitades(x), n = +((x && x.o && x.o.n) || 0); return m ? Math.min(m.antes, m.examen) * (n / (n + CONF_N0)) : -Infinity; };
// #585 · 💵 LO REAL CUENTA (13/12, el usuario: «los que han ganado con dinero real han pasado una prueba real»): con las operaciones REALES de cada
//   método (del historial de Hyperliquid y el registro moneda@hora → método), cuando ya tiene al menos 20 operaciones en 5 días distintos o más:
//   · si PIERDE en real (en total) → fuera del podio especulativo, aunque su examen fuera bueno (te protege de un método que en la práctica no va);
//   · si GANA en real → sube: su confianza se multiplica por 1 + t/4 (t = lo seguro que es que gane de verdad; como mucho ×1,5).
//   Con menos operaciones no cuenta (una semana de suerte no puede mover el podio). Si no se puede leer el historial, se ignora.
export const REAL_MIN_N = 20, REAL_MIN_DIAS = 5;
// #746 · 🧩 los trozos de una orden que se ejecutan en el MISMO milisegundo: Hyperliquid («userFills») los da del último al primero, y al ordenar solo por hora
//   quedaban al revés: el último trozo cerraba la operación y los demás (con su ganancia) se perdían. Se encadenan: cada trozo empieza donde acabó el anterior.
export function encadena(fs) { const ini = (f) => +f.startPosition || 0, fin = (f) => ini(f) + (+f.sz || 0) * (f.side === "B" ? 1 : -1), eq = (a, b) => Math.abs(a - b) <= 1e-9 + 1e-6 * Math.max(Math.abs(a), Math.abs(b)), L = fs.slice().sort((a, b) => a.time - b.time), out = []; let pos = null;
  for (let i = 0; i < L.length;) { let j = i; while (j < L.length && +L[j].time === +L[i].time) j++; const R = L.slice(i, j); i = j; while (R.length) { let k = pos == null ? -1 : R.findIndex((f) => eq(ini(f), pos)); if (k < 0) k = R.findIndex((f) => !R.some((h) => h !== f && eq(fin(h), ini(f)))); if (k < 0) k = Math.max(0, R.findIndex((f) => eq(ini(f), 0)));   /* #753 · abrir y cerrar en el mismo milisegundo: primero la que parte de cero */ const f = R.splice(k, 1)[0]; pos = fin(f); out.push(f); } }
  return out; }
export function opsReales(fills, abiertas = null) { const by = {}, out = [];   /* #621 · «abiertas»: si se pasa una lista, ahí quedan las que siguen abiertas (para repartir bien la financiación) */ for (const f of [...(Array.isArray(fills) ? fills : [])].sort((a, b) => a.time - b.time)) (by[f.coin] = by[f.coin] || []).push(f);
  for (const [c, fs] of Object.entries(by)) { let cur = null; for (const f of encadena(fs)) { const st = +f.startPosition || 0, sz = (+f.sz || 0) * (f.side === "B" ? 1 : -1), aft = st + sz, tol = Math.max(1e-9, Math.abs(sz) * 1e-6);
      const vuelta = Math.abs(st) > tol && Math.abs(aft) > tol && Math.sign(st) !== Math.sign(aft);   // #588 · N-05 · un fill que da la VUELTA (de largo a corto o al revés)
      if (vuelta) { const fr = Math.min(1, Math.abs(st) / Math.abs(sz)), fee = +f.fee || 0;   // se parte: la parte que cierra termina la operación vieja; el resto abre otra
        if (cur) { cur.pnl += +f.closedPnl || 0; cur.fee += fee * fr; cur.vs += Math.abs(st) * (+f.px || 0); cur.qs += Math.abs(st); cur.t1 = +f.time; cur.neto = cur.pnl - cur.fee; out.push(cur); }
        cur = { c, t0: +f.time, lado: aft > 0 ? 1 : -1, pnl: 0, fee: fee * (1 - fr), v: Math.abs(aft) * (+f.px || 0), q: Math.abs(aft), vs: 0, qs: 0 }; continue; }
      if (!cur && Math.abs(st) <= tol) cur = { c, t0: +f.time, lado: sz > 0 ? 1 : -1, pnl: 0, fee: 0, v: 0, q: 0, vs: 0, qs: 0 }; if (!cur) continue; cur.pnl += +f.closedPnl || 0; cur.fee += +f.fee || 0; if (Math.sign(sz) === cur.lado) { cur.v += Math.abs(sz) * (+f.px || 0); cur.q += Math.abs(sz); } else { cur.vs += Math.abs(sz) * (+f.px || 0); cur.qs += Math.abs(sz); }   /* #596 · + precios medios de entrada y de salida */
      if (Math.abs(aft) <= tol) { cur.t1 = +f.time; cur.neto = cur.pnl - cur.fee; out.push(cur); cur = null; } }
    if (cur && Array.isArray(abiertas)) abiertas.push({ ...cur, t1: Date.now(), abierta: 1 }); }
  return out; }
// #587 · auditoría #586: M-01 · además de moneda y hora (≤ 4 h), tiene que cuadrar el LADO (largo/corto) apuntado al abrir; H-05 · el neto incluye la
//   FINANCIACIÓN cobrada/pagada durante la operación (historial «userFunding»); H-04 · también se guarda con el nombre («ik») que usa la app para los 🧠.
export function realPorMetodo(fills, reg, alias = null, funding = null) { const R = {}, E = Object.entries(reg || {}).map(([kk, v]) => { const i = kk.lastIndexOf("@"); return { c: kk.slice(0, i), t: +kk.slice(i + 1), k: v && v.k, l: v && v.l ? +v.l : 0, tuyo: !!(v && v.tuyo) }; }).filter((x) => x.k);
  const AB = [], OPS = opsReales(fills, AB), FIN = financiacion(OPS, funding, AB);
  for (const o of OPS) { let k = null, best = 4 * 3600e3; for (const e of E) { if (e.c !== o.c || (e.l && e.l !== o.lado)) continue; const d = Math.abs(e.t - o.t0); if (d < best) { best = d; k = e.tuyo ? null : e.k; } } /* #777 · la que cerró un stop que pusiste tú no es nota del método */ if (!k || !(o.v > 0)) continue; k = kEstable(String(k).split("#")[0]);
    const fin = FIN.get(o.c + "@" + o.t0) || 0, neto = o.neto + fin;
    const z = (R[k] = R[k] || { n: 0, neto: 0, fin: 0, v: 0, rs: [], dias: [] }); z.n++; z.neto += neto; z.fin += fin; z.v += o.v; z.rs.push(neto / o.v); const d = new Date(o.t0).toISOString().slice(0, 10); if (!z.dias.includes(d)) z.dias.push(d); }
  for (const z of Object.values(R)) { const m = z.rs.reduce((a, b) => a + b, 0) / z.n, sd = Math.sqrt(z.rs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, z.n - 1)); z.t = sd > 0 ? +(m / sd * Math.sqrt(z.n)).toFixed(3) : 0; z.ret = +(z.neto / z.v).toFixed(5); z.neto = +z.neto.toFixed(2); z.fin = +z.fin.toFixed(2); z.dias = z.dias.length; delete z.rs; delete z.v; }
  if (alias) for (const [k, ik] of Object.entries(alias)) if (R[k] && ik) R[ik] = R[k];
  return R; }
// #594 · 💵 LO QUE HE APRENDIDO DEL DINERO REAL (lo pidió el usuario: «no hay nada como lo real para aprender»). Por cada operación cerrada:
//   cuándo (de–a), qué método, cómo estaba el mercado al entrar (Bitcoin en 30 días), cuánto se movieron Bitcoin y la cripto mientras estuvo
//   abierta, lo peor que fue en contra y lo mejor a favor, el resultado neto (comisiones y financiación) y UNA lección en palabras.
//   Va en el estado CIFRADO (nunca en registros públicos ni a IAs de fuera). También resume por método y tipo de mercado (realReg).
export const APRENDE_MAX = 300, APRENDE_NUEVAS = 8;
const pc1 = (x) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(1).replace(".", ",") + " %";
export function leccionReal(a) { if (a && a.tuyo === 2) return "✋ La cerraste tú a mano, no el método. " + leccionReal({ ...a, tuyo: 0 });   /* #798 */ if (a && a.tuyo) return "✋ La cerró el stop que pusiste tú, no el método. " + leccionReal({ ...a, tuyo: 0 });   /* #777 */  const s = a.l > 0 ? 1 : -1, fav = a.coinMov != null ? a.coinMov * s : null, bfav = a.btcMov != null ? a.btcMov * s : null, out = [];
  if (fav == null || bfav == null) return a.ret > 0 ? "Ganó (sin velas de esa época para saber por qué)." : "Perdió (sin velas de esa época para saber por qué).";
  const btc = `Bitcoin ${a.btcMov >= 0 ? "subió" : "bajó"} ${pc1(Math.abs(a.btcMov)).slice(1)}`, cr = `la cripto ${a.coinMov >= 0 ? "subió" : "bajó"} ${pc1(Math.abs(a.coinMov)).slice(1)}`;
  if (a.ret > 0) { if (bfav > 0.005 && fav > bfav) out.push(`Ganó a favor del mercado y aún mejor: ${btc} y ${cr}.`); else if (bfav > 0.005) out.push(`Ganó a favor del mercado: ${btc} y ${cr}.`); else out.push(`Ganó por la propia cripto, aunque el mercado no ayudó: ${btc} y ${cr}.`);
    if (a.mae > 0.03) out.push(`Llegó a ir un ${pc1(a.mae).slice(1)} en contra antes de salir bien: hubo que aguantar.`); }
  else { if (bfav < -0.01) out.push(`Perdió porque el mercado entero fue en contra: ${btc} (${cr}).`); else out.push(`Perdió por la propia cripto: ${cr} mientras ${btc}.`);
    if (a.mfe > 0.02) out.push(`Llegó a ir un ${pc1(a.mfe).slice(1)} a favor y lo devolvió: la salida por tiempo no recogió esa ganancia.`); }
  if (a.btc30 != null && a.btc30 > 0.1 && s < 0) out.push("Era un corto con el mercado en alcista fuerte: justo lo que ahora frena el semáforo.");
  return out.join(" "); }
// #596 · auditoría #594 (MEDIO-06): sin mirar fuera de la operación. Entrada y salida = precios MEDIOS de tus fills; peor/mejor momento y Bitcoin = solo velas
//   de 1 h que empiezan después de entrar y terminan antes de salir (aproximado: lo de dentro de la primera y la última hora no se ve). BTC en 30 días = la
//   última vela ya CERRADA antes de entrar frente a la de 30 días antes.
// #786 · el mejor y el peor momento cuentan también TU precio de salida (antes, si lo mejor pasaba en la última hora, salía «lo mejor +4 %» en una que ganó un 9 %)
export function conSalida(a) { const g = a && Number.isFinite(+a.coinMov) && a.coinMov != null ? (a.l > 0 ? 1 : -1) * +a.coinMov : null; if (g == null) return a; if (g > 0 && a.mfe != null && a.mfe < g) a.mfe = +g.toFixed(4); if (g < 0 && a.mae != null && a.mae < -g) a.mae = +(-g).toFixed(4); return a; }
export function analizaOp(o, K, B, extra = {}) { const H1 = 3600e3, dentro = (L) => (L || []).filter((x) => +x.t >= o.t0 && +x.t + H1 <= o.t1), cerrada = (L, t) => (L || []).filter((x) => +x.t + H1 <= t).pop() || null;
  const s = o.lado > 0 ? 1 : -1, a = { c: o.c, l: s, t0: o.t0, t1: o.t1, h: +((o.t1 - o.t0) / H1).toFixed(1), aprox: 1, ...extra };
  a.ret = o.v > 0 ? +((o.neto + (extra.fin || 0)) / o.v).toFixed(5) : null; a.neto = +(o.neto + (extra.fin || 0)).toFixed(2);
  const pIn = o.q > 0 ? o.v / o.q : null, pOut = o.qs > 0 ? o.vs / o.qs : null, w = dentro(K), r = pIn || (w[0] ? +w[0].o : null);
  if (pIn && pOut) a.coinMov = +(pOut / pIn - 1).toFixed(4); else if (w.length && r > 0) a.coinMov = +(+w[w.length - 1].c / r - 1).toFixed(4);
  if (w.length && r > 0) { const mx = Math.max(...w.map((x) => +x.h)), mn = Math.min(...w.map((x) => +x.l)); a.mae = +Math.max(0, s > 0 ? 1 - mn / r : mx / r - 1).toFixed(4); a.mfe = +Math.max(0, s > 0 ? mx / r - 1 : 1 - mn / r).toFixed(4); }
  conSalida(a); const wb = dentro(B); if (wb.length && +wb[0].o > 0) a.btcMov = +(+wb[wb.length - 1].c / +wb[0].o - 1).toFixed(4);
  { const b0 = cerrada(B, o.t0), b30 = b0 ? (B || []).filter((x) => +x.t <= +b0.t - 720 * H1).pop() : null; if (b0 && b30 && +b30.c > 0 && +b0.c > 0) a.btc30 = +(+b0.c / +b30.c - 1).toFixed(4); }
  a.reg = a.btc30 == null ? null : a.btc30 > 0.1 ? "alcista" : a.btc30 < -0.1 ? "bajista" : "lateral"; a.lec = leccionReal(a); return a; }
// #604 · 👀 VIGILAR LO ABIERTO (solo observa y avisa: NUNCA cierra ni cambia nada). Cada ronda apunta en cada posición del bot cuánto va, lo máximo en
//   contra (mae) y lo máximo a favor (mfe) visto hasta ahora. Avisa UNA vez si una va peor que TODAS las operaciones reales ya cerradas de su método
//   (con al menos 5) o, sin esa referencia, si ya ha recorrido el 60 % del camino hasta su stop. El método ganó aguantando su hora: no se toca.
export const VIGILA_MIN_REF = 5, VIGILA_FRAC_STOP = 0.6;
export function vigila(pm, pos, mids, A, ahora = Date.now()) { const av = [];
  for (const p of pos || []) { const m = pm && pm[p.coin], mid = +(mids || {})[p.coin], ent = +p.entryPx; if (!m || !(mid > 0) || !(ent > 0)) continue;
    const lado = +p.szi > 0 ? 1 : -1, r = lado * (mid / ent - 1); m.vr = +r.toFixed(4); m.mae = +Math.max(+m.mae || 0, -r).toFixed(4); m.mfe = +Math.max(+m.mfe || 0, r).toFixed(4); m.vt = ahora;
    const ref = (A || []).filter((a) => a && a.k && a.k === m.k && Number.isFinite(+a.mae)).map((a) => +a.mae), stop = +m.sl > 0 ? +m.sl : STOP_EMERG;
    const lim = ref.length >= VIGILA_MIN_REF ? Math.min(Math.max(Math.max(...ref), 0.04), stop * VIGILA_FRAC_STOP) : stop * VIGILA_FRAC_STOP;
    if (!m.avisoV && m.mae > lim) { m.avisoV = ahora; av.push({ c: p.coin, lado, r, mae: m.mae, lim, n: ref.length, peor: ref.length ? Math.max(...ref) : null, stop }); } }
  return av; }
// #715 · 📖 HISTORIA de cada operación (cifrada, con el resto del estado): por qué entró, cómo se movió su stop, por qué cerró y qué señales no se pudieron abrir.
//   Solo se apunta: nada del bot la lee para decidir. Como mucho 250 apuntes; una señal repetida que no entra no se apunta otra vez en 6 h.
export const HIST_MAX = 250;
export function apunta(L, e) { if (!Array.isArray(L) || !e || !e.e) return L; const t = +e.t || Date.now(); if (e.e === "no" && L.some((x) => x.e === "no" && x.c === e.c && x.l === e.l && x.m === e.m && t - x.t < 6 * 3600e3)) return L;
  L.push({ ...e, t }); if (L.length > HIST_MAX) L.splice(0, L.length - HIST_MAX); return L; }
// #715 · ¿por qué ya no está una posición que el bot no ha cerrado? Se mira el último cierre de esa cripto: si fue al precio de su stop, saltó el stop
export function porQueNoEsta(c, z, fills) { const F = (fills || []).filter((f) => f && f.coin === c && /^Close|Liquidat/i.test(String(f.dir)) && +f.time >= (+(z && z.t0) || 0)).sort((a, b) => +b.time - +a.time), f = F[0]; if (!f) return { m: "se cerró fuera del bot" };
  const px = +f.px, sp = +(z && z.sp); if (f.liquidation || /Liquidat/i.test(String(f.dir))) return { m: "la liquidó Hyperliquid", px, t: +f.time }; return sp > 0 && Math.abs(px / sp - 1) < 0.02 ? z.man ? { m: "saltó el stop que pusiste tú", px, t: +f.time, tuyo: 1 } : { m: "saltó su stop en Hyperliquid", px, t: +f.time } : mejorQueStop(px, sp, +z.lado || (/Long/i.test(String(f.dir)) ? 1 : /Short/i.test(String(f.dir)) ? -1 : 0)) && !(+z.cz > 0 && +f.time > +z.cz - 60e3 && +f.time < +z.cz + 10 * 60e3) ? { m: "la cerraste tú a mano", px, t: +f.time, tuyo: 2 } : { m: "se cerró en Hyperliquid (a mano o por su stop)", px, t: +f.time }; }
// #798 · ✋ las que cierras TÚ a mano no son nota del método (lo pidió el usuario, 30/12/2026). Solo si está DEMOSTRADO: un stop salta en su precio o peor, así que
//   cerrarse un 2 % o más MEJOR que su stop no pudo ser el stop («cz» = el propio bot estaba intentando cerrarla: tampoco). En la duda, cuenta para el método.
export const mejorQueStop = (px, sp, lado) => px > 0 && sp > 0 && (lado === 1 || lado === -1) && lado * (px / sp - 1) >= 0.02;
// Las que se cerraron antes de esta versión: mismo criterio, con el último stop que quedó apuntado en su historia
export function repasaManuales(hist, reg) { let n = 0; const L = Array.isArray(hist) ? hist : []; for (const h of L) { if (h && h.e === "cierra" && !h.tuyo && +h.t0 > 0 && /lo paraste tú/.test(h.m || "")) { h.tuyo = 2; const e = reg && reg[h.c + "@" + Math.round(+h.t0)]; if (e && !e.tuyo) e.tuyo = 2; n++; continue; }   /* cerradas con tu botón de parar */
    if (!h || h.e !== "cierra" || h.tuyo || !(+h.t0 > 0) || !/a mano o por su stop/.test(h.m || "")) continue;
    const u = L.filter((x) => x && x.c === h.c && x.l === h.l && +x.t >= +h.t0 - 10 * 60e3 && +x.t <= +h.t && (x.e === "stop" || x.e === "abre")).sort((a, b) => +b.t - +a.t)[0]; if (!u || !mejorQueStop(+h.px, u.e === "stop" ? +u.px : +u.sp, h.l)) continue;
    h.tuyo = 2; h.m = "la cerraste tú a mano"; const e = reg && reg[h.c + "@" + Math.round(+h.t0)]; if (e && !e.tuyo) e.tuyo = 2; n++; } return n; }
// #715 · 💸 financiación pagada desde que se abrió, en % de lo invertido (Hyperliquid la da en cumFunding.sinceOpen: positivo = pagada). Avisa al pasar del 1 %, 2 %, 4 %…
export const FUND_AVISO = 0.01;
export function costeFund(p) { const v = Math.abs(+(p && p.szi)) * +(p && p.entryPx), f = +(p && p.cumFunding && p.cumFunding.sinceOpen); return v > 0 && Number.isFinite(f) ? { usd: f, r: f / v } : null; }
export function nivelFund(r) { let n = 0; for (let x = FUND_AVISO; r >= x && n < 6; x *= 2) n++; return n; }
// #715 · 🔀 ¿ha cambiado el método que lleva el dinero? (la primera vez se apunta sin avisar; si esta hora no se sabe cuál es, no se dice nada)
export function cambioMetodo(antes, k, n) { if (!k) return { met: antes || undefined }; const met = { k: String(k), n: String(n || "") }; if (!antes || !antes.k || antes.k === met.k || antes.n === met.n) return { met }; return { met, de: antes.n, a: met.n }; }
// #797 · nombre corto para el diario: sin cortar palabras ni dejar comillas abiertas, y con un solo par de «»
export const nomCorto = (t, n = 90) => { let s = String(t || "").split(" · ")[0].replace(/\{[^}]*\}?/g, "").replace(/(🤖\s*IA|🧠\s*Invento|🤖|🧠)\s*/gu, "").replace(/\s*\+\s*confirma\s*/g, " + ").replace(/\s+/g, " ").trim(); if (s.length > n) { s = s.slice(0, n).replace(/\s+\S*$/, "").replace(/[\s+‖(«]+$/u, "") + "…"; if (s.lastIndexOf("«") > s.lastIndexOf("»")) s += "»"; } return s; };
export const entreC = (t) => { const s = nomCorto(t); return /«/.test(s) ? s : `«${s}»`; };
const cortoMet = (n) => { const s = String(n || "método"), tr = /trailing de ([\d.,]+) ATR/.exec(s); return s.split(" · ")[0].replace(/\s*\{[^}]*\}/g, "").slice(0, 110) + (tr ? ` (trailing ${tr[1]} ATR)` : ""); };
export const textoCambio = (d, a, ab) => `🔀 Hyperliquid: cambia el método que lleva tu dinero.\n\nAntes: ${cortoMet(d)}\nAhora: ${cortoMet(a)}\n\n${ab ? "Lo que ya está abierto termina con las reglas del método que lo abrió. " : ""}Las entradas nuevas serán del método de ahora. No tienes que hacer nada.`;
export const textoVigila = (v) => `👀 Hyperliquid: ${v.c} ${v.lado > 0 ? "LARGO" : "CORTO"} ha llegado a ir −${(v.mae * 100).toFixed(1).replace(".", ",")} % en contra (ahora ${v.r >= 0 ? "+" : ""}${(v.r * 100).toFixed(1).replace(".", ",")} %): ${v.n >= VIGILA_MIN_REF ? `peor que tus ${v.n} operaciones reales ya cerradas de este método (la peor, −${(v.peor * 100).toFixed(1).replace(".", ",")} %)` : `ya ha recorrido más del ${Math.round(VIGILA_FRAC_STOP * 100)} % del camino hasta su stop (−${(v.stop * 100).toFixed(0)} %)`}.\n\nNo hago nada: el método se probó aguantando su hora y su stop. Te aviso por si quieres mirarlo (y el laboratorio lo apunta para aprender).`;
export function resumenRealReg(A) { const R = {}; for (const a of A || []) { if (!a || !a.k || !a.reg || a.ret == null || a.tuyo) continue; const z = ((R[a.k] = R[a.k] || {})[a.reg] = R[a.k][a.reg] || { n: 0, suma: 0, gana: 0 }); z.n++; z.suma += a.ret; if (a.ret > 0) z.gana++; }
  for (const m of Object.values(R)) for (const z of Object.values(m)) { z.media = +(z.suma / z.n).toFixed(5); delete z.suma; } return R; }
const conPlazo = (p, ms) => { let tm; return Promise.race([p, new Promise((_, ko) => { tm = setTimeout(() => ko(new Error("sin tiempo")), Math.max(500, ms)); if (tm.unref) tm.unref(); })]).finally(() => clearTimeout(tm)); };
export const APRENDE_MS = 60000;   // #596 · MEDIO-09 · como mucho 1 minuto por ronda: nunca retrasa la ronda (lo que falte, en la siguiente)
export async function aprendeReal(fills, reg, funding, prevA, presupuesto = APRENDE_MS) { const tIni = Date.now(); const A = Array.isArray(prevA) ? prevA.map((a) => (a && a.k ? { ...a, k: kEstable(a.k) } : a)) : [], ya = new Set(A.map((a) => a.c + "@" + a.t0));   /* #619 · 🏷️ */
  const E = Object.entries(reg || {}).map(([kk, v]) => { const i = kk.lastIndexOf("@"); return { c: kk.slice(0, i), t: +kk.slice(i + 1), k: v && v.k, n: v && v.n, l: v && v.l ? +v.l : 0, tuyo: +(v && v.tuyo) || 0 }; }).filter((x) => x.k);
  const AB = [], todas = opsReales(fills, AB), porK = new Map(todas.map((o) => [o.c + "@" + o.t0, o])), FIN = financiacion(todas, funding, AB);   /* #619 · 💸 */
  // #618 · 🔁 las ya apuntadas se REPASAN cada ronda con el historial de ahora: si se apuntó justo al cerrar, Hyperliquid aún no había dado todas las
  //   partes del cierre y se quedaba para siempre con una parte (GMX +0,92 en vez de +2,06; JUP +21 %). Se rehace el dinero; lo de las velas se queda.
  for (let i = 0; i < A.length; i++) { const a = A[i], o = a && porK.get(a.c + "@" + a.t0); if (a) conSalida(a); if (!o || !(o.v > 0)) continue;
    if (!a.tuyo) { let mt = null, bt = 4 * 3600e3; for (const e of E) { if (e.c !== o.c || (e.l && e.l !== o.lado)) continue; const d = Math.abs(e.t - o.t0); if (d < bt) { bt = d; mt = e; } } if (mt && mt.tuyo) { a.tuyo = mt.tuyo; a.lec = leccionReal(a); } }   /* #798 · se supo después de analizarla */
    const fin = +(FIN.get(o.c + "@" + o.t0) || 0).toFixed(4);
    const neto = +(o.neto + fin).toFixed(2), ret = +((o.neto + fin) / o.v).toFixed(5);
    if (a.neto === neto && a.ret === ret && a.t1 === o.t1) continue;
    const b = { ...a, t1: o.t1, h: +((o.t1 - o.t0) / 3600e3).toFixed(1), fin, fee: +(o.fee || 0).toFixed(4), neto, ret, rev: 1 };
    if (o.q > 0 && o.qs > 0) b.coinMov = +((o.vs / o.qs) / (o.v / o.q) - 1).toFixed(4); b.lec = leccionReal(b); A[i] = b; }
  const ops = todas.filter((o) => !ya.has(o.c + "@" + o.t0)).sort((x, y) => y.t1 - x.t1).slice(0, APRENDE_NUEVAS); const cacheB = {};
  for (const o of ops) { if (Date.now() - tIni > presupuesto) break; let m = null, best = 4 * 3600e3; for (const e of E) { if (e.c !== o.c || (e.l && e.l !== o.lado)) continue; const d = Math.abs(e.t - o.t0); if (d < best) { best = d; m = e; } }
    const fin = +(FIN.get(o.c + "@" + o.t0) || 0).toFixed(4);
    let K = null, B = null; if (Date.now() - o.t0 < 4800 * 3600e3) { try { K = await conPlazo(info({ type: "candleSnapshot", req: { coin: o.c, interval: "1h", startTime: o.t0 - 2 * 3600e3, endTime: o.t1 + 3600e3 } }), presupuesto - (Date.now() - tIni)); } catch (e) { K = null; }
      const kb = Math.floor(o.t0 / 864e5); try { B = cacheB[kb] || (cacheB[kb] = await conPlazo(info({ type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: o.t0 - 722 * 3600e3, endTime: Math.min(Date.now(), o.t1 + 30 * 3600e3) } }), presupuesto - (Date.now() - tIni))); } catch (e) { B = null; } }
    A.push(analizaOp(o, Array.isArray(K) ? K : null, Array.isArray(B) ? B : null, { fin, ...(m && m.tuyo ? { tuyo: m.tuyo } : {}), k: m ? kEstable(String(m.k).split("#")[0]) : null, n: m && m.n ? String(m.n).slice(0, 140) : null, fee: +(o.fee || 0).toFixed(4) })); }
  return A.sort((x, y) => y.t0 - x.t0).slice(0, APRENDE_MAX); }
// #588 · N-06 · «userFills» solo da los 2000 últimos: si llega lleno, se pide por fechas desde el primer registro (páginas de 2000).
//   Si aun así no se puede asegurar que está entero → null y se conserva el resultado real anterior (no se pisa con un historial a medias)
export const FILLS_MAX = 2000;
export async function fillsCompletos(yo, fills, reg) { if (!Array.isArray(fills)) return null; if (fills.length < FILLS_MAX) return fills;
  const ts = Object.keys(reg || {}).map((k) => +k.slice(k.lastIndexOf("@") + 1)).filter((t) => t > 0); if (!ts.length) return null;
  let desde = Math.min(...ts) - 6 * 3600e3, out = [], vistos = new Set();
  for (let p = 0; p < 10; p++) { let r; try { r = await info({ type: "userFillsByTime", user: yo, startTime: desde, aggregateByTime: false }); } catch (e) { return null; } if (!Array.isArray(r)) return null;
    for (const f of r) { const id = f.tid != null ? "t" + f.tid : [f.coin, f.side, f.dir, f.oid, f.hash, f.time, f.sz, f.px, f.startPosition, f.closedPnl, f.fee].join("|");   /* #590 · M-03 · + dir, resultado y comisión */   /* #589 · M-03 · sin «tid», clave completa (antes podía juntar BTC y ETH) */ if (!vistos.has(id)) { vistos.add(id); out.push(f); } }
    if (r.length < FILLS_MAX) return out; desde = Math.max(...r.map((x) => +x.time)); }
  return null; }
// #587 · H-05 · historial de financiación desde la primera operación del historial (páginas de hasta 500; si algo falla → null)
export async function leeFunding(yo, fills) { const t0 = Math.min(...(fills || []).map((f) => +f.time).filter((t) => t > 0)); if (!Number.isFinite(t0)) return [];
  // #621 · la página siguiente empieza en el MISMO milisegundo (no en el siguiente): Hyperliquid paga todas las monedas a la vez y, si la página
  //   se cortaba en medio de una hora, se perdían los pagos de las monedas que faltaban. Los repetidos se quitan.
  let desde = t0 - 3600e3; const out = [], vistos = new Set(), clave = (x) => [x && x.time, x && x.hash, JSON.stringify((x && x.delta) || {})].join("|");
  for (let p = 0; p < 40; p++) { const r = await info({ type: "userFunding", user: yo, startTime: desde }); if (!Array.isArray(r)) return null; let nuevos = 0;
    for (const x of r) { const k = clave(x); if (!vistos.has(k)) { vistos.add(k); out.push(x); nuevos++; } }
    if (r.length < 500) return out; const tU = Math.max(...r.map((x) => +x.time || 0)); if (!(tU >= desde) || !nuevos) return null; desde = tU; }
  return null; }   // #588 · N-07 · 20 páginas llenas = historial CORTADO: mejor nada que un neto con la financiación a medias
// #614 · 🧮 TODO el historial de ingresos y retiradas (páginas de hasta 500). Antes se pedía una sola vez desde el principio: con más de 500
//   movimientos, lo ingresado (la base del freno) se calculaba solo con los más antiguos. Si falla o no acaba → null (y no se abre nada esa hora).
export async function leeLedger(yo, F = info) { const out = [], vistos = new Set(); let desde = 0;
  for (let p = 0; p < 100; p++) { const r = await F({ type: "userNonFundingLedgerUpdates", user: yo, startTime: desde, endTime: Date.now() }); if (!Array.isArray(r)) return null;
    let nuevos = 0; for (const z of r) { const k = (z && z.hash) + "|" + (z && z.time) + "|" + JSON.stringify((z && z.delta) || "");   /* #621 · el movimiento ENTERO (antes los 120 primeros caracteres: en un traspaso se cortaba el importe) */ if (!vistos.has(k)) { vistos.add(k); out.push(z); nuevos++; } }
    if (r.length < 500) return out; const tU = Math.max(...r.map((x) => +x.time || 0)); if (!(tU >= desde) || !nuevos) return null; desde = tU; }   /* #621 · una página sin nada nuevo = no se puede seguir: fallo (no 100 vueltas iguales) */
  return null; }
export const realDe = (x, R) => (R && x && x.g ? R[identEsp(x)] || R[kEstable("esp:" + JSON.stringify(x.g))] || null : null);   /* #619 · 🏷️ con la etiqueta estable */
export const realCuenta = (r) => !!(r && r.n >= REAL_MIN_N && r.dias >= REAL_MIN_DIAS);
export const confianzaR = (x, R) => { const c = confianza(x), r = realDe(x, R); if (!realCuenta(r)) return c; if (!(r.neto > 0)) return -Infinity; return c > 0 ? c * (1 + Math.min(0.5, Math.max(0, +r.t || 0) / 4)) : c; };
export const ocultoOk = (x, R) => !!(x && x.o && +x.o.ret > 0 && +x.o.n >= OC_MIN_N && (x.o.pf == null || +x.o.pf >= 1) && confianzaR(x, R) > 0);
// #597 · 🧠 PASO 3 + EXÁMENES MÁS DUROS (lo pidió el usuario):
//   · aptoMercado: con el semáforo de la última ronda, fuera los métodos que PIERDEN en ese tipo de mercado: en el laboratorio (≥ 15 operaciones en ese
//     mercado) o con TU DINERO REAL (≥ 10 operaciones reales en ese mercado). Sin datos suficientes, no se excluye (no se decide con 3 operaciones).
//   · sin5: tiene que seguir ganando sin su 5 % de mejores operaciones (no vive de 2 o 3 pelotazos).
//   · grupo: dos métodos que ganan y pierden los MISMOS días (correlación diaria ≥ 0,7) son la misma idea: solo entra uno al podio.
export const RG_MIN_LAB = 15, RG_MIN_REAL = 10;
export function aptoMercado(x, sem, realReg) { const r = sem && sem.r; if (!x || !r || !["alcista", "lateral", "bajista"].includes(r)) return true;
  const L = x.rg && x.rg[r]; if (L && +L.n >= RG_MIN_LAB && !(+L.media > 0)) return false;
  const ks = [x.g || x.ik ? identEsp(x) : null, x.g ? kEstable("esp:" + JSON.stringify(x.g)) : null].filter(Boolean), m = realReg ? ks.map((k) => realReg[k]).find(Boolean) : null, Rr = m && m[r]; if (Rr && +Rr.n >= RG_MIN_REAL && !(+Rr.media > 0)) return false; return true; }
export const sin5Ok = (x) => !(x && x.sin5 != null && !(+x.sin5 > 0));
export function eligeEspeculativos(casi, n = ESP_N, usable = () => true, ant = [], R = null, sem = null, realReg = null) { const confianza = (x) => confianzaR(x, R);
  const L = (Array.isArray(casi) ? casi : []).filter((x) => x && x.g && x.n && x.a && x.b && +x.a.ret > 0 && +x.b.ret > 0.08 && +x.b.n >= 40 && +x.b.pf >= 1.3 && +x.b.dd < 0.3 && ocultoOk(x, R) && casiFresca(x) && usable(x) && sin5Ok(x) && aptoMercado(x, sem, realReg))
    .sort((p, q) => confianza(q) - confianza(p)), C = [], vistas = new Set();
  for (const x of L) { const id = identEsp(x); if (vistas.has(id)) continue; vistas.add(id); C.push({ ...x, k: id, esp: 1 }); }   /* #619 · 🏷️ etiqueta estable (antes cambiaba con los umbrales) */
  const idea = ideaEsp, choca = (L2, x) => L2.some((y) => idea(y) === idea(x) || JSON.stringify(y.g) === JSON.stringify(x.g) || (x.grupo && y.grupo && x.grupo === y.grupo));
  const A = new Set(Array.isArray(ant) ? ant : []), out = [];
  for (const x of C) if (A.has(identEsp(x)) && out.length < n && !choca(out, x)) out.push(x);   // 1) los que ya estaban y siguen valiendo
  for (const x of C) { if (out.includes(x) || A.has(identEsp(x))) continue;   // 2) los nuevos: entran en un hueco libre, o si superan claramente al peor
    if (out.length < n) { if (!choca(out, x)) out.push(x); continue; }
    const w = out.reduce((m, y) => (confianza(y) < confianza(m) ? y : m), out[0]);
    if (A.size && confianza(x) > confianza(w) + CONF_MARGEN && !choca(out.filter((y) => y !== w), x)) out[out.indexOf(w)] = x; }
  return out.sort((p, q) => confianza(q) - confianza(p)); }
export function equipoMiembros(x) { if (!x || !x.g || !Array.isArray(x.g.eq)) return null; const ns = Array.isArray(x.ns) ? x.ns : [];
  if (!x.g.eq.length || ns.length !== x.g.eq.length || x.g.eq.some((g) => !g || typeof g !== "object" || Array.isArray(g.eq))) return false;   // mal formado: no se opera
  return x.g.eq.map((g, j) => ({ g, n: String(ns[j]), k: String(x.k) + "#" + j, eqDe: x.n, cuar: x.cuar, esc: escReal(x) }));   /* #712 · el equipo se opera con el tamaño con el que aprobó */ }
// v1.0 · #505 · inventos del investigador listos para dinero real: aprobados, cuarentena superada (cuar.ok === true), receta válida y umbrales numéricos
// #652 · también soporta inventos con TRAILING (r.tr > 0) y ROTACIÓN transversal (r.rot, sin umbrales por cripto)
const gInv = (r, th) => (r.tr > 0 ? { h: 0, sl: FX.SLS[r.s] || 0, tr: r.tr, ...(r.giro ? { giro: 1 } : {}), inv: r, th } : r.rot ? { h: r.rot.cada, sl: FX.SLS[r.s], rot: r.rot, inv: r, th: {} } : { h: FX.HS[r.h], sl: FX.SLS[r.s], inv: r, th });
export function listaInv(j) { const A = j && Array.isArray(j.aprobadas) ? j.aprobadas : [], out = [];
  const limpia = (t) => { const th = {}; if (!t || typeof t !== "object") return null; for (const [c, v] of Object.entries(t)) if (typeof c === "string" && Number.isFinite(v)) th[c] = v; return Object.keys(th).length ? th : null; };
  for (const a of A) { if (!a || suspendeCuar(a) || (!SIN_CUARENTENA_REAL && (!a.cuar || a.cuar.ok !== true))) continue;   /* #680 · sin esperar a la cuarentena (decisión del usuario) */
    if (Array.isArray(a.rs)) {   // v1.0 · #511 · 👥 equipo de inventos: se siguen todos sus miembros a la vez (cada uno con su fórmula, umbrales, duración y stop)
      if (!Array.isArray(a.ths) || a.ths.length !== a.rs.length || a.rs.length < 2 || a.rs.length > 6) continue;
      const rs = a.rs.map(FX.valida), ths = a.ths.map((t, idx) => (rs[idx] && rs[idx].rot ? {} : limpia(t))); if (rs.some((x) => !x) || ths.some((x) => !x)) continue;
      out.push({ k: "inv:" + String(a.k), n: "🧠 👥 Equipo de " + rs.length, ns: rs.map((r) => "🧠 " + FX.describe(r)), g: { eq: rs.map((r, j) => gInv(r, ths[j])), h: Math.min(...rs.map((r) => (r.tr > 0 ? 0 : r.rot ? r.rot.cada : FX.HS[r.h]))), sl: 0 }, esc: a.ex && a.ex.esc, cuar: a.cuar, o: a.o || (a.ex && a.ex.oc), ex: a.ex, c2: a.c2 || (a.ex && a.ex.c2), is: a.is || (a.ex && a.ex.is) }); continue; }
    const r = FX.valida(a.r), th = r && r.rot ? {} : limpia(a.th); if (!r || !th) continue;
    out.push({ k: "inv:" + String(a.k), n: "🧠 " + FX.describe(r), g: gInv(r, th), esc: a.ex && a.ex.esc, cuar: a.cuar, o: a.o || (a.ex && a.ex.oc), ex: a.ex, c2: a.c2 || (a.ex && a.ex.c2), is: a.is || (a.ex && a.ex.is) }); }
  return out; }
// v1.0 · #515 · 🎲 PODIO ÚNICO del modo especulativo: los «casi» del INVESTIGADOR compiten con los del laboratorio con las mismas cifras
//   (solo los que también ganan en su examen oculto de 3 meses). Fórmula y umbrales validados igual que un aprobado.
export function casiInv(j) { const A = j && Array.isArray(j.casi) ? j.casi : [], out = [];
  for (const c of A) { if (!c || !c.a || !c.b || !c.o || !(+c.o.ret > 0)) continue; const r = FX.valida(c.r); if (!r) continue;
    const th = {}; if (!r.rot) { if (!c.th || typeof c.th !== "object") continue; for (const [k, v] of Object.entries(c.th)) if (Number.isFinite(v)) th[k] = v; if (!Object.keys(th).length) continue; }
    out.push({ ik: "inv:" + c.k, n: (c.ap || /^📥/.test(String(c.idea || "")) ? "📥 " : "") + "🧠 " + FX.describe(r), g: gInv(r, th), a: c.a, b: c.b, o: c.o, is: c.is, inv: 1, ...(c.rg ? { rg: c.rg } : {}), ...(c.grupo ? { grupo: c.grupo } : {}), ...(c.sin5 != null ? { sin5: c.sin5 } : {}) }); }   /* #597 · por mercado, grupo de parecido y sin el 5 % mejor */
  return out; }
// señales EN VIVO de un invento del investigador (la misma fórmula y los mismos umbrales con los que aprobó)
export function senalesInv(M0, D) { const g = M0.x.g, r = g.inv;
  if (!D.M.BTC) return { err: "Sin datos de BTC; no abro nada esta hora." };
  const ctx = { U: D.U, M: D.M, n: D.T.length, T: D.T, ...(D.macro ? { macro: D.macro } : {}) }; let V; try { V = FX.calcula(r.f, ctx); } catch (e) { return { err: "No puedo calcular la fórmula del investigador; no abro nada." }; }
  const i = ctx.n - 1, quiere = [], giros = [], st = { idea: "🧠 " + FX.texto(r.f).slice(0, 80), conf: null, filtro: null, n: 0, a: [], sinB: [], sinF: [] };
  if (r.rot) {
    D.U.forEach((c, u) => { if (D.M[c].ultima && Number.isFinite(V[u][i])) st.n++; });
    if (!FX.esRebalanceo(r, D.T, i)) return { quiere, st, giros };
    for (const p of FX.eligeRotacion(r, V, D.U, i, (c) => !!D.M[c].ultima, ctx)) {
      st.a.push((p.dir > 0 ? "▲" : "▼") + p.c);
      quiere.push({ c: p.c, dir: p.dir, px0: +D.M[p.c].C[i] || 0, ...(p.peso != null ? { peso: p.peso } : {}) });
    }
    return { quiere, st, giros };
  }
  D.U.forEach((c, u) => { if (!D.M[c].ultima) return; const t = g.th[c]; if (!Number.isFinite(t)) return; st.n++; const x = V[u][i]; if (x !== x) return;
    if (r.tr > 0 && r.giro) { const tOp = FX.umbralGiro(r, t); if (Number.isFinite(tOp) && (r.lado ? x <= tOp : x >= tOp)) giros.push({ c, dir: -r.dir, k: M0.x.k }); }
    if (r.lado ? x >= t : x <= t) { st.a.push((r.dir > 0 ? "▲" : "▼") + c); quiere.push({ c, dir: r.dir, px0: +D.M[c].C[i] || 0, ...(r.tr > 0 ? { atr: atrDiario(D.M[c], D.T, i) } : {}) }); } });
  return { quiere, st, giros }; }
// #605 · 🚫 RETIRADA AUTOMÁTICA (lo pidió el usuario: «tiene que aprender de todo», 15/12/2026). Lo real decide también QUÉ método se usa:
//   un método con al menos 30 operaciones reales en 5 días distintos que PIERDE de forma clara (media neta negativa y t ≤ −1) se aparta 30 días.
//   El bot pasa al siguiente aprobado del podio; si no hay, espera sin abrir. Nunca cierra nada por esto (lo abierto sigue con sus salidas).
//   Pasados los 30 días (o si lo devuelves a mano desde la app) vuelve, y desde entonces solo cuentan sus operaciones NUEVAS.
//   Si no se ha podido leer lo real, no se juzga nada (se conserva lo que había).
export const APARTA_N = 30, APARTA_DIAS = 5, APARTA_T = -1, APARTA_MS = 30 * 864e5;
const statsRet = (ops) => { const rs = ops.map((a) => +a.ret), n = rs.length; if (!n) return { n: 0, dias: 0, ret: 0, t: 0 }; const m = rs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(rs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1));
  return { n, dias: new Set(ops.map((a) => new Date(+a.t0).toISOString().slice(0, 10))).size, ret: +m.toFixed(5), t: sd > 0 ? +((m / sd) * Math.sqrt(n)).toFixed(3) : 0 }; };
export const vaMal = (z) => !!z && +z.n >= APARTA_N && +z.dias >= APARTA_DIAS && +z.ret < 0 && +z.t <= APARTA_T;
export function apartaMetodos(prevAp, realM, aprende, ahora = Date.now(), devuelto = 0) { const ap = {}, nuevos = [], vueltos = [], A = (Array.isArray(aprende) ? aprende : []).filter((a) => !(a && a.tuyo));   /* #777 */
  for (const [k, e] of Object.entries(prevAp && typeof prevAp === "object" ? prevAp : {})) { if (!e || typeof e !== "object") continue;
    if (+e.hasta > 0) { if (ahora >= +e.hasta || (devuelto > 0 && devuelto >= +e.desde)) { ap[k] = { vuelta: Math.min(ahora, devuelto > 0 && devuelto >= +e.desde ? devuelto : ahora) }; vueltos.push({ k, nom: e.nom || null, mano: devuelto > 0 && devuelto >= +e.desde && ahora < +e.hasta }); } else ap[k] = e; }
    else if (+e.vuelta > 0) ap[k] = { vuelta: +e.vuelta }; }
  if (!realM || typeof realM !== "object") return { ap, nuevos, vueltos };
  const ks = new Set([...Object.keys(realM), ...A.map((a) => a && a.k).filter(Boolean)]);
  for (const k of ks) { const e = ap[k]; if (e && +e.hasta > 0) continue;
    const z = e && +e.vuelta > 0 ? statsRet(A.filter((a) => a && a.k === k && a.ret != null && +a.t0 >= +e.vuelta)) : realM[k];
    if (!vaMal(z)) continue; const nom = (A.find((a) => a && a.k === k && a.n) || {}).n || null;
    ap[k] = { desde: ahora, hasta: ahora + APARTA_MS, n: +z.n, ret: +z.ret, nom: nom ? String(nom).split(" · ")[0].slice(0, 80) : null }; nuevos.push({ k, ...ap[k] }); }
  const ks2 = Object.keys(ap); if (ks2.length > 60) for (const k of ks2.filter((k) => !(+ap[k].hasta > 0)).slice(0, ks2.length - 60)) delete ap[k];
  return { ap, nuevos, vueltos }; }
export const apartadosActivos = (ap, ahora = Date.now()) => new Set(Object.entries(ap || {}).filter(([, e]) => e && +e.hasta > ahora).map(([k]) => k));
export const textoAparta = (x) => `🚫 Hyperliquid: aparto 30 días el método «${x.nom || "sin nombre"}»: con dinero real pierde de forma clara (${(x.ret * 100).toFixed(2).replace(".", ",")} % de media en ${x.n} operaciones). Paso al siguiente aprobado del podio; si no hay ninguno, espero sin abrir. No cierro nada de lo abierto. Puedes devolverlo desde la app.`;
// #629 · 🐢 MOTOR DE TENDENCIA LENTA (decisión del usuario, 17/12/2026, tras la prueba de 3 años «motores»: «móntalo con todo el dinero»; tamaño
//   «60 % y por ATR»; los métodos de 1 h dejan de abrir). Sigue SIEMPRE el mismo método, sin pasar por el podio: cruce de medias 20/100 en velas
//   diarias, sale por trailing de 3 ATR (mirado cada hora) o por giro. Hasta 8 posiciones; cada una 60 % / 8 de lo que usa, más pequeña si la cripto
//   mueve más de un 3 % al día (× 3 % / ATR). Como en la prueba, sin semáforo ni tope de 3 cortos (su protección es el trailing); el stop de
//   emergencia, el freno y /parar siguen igual. Con «motor: podio» en Ajustes vuelve a seguir el podio como antes.
// #630 · el usuario (17/12/2026, 06:40): «métele todo el dinero» → cada posición 1/8 de lo que usa, sin achicar por ATR (en la prueba de 3 años:
//   +281 % con costes ×2, pero caídas de hasta el 46 %: con el freno en −25 % o −35 % puede saltar y parar el bot).
// #634 · las criptos de la tendencia quedan FIJAS: las mismas con las que se probó (lista del laboratorio del 16/12/2026). El laboratorio ahora
//   examina más criptos (historia corta) y no debe cambiar a escondidas con qué opera el dinero real.
// #643 · 🎓 el TAMAÑO con el que aprobó el súper-examen (100, 75 o 50 % de una posición normal; sale solo del entrenamiento y se guarda con el
//   método): con «motor: podio» o «trailing» el dinero real usa ese mismo tamaño. Sin dato (métodos de antes), el de siempre (100 %).
export const escReal = (x) => { const e = +((x && (x.esc ?? (x.ex && x.ex.esc))) || 1); return Number.isFinite(e) ? Math.min(1, Math.max(0.5, e)) : 1; };
// #644 · 🐢 TRAILING COMO STOP REAL EN HYPERLIQUID: dónde debe estar el stop de una posición. Base = el de siempre (su método o el −25 %).
//   Si sale por trailing: nivel = mejor precio desde la entrada ∓ tr × ATR (el ATR se fija al ENTRAR: un repunte del ATR nunca lo echa atrás).
//   Solo se mueve A FAVOR y solo si mejora ≥ 1,5 % respecto al STOP ANTERIOR (sp, el que está puesto). Si el precio de ahora ya ha cruzado el nivel
//   nuevo, no se pone un disparo imposible: se deja el anterior (el cierre a mercado lo hace el repaso de cierres de cada hora).
export const TR_MEJORA = 0.015;
export function stopObjetivo({ lado, ent, dist, tr = 0, atr = 0, ext = 0, px0 = 0, sp = 0, mid = 0 }) {
  const base = ent * (lado > 0 ? 1 - dist : 1 + dist), cur = +sp > 0 && (lado > 0 ? sp > base : sp < base) ? +sp : base;
  if (!(tr > 0 && atr > 0 && ext > 0)) return { want: cur, cur, nuevo: false, base };
  const L = ext - lado * tr * atr * (+px0 > 0 ? +px0 : ent), mejor = lado > 0 ? L > cur * (1 + TR_MEJORA) : L < cur * (1 - TR_MEJORA), cruzado = +mid > 0 && (lado > 0 ? mid <= L : mid >= L);
  return mejor && !cruzado ? { want: L, cur, nuevo: true, base } : { want: cur, cur, nuevo: false, base, cruzado: mejor && cruzado }; }
export const TEND = { f: 20, s: 100, tr: 3, plazas: 8, tam: 1, objATR: 0, k: "tendencia-20-100",
  U: ["BTC", "ETH", "HYPE", "SOL", "XRP", "NEAR", "LTC", "TRUMP", "DOGE", "STRK", "AAVE", "FARTCOIN", "WLD", "BNB", "TAO", "kPEPE", "ADA", "LINK", "INIT", "ALGO", "SUI", "ZRO", "UNI", "CFX", "CRV", "AVAX", "TRX", "ARB", "INJ"] };
export async function metodoTendencia() {
  const U = TEND.U.slice();
  const S = senales({}), a = S.findIndex((x) => x.lenta && x.fam === "Tendencia lenta (medias diarias)" && x.p.f === TEND.f && x.p.s === TEND.s); if (a < 0) throw new Error("no encuentro la familia de tendencia");
  const g = { a, b: null, f: "sin filtro", h: 0, sl: 0, tr: TEND.tr }, n = `${S[a].fam} ${JSON.stringify(S[a].p)} · sin filtro · sale por trailing de ${TEND.tr} ATR o por giro · stop no`;
  return { x: { g, n, k: TEND.k }, xs: null, eq: null, IA: [], U, demostrada: false, autorizado: true, tend: true, alias: {} }; }
// #636 · dos podios: «podio» = clásico (cierra por reloj) y «trailing» = los que salen por trailing. El bot sigue SOLO al podio elegido en Ajustes.
export const esTrM = (g) => !!g && (+g.tr > 0 || (Array.isArray(g.eq) && g.eq.some((y) => y && +y.tr > 0)));
const COPIA_AP_MAX = 6 * 3600e3;   /* #780 */
export async function metodo(puesto = 1, esp = false, ant = [], R = null, sem = null, realReg = null, apart = null, modo = "podio", fijo = null, conAbiertas = false, copiaAp = null) {   /* #681 · fijo: el método que seguía la ronda anterior · #686 conAbiertas: el bot tiene posiciones suyas abiertas */
  const delModo = (x) => (modo === "trailing" ? esTrM(x && x.g) : !esTrM(x && x.g));
  const get = async (rama, arch) => { const r = await leeGit(rama, arch); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
  // v2.0 · #572 · 🎓 PRIMERO las estrategias con APROBACIÓN DEMOSTRADA por el examen nuevo (congeladas y examinadas una sola vez con datos
  //   posteriores: runner/examen.mjs), vigentes y con su sello intacto. Si no hay ninguna, el bot sigue al PODIO como antes (decisión del
  //   usuario, 08/12/2026: «volver a seguir el podio»): cuarentena superada → provisional → modo especulativo. Un error al leer las
  //   aprobaciones nunca se toma por un aprobado (#578: y tampoco deja usar el podio: esa hora no se abre nada).
  // #578 · auditoría #577 (hallazgo 1): si las aprobaciones NO se pueden leer (fallo de red, 500, archivo roto…), no se sabe si hay una aprobada que
  //   debería ir primero: NO se abre nada nuevo esta hora (falla cerrado). Solo «el archivo aún no existe» (404) o «existe y no hay ninguna vigente»
  //   dejan seguir al podio. Lo abierto sigue con su stop y su tiempo.
  let APR = null, docAp = null; try { APR = validaAprobaciones(await get("aprobaciones", "aprobaciones.json").then((d) => (docAp = d)), Date.now()); if (APR.estado !== "ERROR") copiaAp = { t: Date.now(), j: docAp }; } catch (e) { APR = /HTTP 404/.test(String(e && e.message)) ? { estado: "SIN_APROBADAS", lista: [], motivo: "todavía no hay registro de aprobaciones" } : { estado: "ERROR", lista: [], motivo: "no he podido leer las aprobaciones" };
    // #780 · decisión del usuario (28/12): si GitHub no contesta (red o error del servidor), vale la última copia BUENA de menos de 6 horas, que se vuelve a validar
    //   entera. Si el archivo llega roto o manipulado (no es un fallo de red), no se tapa con la copia: esa hora no se abre nada, como siempre.
    const ed = copiaAp && Number.isFinite(copiaAp.t) ? Date.now() - copiaAp.t : -1;
    if (APR.estado === "ERROR" && !(e instanceof SyntaxError) && ed >= 0 && ed < COPIA_AP_MAX) { const V = validaAprobaciones(copiaAp.j, Date.now()); if (V.estado !== "ERROR") { APR = V; log("🎓 GitHub no me ha dado las aprobaciones: uso la última copia buena (menos de 6 horas)."); } } }
  if (APR.estado === "ERROR") return { sinAprobacion: APR.motivo };
  // #576 · una HIPÓTESIS formal aprobada (compra unas y vende otras a la vez) aún no la sabe ejecutar el bot: no se usa (y se avisa en el registro)
  { const h = APR.lista.filter((x) => x.g && x.g.hip); if (h.length) { log(`🎓 ${h.length} hipótesis formal(es) con aprobación demostrada: el bot todavía no sabe ejecutarlas; no se usan`); APR.lista = APR.lista.filter((x) => !(x.g && x.g.hip)); } }
  const fuera = (x) => !!(apart && apart.size && x && apart.has(String(x.k || "").split("#")[0])); let nFuera = 0; const sinApartados = (L0) => { const r = (L0 || []).filter((x) => !fuera(x)); nFuera += (L0 || []).length - r.length; return r; };   // #605 · 🚫 los apartados por ir mal en real
  APR.lista = sinApartados(APR.lista).filter(delModo);
  const demostrada = APR.lista.length > 0;
  // v456/#653 · 🧊 solo métodos que han pasado la CUARENTENA y cumplen CRITERIOS de producción (t ≥ 3, n ≥ 30, pf ≥ 1, ret > 0, caída < 30 %, costes ×2 > 0)
  const L = await get("caza-lab", "caza-lab.json"), yaSusp = new Set(Array.isArray(L && L.provFallidos) ? L.provFallidos : []); if (L && Array.isArray(L.aprobadas) && yaSusp.size) L.aprobadas = L.aprobadas.filter((x) => !(x && yaSusp.has(x.k) && !(x.cuar && x.cuar.ok === true)));   /* #712 · los que ya suspendieron su cuarentena no recuperan el permiso */
  const lista = demostrada ? APR.lista : sinApartados(listaReal(ordenPodio(L).filter(delModo)).filter((z) => cumpleProduccion(z)));
  const listaFijo = fijo && !demostrada ? sinApartados(listaReal(ordenPodio(L).filter(delModo)).filter((z) => cumpleProduccion(z, { ...CRITERIOS_REAL, t: T_SALIDA_REAL }))) : [];   /* #685 */   /* #636/#653 · solo los de su podio que cumplen producción */
  // v1.0 · #505/#653 · 🧠 si el laboratorio no tiene ninguno listo, un invento del INVESTIGADOR que haya aprobado, pasado su cuarentena Y cumpla CRITERIOS de producción (t ≥ 3)
  let inv = [], invJ = null; if (!lista.length) { try { invJ = await get("investigador", "investigador.json"); inv = sinApartados(listaInv(invJ).filter((z) => cumpleProduccion(z))).filter(delModo); if (inv.length && modo === "trailing") { log(`🎲 ${inv.length} invento(s) del investigador sin nota contra la suerte: no se usan con dinero real`); inv = []; }   /* #750 · la nota mínima solo la calcula el laboratorio: nadie lleva dinero sin ella */ } catch (e) { log("No he podido leer el investigador: " + String((e && e.message) || e).slice(0, 60)); } }
  let IA = [], RXm = null; try { RXm = await import("./ia-receta.mjs"); const j = await get("ia-lab", "ia-lab.json"), FNk = Object.keys(FILTROS); IA = ((j && j.cripto && j.cripto.recetas) || []).map((r) => RXm.validaReceta(r, FNk)).filter(Boolean); } catch (e) {}
  const cI = casiInv(invJ), alias = Object.fromEntries(cI.map((y) => ["esp:" + JSON.stringify(y.g), y.ik]));   // #587 · H-04: la app conoce los 🧠 por «ik» (no tiene su fórmula en «g»)
  // #681 · 🧲 SIN BAILE: si el método que ya seguía sigue en el podio (top 3 de los que cumplen), se queda con él aunque haya bajado de puesto.
  //   Solo cambia cuando el suyo sale del podio. Las posiciones abiertas terminan siempre con las reglas del método que las abrió.
  // #686 · pedido del usuario: el dinero real sigue SIEMPRE al n.º 1; si el n.º 1 cambia y el bot tiene posiciones abiertas, sigue con su método hasta que
  //   se cierren todas (mientras ese método siga aprobado con fiabilidad ≥ 1,2). Sin posiciones abiertas, pasa al n.º 1 nuevo.
  // #688 · pedido del usuario: si el n.º 1 no ha dado NINGUNA señal de entrada en 14 días (p. ej. solo compra y solo a favor de BTC, con BTC bajo su media de 100 días),
  //   se sigue al siguiente del podio que sí opera en el mercado de ahora. Si ninguno opera, el n.º 1 de siempre.
  const activos = (L0) => { const A = (L0 || []).filter((z) => !(z && Number.isFinite(+z.act14) && +z.act14 === 0)); return A.length ? A : L0 || []; };
  const sigue = (L0) => (fijo && conAbiertas ? (L0 || []).find((z) => z && String(z.k || z.n) === String(fijo)) || null : null);
  let xs = !lista.length && !inv.length && !sigue(listaFijo) && esp && modo !== "trailing" ? sinApartados(eligeEspeculativos([...(L.casi || []), ...cI].filter(delModo).filter((y) => { const f = fuera({ k: y.ik || identEsp(y) }); if (f) nFuera++; return !f; }), ESP_N, iaUsable(IA), ant, R, sem, realReg)) : null, x = xs ? xs[0] : sigue(listaFijo) || (lista.length ? sigue(lista) || activos(lista)[puesto - 1] || activos(lista)[0] : sigue(inv) || inv[puesto - 1] || inv[0]);   /* #688 · el n.º 1 que pueda operar en el mercado de ahora */   /* #685 · primero el que ya seguía, con margen */ if (nFuera) log(`🚫 ${nFuera} método(s) apartado(s) por ir mal en real: no se usan.`);   /* #712 · aquí había un «return null» que impedía llegar a la línea del podio vacío */
  // v1.0 · #496 · 👥 si el aprobado es un EQUIPO, se siguen a la vez todos sus miembros (cada uno con su duración y su stop)
  if (!xs && !x && modo === "trailing") { log("🐢 No hay ningún método con trailing que cumpla: espero sin abrir nada (lo abierto sigue con su stop)"); return null; }   /* #713 · solo trailing (decisión del usuario 22/12): antes pasaba al clásico */   /* #680 · si no hay de trailing, el otro (decisión del usuario) */
  // #732 · 🤝 RELEVO (decisión del usuario 22/12: «haz el cambio solo cuando se cierre lo abierto»): si el método que seguía sale del podio al estrenar las reglas reales y hay algo
  //   abierto, no se abre nada nuevo hasta que se cierre; entonces empieza el n.º 1 nuevo. Lo abierto sigue con su stop y su señal de salida (girosHuerfanos).
  const relevo = !!(fijo && conAbiertas && !(x && String(x.k || x.n) === String(fijo)) && (L.retirados || []).some((z) => z && z.relevo && String(z.k) === String(fijo)));
  if (!x) return null;   /* #680 · ningún método que cumpla: no se abre nada (antes podía romper en x.RX) */
  let eq = null; if (!xs) { const E = equipoMiembros(x); if (E === false) return null; if (E) { eq = x; xs = E; x = E[0]; } }
  if (RXm) { x.RX = RXm; if (xs) for (const y of xs) y.RX = RXm; }
  const pocas = !demostrada && labIncompleto(L);   /* #752 · 🩺 el podio salió de un laboratorio con muy pocas criptos: no se abre con él */ if (pocas) log("🩺 Al laboratorio le faltan criptos: no me fío de su podio y no abro nada nuevo (lo abierto sigue con su stop).");
  return { x, xs, eq, IA, U: L.criptos || [], ...(pocas ? { pocas: 1 } : {}), demostrada, autorizado: true, protocolo: PROTOCOLO_EXAMEN, alias, sigueK: relevo ? String(fijo) : !xs || eq ? String((eq || x).k || (eq || x).n) : null, ...(relevo ? { relevo: 1 } : {}), ...(copiaAp && JSON.stringify(copiaAp).length < 200000 ? { aprobCopia: copiaAp } : {}) };   /* #681 · #780 */   /* #572 · autorizado = elegido por esta función (examen nuevo o podio) */
}
// construye la señal de una pieza (a o b) del método: receta de la IA por su id, o señal clásica por su posición en la lista (se comprueba con el nombre)
function pieza(S0, IA, RX, idx, iaId, fx = null, D = null) {
  if (fx && fx.r) { if (!D) return null; const r = FX.valida(fx.r); return r && r.u !== undefined ? { fn: FX.senalFormula(r, D.M, D.U, D.T), nom: `🧠 Invento «${fx.n}»` } : null; }   /* #704 · familia inventada: se calcula con su receta guardada */
  if (iaId) { const r = IA.find((z) => z.id === iaId); return r ? { fn: RX.senalReceta(r), nom: `🤖 IA «${r.nombre}»` } : null; }
  const s = S0[idx]; return s ? { fn: s.fn, nom: `${s.fam} ${JSON.stringify(s.p)}` } : null;
}

// v456 · estado anterior (cifrado) para recordar el método de cada posición abierta
// v465 · distingue «no hay estado todavía» (ok, nuevo) de «hay estado pero no se ha podido leer o descifrar» (ok:false → no se abre nada)
async function leeAnterior() { const pw = env("REAL_VIEW_PASS"); if (!pw) return { ok: false, motivo: "falta la clave del estado" };
  for (let i = 0; i < 3; i++) { try { const r = await F(`https://raw.githubusercontent.com/${REPO}/${RAMA}/${ARCH}?t=${Date.now()}`, { signal: AbortSignal.timeout(20000) }); if (r.status === 404) { if (await ramaExiste(RAMA, { f: F, repo: REPO, token: TOKEN })) throw new Error("404 falso");   /* #747 · la rama existe: no es la primera vez, es un fallo de GitHub; no se empieza de cero */ return { ok: true, S: null, nuevo: 1 }; } if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(), { openAny } = await import("./real-cfg.mjs"), o = await openAny(j, [pw, env("REAL_VIEW_PASS_OLD")]); if (o.error) throw new Error(o.error); return { ok: true, S: o.j }; }   /* v1.0 · G6-C5 · también con la contraseña ANTERIOR (tras cambiarla; al guardar ya queda con la nueva) */ catch (e) { await deps.espera(1500 * (i + 1)); } }
  return { ok: false, motivo: "no he podido leer el estado guardado de Hyperliquid" }; }
// ---------- estado cifrado (para verlo en la app) ----------
// #712 · 🤝 si esta ronda trabaja SIN el cerrojo (otra tarda y hay que cerrar o proteger igual) y mientras otro proceso ha guardado algo, no se pisa: se juntan
//   los dos. Lo mío manda en lo que he tocado; se conserva lo que el otro abrió, sus intenciones, sus stops y su registro. Lo que yo he cerrado no vuelve.
let BASE_T = null, YA_VISTOS = new Set();   /* #753 · los estados que esta ronda ya tuvo en cuenta (el de partida y los suyos) */
export function fundeEstado(mio, otro) { if (!otro || typeof otro !== "object") return mio; const cerr = new Set((mio.ops || []).filter((o) => o.x === "cierra").map((o) => o.c)), pm = { ...(mio.pm || {}) };
  const tO = Date.parse(otro.t) || 0, cO = new Set((otro.ops || []).filter((o) => o.x === "cierra").map((o) => o.c)), aM = new Set((mio.ops || []).filter((o) => o.x === "abre").map((o) => o.c));
  for (const c of Object.keys(pm)) if (cO.has(c) && !(otro.pm || {})[c] && !aM.has(c) && !(+pm[c].t0 > tO)) delete pm[c];   /* #748 · la que el otro acaba de cerrar no resucita */
  for (const [c, m] of Object.entries(otro.pm || {})) if (!pm[c] && !cerr.has(c)) pm[c] = m; else if (pm[c] && m && +pm[c].t0 === +m.t0 && (m.man || pm[c].man) && (+m.manT || 0) > (+pm[c].manT || 0)) pm[c] = { ...pm[c], sp: m.sp, man: m.man, manT: m.manT };   /* #777 · el stop que acabas de mover tú no se pierde */
  const max = (a, b) => { const o = { ...(b || {}) }; for (const [k, v] of Object.entries(a || {})) o[k] = Math.max(+v || 0, +o[k] || 0); return Object.keys(o).length ? o : undefined; }, junta = (a, b) => { const o = { ...(b || {}), ...(a || {}) }; return Object.keys(o).length ? o : undefined; }, primero = [mio.frenoDesde, otro.frenoDesde].filter(Boolean).sort()[0];
  const lista = (a, b) => [...new Map([...(Array.isArray(b) ? b : []), ...(Array.isArray(a) ? a : [])].filter((x) => x && typeof x === "object").map((x) => [JSON.stringify(x), x])).values()].sort((x, y) => (Date.parse(x.t) || +x.t || 0) - (Date.parse(y.t) || +y.t || 0)).slice(-300);
  const resto = { frenoDesde: primero, enfria: max(mio.enfria, otro.enfria), enfriaT0: max(mio.enfriaT0, otro.enfriaT0), ajenasPos: junta(mio.ajenasPos, otro.ajenasPos), porIdent: junta(mio.porIdent, otro.porIdent), apartados: junta(mio.apartados, otro.apartados), hist: lista(mio.hist, otro.hist), slip: lista(mio.slip, otro.slip), sinTpsl: mio.sinTpsl || otro.sinTpsl, reconciliar: mio.reconciliar || otro.reconciliar };   /* #748 · descansos, freno, apartados e historia también se juntan */
  for (const k of Object.keys(resto)) if (resto[k] === undefined || (Array.isArray(resto[k]) && !resto[k].length)) delete resto[k];
  const cls = new Set((mio.intentos || []).filter((i) => i && i.cl).map((i) => i.cl)), un = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];
  return { ...mio, ...resto, pm, intentos: [...(mio.intentos || []).filter(Boolean), ...(otro.intentos || []).filter((i) => i && !cls.has(i.cl) && !(mio.intentos || []).some((m) => m && !m.cl && !i.cl && m.c === i.c && m.t === i.t))], ...(mio.misStops || otro.misStops ? { misStops: un(otro.misStops, mio.misStops) } : {}), ...(mio.reg || otro.reg ? { reg: { ...(otro.reg || {}), ...(mio.reg || {}) } } : {}) }; }
async function guarda(estado) { if (!MX_ACT && BASE_T) { try { const L2 = await leeAnterior(); if (L2.ok && L2.S && L2.S.t && L2.S.t !== BASE_T && L2.S.t !== estado.t && !YA_VISTOS.has(L2.S.t)) {   /* #753 · GitHub puede servir todavía el estado de ANTES de mi primer guardado: ese no es de otro proceso; juntarlo resucitaba lo ya cerrado o aclarado */ estado = fundeEstado(estado, L2.S); log("Otro proceso ha guardado mientras tanto: junto los dos estados (no piso el suyo)."); } } catch (e) {} } const ok = await guarda0(estado); if (ok && estado.t) { BASE_T = estado.t; YA_VISTOS.add(estado.t); } return ok; }
async function guarda0(estado, op = null) { if (deps.guardar) { const r = await deps.guardar(estado, op); return r !== false; }   // v465 · devuelve si se ha guardado de verdad
  const pw = env("REAL_VIEW_PASS"); if (!TOKEN || !pw) return false; const { encrypt } = await import("./real-cfg.mjs");
  const out = { enc: 1, t: (op && op.t) || new Date().toISOString(), ...(faltaMucho(estado.vivas) && !estado.preApertura ? { falta: estado.vivas.de - estado.vivas.n, faltaH: estado.vivas.h } : {}) /* #778 · solo cuántas, nunca cuáles */, ...(await encrypt(JSON.stringify(estado), pw)) };   /* #777 · op.t: mover un stop no cuenta como ronda hecha */
  const sh = (c) => execSync(c, { stdio: "pipe", encoding: "utf8" }), pub = path.join(process.cwd(), ".pubhlreal"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, ARCH), JSON.stringify(out));
  const g = (c) => sh(`git -C "${pub}" ${c}`); g(`init -q -b ${RAMA}`); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add " + ARCH); g(`commit -q -m "hyperliquid ${out.t}"`);
  for (let i = 0; i < 4; i++) { try { g(`push -q ${op && op.sha ? `--force-with-lease=${RAMA}:${op.sha}` : "-f"} https://x-access-token:${TOKEN}@github.com/${REPO}.git ${RAMA}`); if (op) op.sha = String(g("rev-parse HEAD")).trim(); return true; } catch (e) { await sleep(3000); } } return false;
}
async function aviso(txt) { if (deps.aviso) return deps.aviso(txt); try { const AV = await import("./avisos.mjs"); await AV.tg(txt); } catch (e) {} }
const D2 = (x) => (Math.round(x * 100) / 100).toFixed(2).replace(".", ",");

// v460 · 🔐 CANDADO ATÓMICO de la ronda: una etiqueta de git por hora (hl-lock-AAAAMMDDHH) creada con la API de GitHub. Crear una referencia que
//   ya existe falla (422), así que solo UN proceso puede conseguirla aunque dos lo intenten a la vez. Lleva el identificador del proceso.
//   Al ser una por hora, nunca se queda un candado «colgado» bloqueando las horas siguientes. Las etiquetas de más de 2 días se borran.
export async function candado(clave) {
  if (!TOKEN) return { ok: false, err: "sin token de GitHub" };   // v470 · sin GitHub NO hay candado: esta hora no se abre nada (solo se cierra y se protege)
  const H0 = { Authorization: "Bearer " + TOKEN, Accept: "application/vnd.github+json", "Content-Type": "application/json" };
  try { let sha = env("GITHUB_SHA"); if (!/^[0-9a-f]{40}$/.test(sha)) { const r0 = await F(`https://api.github.com/repos/${REPO}/git/ref/heads/main`, { headers: H0, signal: AbortSignal.timeout(15000) }); sha = r0.ok ? (await r0.json()).object.sha : ""; }
    if (!sha) return { ok: false, err: "sin sha" };
    const r = await F(`https://api.github.com/repos/${REPO}/git/refs`, { method: "POST", headers: H0, body: JSON.stringify({ ref: `refs/tags/hl-lock-${clave}`, sha }), signal: AbortSignal.timeout(15000) });
    if (r.status === 201) return { ok: true, quien: env("GITHUB_RUN_ID") || "local" };
    if (r.status === 422) return { ok: false, ocupado: 1 };
    return { ok: false, err: "HTTP " + r.status }; } catch (e) { return { ok: false, err: String(e.message).slice(0, 60) }; } }
// #589 · auditoría #588 (H-02 + M-01): 🔒 CERROJO compartido por la ronda y el «Cerrar» inmediato. Mientras uno toca posiciones y stops, el otro
//   espera: así nunca se cruzan (ni sus firmas). Es una etiqueta fija «hl-mx» que apunta a una etiqueta anotada con la hora: crearla es atómico (si ya
//   existe, 422) y, si se quedó colgada más de 20 min (un proceso que murió), se quita. Al terminar se borra.
export const MX_REF = "tags/hl-mx", MX_VIEJO = 45 * 60e3;   // #590 · H-02 · más que lo máximo que puede durar cualquier ejecución (30 min)
let MX_SHA = null;   // #590 · H-02 · el cerrojo es de QUIEN lo creó: se suelta solo si sigue apuntando a nuestra etiqueta
export async function cerrojo(esperaMax = 5 * 60e3) { if (!TOKEN) return { ok: false, err: "sin token de GitHub" };
  const H0 = HGH(), B = `https://api.github.com/repos/${REPO}/git`, fin = Date.now() + esperaMax;
  try { let sha = env("GITHUB_SHA"); if (!/^[0-9a-f]{40}$/.test(sha)) { const r0 = await F(`${B}/ref/heads/main`, { headers: H0, signal: AbortSignal.timeout(15000) }); sha = r0.ok ? (await r0.json()).object.sha : ""; } if (!sha) return { ok: false, err: "sin sha" };
    for (let i = 0; i < 200; i++) {
      const rt = await F(`${B}/tags`, { method: "POST", headers: H0, body: JSON.stringify({ tag: "hl-mx", message: "cerrojo " + (env("GITHUB_RUN_ID") || "local"), object: sha, type: "commit", tagger: { name: "bot", email: "bot@users.noreply.github.com", date: new Date().toISOString() } }), signal: AbortSignal.timeout(15000) });
      if (rt.status !== 201) return { ok: false, err: "HTTP " + rt.status }; const tsha = (await rt.json()).sha;
      const r = await F(`${B}/refs`, { method: "POST", headers: H0, body: JSON.stringify({ ref: "refs/" + MX_REF, sha: tsha }), signal: AbortSignal.timeout(15000) });
      if (r.status === 201) { MX_SHA = tsha; return { ok: true, sha: tsha }; } if (r.status !== 422) return { ok: false, err: "HTTP " + r.status };
      const g = await F(`${B}/ref/${MX_REF}`, { headers: H0, signal: AbortSignal.timeout(15000) }); if (g.status === 404) continue;
      if (g.ok) { const o = ((await g.json()) || {}).object; if (o && o.type === "tag" && o.sha) { const t = await F(`${B}/tags/${o.sha}`, { headers: H0, signal: AbortSignal.timeout(15000) }); const d = t.ok ? Date.parse((((await t.json()) || {}).tagger || {}).date) : NaN;
          if (Date.now() - d > MX_VIEJO) { const g2 = await F(`${B}/ref/${MX_REF}`, { headers: H0, signal: AbortSignal.timeout(15000) }); const o2 = g2.ok ? ((await g2.json()) || {}).object : null;   // #596 · BAJO-10 · justo antes de borrar: ¿sigue siendo EL MISMO?
            if (o2 && o2.sha === o.sha) { log("Cerrojo colgado de un proceso anterior: lo quito."); await F(`${B}/refs/${MX_REF}`, { method: "DELETE", headers: H0, signal: AbortSignal.timeout(15000) }).catch(() => {}); } continue; } } }
      if (Date.now() >= fin) return { ok: false, ocupado: 1 }; await deps.espera(10000); }
    return { ok: false, ocupado: 1 }; } catch (e) { return { ok: false, err: String(e.message).slice(0, 60) }; } }
export async function sueltaCerrojo() { if (!TOKEN || !MX_SHA) return "nada"; const mio = MX_SHA; MX_SHA = null; const B = `https://api.github.com/repos/${REPO}/git`;
  try { const g = await F(`${B}/ref/${MX_REF}`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); if (g.status === 404) return "ya no estaba";
    if (!g.ok) { log("⚠️ Cerrojo: no he podido comprobar si sigue siendo mío (HTTP " + g.status + "); lo dejo (caduca solo en 45 min)."); return "sin comprobar"; }
    const o = ((await g.json()) || {}).object; if (!o || o.sha !== mio) { log("Cerrojo: ya no es mío (otro proceso lo tiene): no lo toco."); return "ajeno"; }
    const d = await F(`${B}/refs/${MX_REF}`, { method: "DELETE", headers: HGH(), signal: AbortSignal.timeout(15000) }); if (d.ok || d.status === 204) return "suelto";
    log("⚠️ Cerrojo: no he podido soltarlo (HTTP " + d.status + "); caduca solo en 45 min."); return "fallo"; }   /* #590 · M-07 · se dice si falla */
  catch (e) { log("⚠️ Cerrojo: no he podido soltarlo (" + String(e.message).slice(0, 60) + ")."); return "fallo"; } }
// #590 · auditoría #589 (H-03) · ✋ VETO de 24 h: al pulsar «Cerrar», esa cripto no se vuelve a abrir (ni recargar) en 24 h, aunque su método diga
//   «entra». Se apunta ANTES de cerrar, con una etiqueta de git «hl-veto-<código>-<hora>». El registro es público: el código es una huella (HMAC con
//   tu contraseña) que no deja saber qué cripto es. La ronda lo mira JUSTO antes de mandar cada apertura o recarga; si no lo puede mirar, no abre.
export const VETO_MS = 24 * 3600e3;
export const vetoId = (coin, pass) => createHmac("sha256", String(pass || "")).update("veto:" + coin).digest("hex").slice(0, 16);
export async function ponVeto(coins) { const pass = env("REAL_VIEW_PASS"); if (!pass) return false; return ponMarca("hl-veto", coins.map((c) => vetoId(c, pass))); }
// #600 · marca genérica (veto o «sigue»): solo vale si luego se LEE. ids = huellas HMAC de la cripto (nunca su nombre) o «todas»
export async function ponMarca(pref, ids) { if (!TOKEN) return false; let ok = true;
  try { let sha = env("GITHUB_SHA"); if (!/^[0-9a-f]{40}$/.test(sha)) { const r0 = await F(`https://api.github.com/repos/${REPO}/git/ref/heads/main`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); sha = r0.ok ? (await r0.json()).object.sha : ""; } if (!sha) return false;
    for (const id of ids) { const ref = `tags/${pref}-${id}-${tagHora(new Date().toISOString())}`, r = await F(`https://api.github.com/repos/${REPO}/git/refs`, { method: "POST", headers: HGH(), body: JSON.stringify({ ref: "refs/" + ref, sha }), signal: AbortSignal.timeout(15000) });
      if (!(r.status === 201 || r.status === 422)) { ok = false; continue; }
      const g = await F(`https://api.github.com/repos/${REPO}/git/ref/${ref}`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); if (!g.ok) ok = false; } } catch (e) { ok = false; }   // #596 · ALTO-02 · solo vale si luego se LEE
  return ok; }
export async function vetada(coin) { if (!TOKEN) return null; const ids = [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")].filter(Boolean).map((p) => vetoId(coin, p)); if (!ids.length) return null;
  try { for (const id of ids) { const r = await F(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/hl-veto-${id}-`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); if (!r.ok) return null; const j = await r.json(); if (!Array.isArray(j)) return null;
      if (j.some((x) => { const k = String(x && x.ref).split("-").pop(); return /^\d{14}$/.test(k) && Date.now() - horaTag(k) < VETO_MS; })) return true; }
    return false; } catch (e) { return null; } }
// #600 · «Cerrar y seguir» y «Quitar bloqueos» liberan la ESPERA tras un cierre antes de hora (la plaza y la cripto). Se lee una vez por ronda y solo si
//   hay algo en espera; si no se puede leer, la espera se mantiene (lo prudente). Devuelve huella → hora más reciente (o null).
export async function leeSigue(pre = "hl-sigue-") { if (!TOKEN) return null; try { const r = await F(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/${pre}`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); if (!r.ok) return null; const j = await r.json(); if (!Array.isArray(j)) return null;
  const m = {}; for (const x of j) { const q = String(x && x.ref).replace("refs/tags/" + pre, "").split("-"), k = q.pop(), id = q.join("-"); if (/^\d{14}$/.test(k) && id) m[id] = Math.max(m[id] || 0, horaTag(k)); } return m; } catch (e) { return null; } }
// #801 · ✋ PRUEBA DIRECTA de que la cerraste TÚ con el botón de la app: al pulsarlo se apunta una marca ANTES de cerrar («Cerrar y seguir» → hl-sigue, «no volver en 24 h» → hl-veto).
//   Si la operación se cerró en los 15 minutos siguientes a su marca, fue tu cierre, esté donde esté su stop. Lo que haga el propio bot no lleva marca. Solo se pregunta si hay alguna por aclarar
export const cerradaConBoton = (marcas, coin, t, ps) => +t > 0 && (marcas || []).some((M) => M && (ps || []).some((p) => { const m = M[vetoId(coin, p)] || 0; return m > 0 && +t >= m - 60e3 && +t <= m + 15 * 60e3; }));
export async function marcaBoton(L, ps, lee = leeSigue) { const D = (L || []).filter((x) => x && x.c && +x.t > Date.now() - 47 * H && x.tuyo !== 2 && !/la liquidó/.test(x.m || "")); if (!D.length) return 0; const Q = await Promise.all(["hl-sigue-", "hl-veto-"].map((p) => Promise.resolve().then(() => lee(p)).catch(() => null))); let n = 0; for (const x of D) if (cerradaConBoton(Q, x.c, x.t, ps)) { x.tuyo = 2; x.m = "la cerraste tú a mano"; n++; } return n; }
async function limpiaVetos() { if (!TOKEN) return; for (const pre of ["hl-veto-", "hl-sigue-"]) try { const r = await F(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/${pre}`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); if (!r.ok) continue; const lim = Date.now() - 2 * 864e5;   // #590 · los vetos de más de 2 días se borran
  for (const x of ((await r.json()) || []).slice(0, 60)) { const k = String(x.ref).split("-").pop(); if (/^\d{14}$/.test(k) && horaTag(k) < lim) await F(`https://api.github.com/repos/${REPO}/git/${x.ref}`, { method: "DELETE", headers: HGH(), signal: AbortSignal.timeout(15000) }).catch(() => {}); } } catch (e) {} }
async function limpiaCandados() { await limpiaVetos().catch(() => {}); if (!TOKEN) return; try { const H0 = { Authorization: "Bearer " + TOKEN, Accept: "application/vnd.github+json" }, r = await F(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/hl-lock-`, { headers: H0, signal: AbortSignal.timeout(15000) }); if (!r.ok) return;
  const lim = new Date(Date.now() - 2 * 864e5).toISOString().replace(/\D/g, "").slice(0, 10); for (const x of (await r.json()).slice(0, 60)) { const k = String(x.ref).replace("refs/tags/hl-lock-", ""); if (/^\d{10}/.test(k) && k.slice(0, 10) < lim) await F(`https://api.github.com/repos/${REPO}/git/${x.ref}`, { method: "DELETE", headers: H0, signal: AbortSignal.timeout(15000) }).catch(() => {}); } } catch (e) {} }
// v466 · 🧯 FRENO POR DOS VÍAS: además del estado cifrado, una etiqueta de git «hl-freno-AAAAMMDDhhmmss». Así, aunque falle el guardado del estado,
//   el freno sigue echado en la ronda siguiente. Se rearma igual: cuando vuelves a guardar los ajustes DESPUÉS de esa hora.
const HGH = () => ({ Authorization: "Bearer " + TOKEN, Accept: "application/vnd.github+json", "Content-Type": "application/json" });
const tagHora = (iso) => new Date(iso).toISOString().replace(/\D/g, "").slice(0, 14), horaTag = (k) => Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), +k.slice(8, 10), +k.slice(10, 12), +k.slice(12, 14));
// v469 · lista COMPLETA de marcas (por páginas; si la API no pagina, se detecta porque no aparece nada nuevo). null = no se ha podido leer
//   v470 · solo se da por buena una lectura COMPLETA demostrable: termina con una página de menos de 100 (o vacía). Cualquier duda = null (fallo):
//   error HTTP o de red en cualquier página, respuesta que no es una lista, una página que repite marcas ya leídas o llegar al límite de páginas sin terminar.
export const MARCAS_MAX_PAG = 50;
async function listaMarcas() { const vistas = new Set();
  for (let pg = 1; pg <= MARCAS_MAX_PAG; pg++) { const r = await F(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/hl-freno-?per_page=100&page=${pg}`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); if (!r.ok) return null;
    const j = await r.json(); if (!Array.isArray(j)) return null; const a = j.map((x) => String(x && x.ref));
    if (a.some((x) => vistas.has(x))) return null;   // página repetida o solapada: no se puede demostrar que se ha leído todo
    for (const x of a) vistas.add(x);
    if (a.length < 100) return [...vistas].map((ref) => ({ ref, k: ref.replace("refs/tags/hl-freno-", "") })).filter((x) => /^\d{14}$/.test(x.k)); }
  return null; }   // límite de páginas alcanzado sin terminar
export async function marcasFreno() { if (!TOKEN) return { ok: false, sinToken: 1 };   /* v470 · sin GitHub no se ha leído nada: es un FALLO */
  try { const L = await listaMarcas(); if (!L) return { ok: false }; const ts = L.map((x) => horaTag(x.k)); return { ok: true, t: ts.length ? Math.max(...ts) : null }; } catch (e) { return { ok: false }; } }
export async function ponMarcaFreno(iso) { if (!TOKEN) return false;   // v468 · sin GitHub no hay marca: se cuenta como NO puesta
  try { let sha = env("GITHUB_SHA"); if (!/^[0-9a-f]{40}$/.test(sha)) { const r0 = await F(`https://api.github.com/repos/${REPO}/git/ref/heads/main`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); sha = r0.ok ? (await r0.json()).object.sha : ""; } if (!sha) return false;
    const r = await F(`https://api.github.com/repos/${REPO}/git/refs`, { method: "POST", headers: HGH(), body: JSON.stringify({ ref: `refs/tags/hl-freno-${tagHora(iso)}`, sha }), signal: AbortSignal.timeout(15000) }); if (r.status === 201) return true;
    // v468 · un 422 solo vale si la etiqueta EXISTE de verdad (se comprueba)
    if (r.status === 422) { const r2 = await F(`https://api.github.com/repos/${REPO}/git/ref/tags/hl-freno-${tagHora(iso)}`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); return r2.status === 200; } return false; } catch (e) { return false; } }
// v468 · al rearmar el freno, se borran las marcas anteriores a tu guardado de ajustes (así la lista nunca crece)
//   v469 · TODAS (por páginas) y se COMPRUEBA que ya no están; devuelve true si ha quedado limpio (las que queden no estorban: son anteriores a tu guardado)
export async function limpiaMarcasFreno(hasta) { if (!TOKEN) return false;   /* v470 · sin GitHub no se ha limpiado nada */ try { const L = await listaMarcas(); if (!L) return false; const viejas = L.filter((x) => horaTag(x.k) < hasta); if (!viejas.length) return true;
    for (const x of viejas) await F(`https://api.github.com/repos/${REPO}/git/${x.ref}`, { method: "DELETE", headers: HGH(), signal: AbortSignal.timeout(15000) }).catch(() => {});
    const L2 = await listaMarcas(); return !!L2 && !L2.some((x) => horaTag(x.k) < hasta); } catch (e) { return false; } }
// v460 · cierra UNA posición sin que un fallo pare a las demás; devuelve si Hyperliquid confirma el cierre
// v476 · 📏 DESLIZAMIENTO REAL: en cada orden ejecutada se apunta cuánto peor (o mejor) salió el precio que el precio medio del mercado en ese momento.
//   Positivo = peor. Se guarda (solo porcentajes y fecha) en el estado cifrado para comparar con lo que supone el laboratorio (0,05 % por lado).
let SLIPS = null;
export const SLIP_LAB_PCT = 0.05, SLIP_FRENO_N = 20, PERSIGUE_MAX = 0.01;   /* #788 · 1 % (medido en 3 años con precios al minuto y 15 métodos: con 0,3 % se tiraban las rupturas buenas; el tope de 1 % evita comprar en pleno pico) · #568: el laboratorio entra al cierre de la vela; si el precio ya se ha ido más de un 0,3 % en contra, no se persigue */   // v479 · lo que supone el laboratorio por orden (caza-hl: 0,0005) y mínimo de órdenes para el freno
export function deslizamiento(compra, mid, px) { if (!(mid > 0) || !(px > 0)) return null; return +((compra ? px / mid - 1 : 1 - px / mid) * 100).toFixed(4); }
// #803 · 🎯 a qué precio salió de verdad cada STOP del bot frente al precio en que estaba puesto. Va en su propia lista (slipStop): el freno por deslizamiento y los avisos siguen mirando solo lo que manda el bot
//   Solo los stops del bot: ni los que cerraste tú, ni tu propio stop, ni una liquidación. El precio es la media de todo lo que se cerró en ese momento
export function slipDeStop(z, fills) { if (!z || z.tuyo || !z.c || !(+z.sp > 0) || !(+z.t > 0) || !(z.l === 1 || z.l === -1) || /liquidó/.test(z.m || "")) return null; let q = 0, v = 0; for (const f of fills || []) if (f && f.coin === z.c && /^Close/i.test(String(f.dir)) && Math.abs(+f.time - +z.t) < 60e3 && +f.sz > 0 && +f.px > 0) { q += +f.sz; v += +f.sz * +f.px; } const px = q > 0 ? v / q : +z.px, d = deslizamiento(z.l < 0, +z.sp, px); return d == null || d < -2 ? null : { t: new Date(+z.t).toISOString(), c: z.c, d }; }
// las que ya se cerraron antes de esta versión, con el último stop que quedó apuntado en su historia
export function slipViejos(hist, fills) { const L = Array.isArray(hist) ? hist : [], out = []; for (const h of L) { if (!h || h.e !== "cierra" || h.tuyo || !(+h.t0 > 0) || !/su stop/.test(h.m || "")) continue; const u = L.filter((x) => x && x.c === h.c && x.l === h.l && +x.t >= +h.t0 - 10 * 60e3 && +x.t <= +h.t && (x.e === "stop" || x.e === "abre")).sort((a, b) => +b.t - +a.t)[0]; const s = u && slipDeStop({ ...h, sp: u.e === "stop" ? +u.px : +u.sp }, fills); if (s) out.push(s); } return out; }
const anotaSlip = (x, compra, mid, px) => { const d = deslizamiento(compra, mid, px); if (d != null && SLIPS) { SLIPS.push({ t: new Date().toISOString(), x, d }); if (SLIPS.length > 300) SLIPS.splice(0, SLIPS.length - 300); } };
async function cierraUna(p, I, mids, PK, holgura = SLIP) { try { const lado = +p.szi > 0, mid = +mids[p.coin] || +p.entryPx; const pide = Math.abs(+p.szi), r = await mandar(orden(I.a, !lado, precioOk(mid * (lado ? 1 - holgura : 1 + holgura), I.szd), pide, true), PK); if (r.ok && +mids[p.coin] > 0) anotaSlip("cierra", !lado, +mids[p.coin], r.px);
    // v477 · 🧩 CIERRE PARCIAL: la orden de cierre es «inmediata o se cancela»; si solo se vende una parte, NO cuenta como cerrada (no libera plaza ni dinero)
    if (r.ok && !(r.sz >= pide * 0.999)) return { ok: false, parcial: true, px: r.px, sz: r.sz, err: `solo se ha cerrado una parte (${Math.round((r.sz / pide) * 100)} %); el resto sigue abierto con su stop y se reintenta en la próxima ronda` };
    return r; } catch (e) { return { ok: false, err: String(e.message).slice(0, 80) }; } }
// v460 · señales de la última vela cerrada para el método (separado para poder probar el resto sin datos de mercado)
// #593 · 🚦 SEMÁFORO DEL MERCADO (lo eligió el usuario): cuánto ha cambiado Bitcoin en 30 días. Si ha SUBIDO más de un 10 % («alcista fuerte»), el bot no
//   abre ni recarga CORTOS: en el estudio de 540 días los cortos se quedaban en −0,05 a −1,2 % por operación en ese humor. Lo abierto sigue con su stop y su hora.
export const SEMAFORO_ALZA = 0.10, SEMAFORO_BAJA = -0.10;
// #603 · 🚦⚡ AVISO RÁPIDO: el semáforo de 30 días llega tarde a los rebotes (cuando Bitcoin ya ha subido un 10 % en un mes, los cortos llevan días
//   perdiendo). Si Bitcoin sube más de un 8 % en 7 días, «rebote»: tampoco se abren ni se recargan cortos, aunque el humor de 30 días siga bajista.
//   El humor (r) no cambia (lo usa «apto para este mercado»); el rebote va aparte. Sin vela real de hace 7 días → «sin datos» (por prudencia).
export const SEMAFORO_REBOTE = 0.08;
export const sinCortos = (S) => !!S && (S.r === "alcista" || S.r === "sindatos" || S.rebote === true);
// #596 · auditoría #594 (MEDIO-07): los dos precios tienen que ser velas DE VERDAD (no un hueco rellenado con el precio de antes). La base se busca a ±2 h de
//   hace 30 días; si no hay ninguna real, el semáforo queda «sin datos» y esa hora no se abren cortos (por prudencia).
export function semaforo(D) { const X = D && D.M && D.M.BTC, B = X && X.C, R = X && X.R, n = B ? B.length : 0; if (n < 723 || !(B[n - 1] > 0)) return null;
  const real = (i) => B[i] > 0 && (!R || R[i] === 1); let j = -1; for (const d of [0, -1, 1, -2, 2]) if (real(n - 721 + d)) { j = n - 721 + d; break; }
  if (!real(n - 1) || j < 0) return { c30: null, r: "sindatos" };
  let j7 = -1; for (const d of [0, -1, 1, -2, 2]) if (real(n - 169 + d)) { j7 = n - 169 + d; break; }
  if (j7 < 0) return { c30: null, r: "sindatos" };
  const c30 = B[n - 1] / B[j] - 1, c7 = B[n - 1] / B[j7] - 1;
  return { c30: +c30.toFixed(4), r: c30 > SEMAFORO_ALZA ? "alcista" : c30 < SEMAFORO_BAJA ? "bajista" : "lateral", c7: +c7.toFixed(4), rebote: c7 > SEMAFORO_REBOTE }; }
// #625 · 🚦 si no hay serie de Bitcoin (no está en la lista del método, no se ha podido bajar o está incompleta), el semáforo NO se apaga:
//   queda «sin datos» y esa hora no se abren ni recargan cortos (antes quedaba vacío y los cortos entraban sin semáforo).
export const semaforoSeguro = (D) => semaforo(D) || { c30: null, r: "sindatos" };
export function velasNecesarias(M0) {
  const xs = M0 && M0.xs && M0.xs.length ? M0.xs : M0 && M0.x ? [M0.x] : [], S0 = senales({});
  const esLarga = (i) => i != null && S0[i] && (S0[i].lenta || S0[i].diaria || S0[i].h6 || S0[i].v658);
  const filtroLargo = (f) => f === "a favor de BTC (media de 100 días)" || f === "solo cortos en mercado bajista (BTC < 100 d)" || f === "sin dispersión extrema (p80)";
  const invLargo = (g) => !!(g && g.inv && (g.inv.tr > 0 || (g.inv.rot && g.inv.rot.cada >= 168) || (FX.HS[g.inv.h] || 0) >= 168 || FX.ventMax(g.inv.f) >= 336));
  const fxLargo = (g) => [g.fx, g.fxb].some((z) => z && z.r && FX.ventMax(z.r.f) >= 200);   /* #704 */
  const largo = xs.some((x) => { const g = x && x.g; return !!g && (g.tr > 0 || filtroLargo(g.f) || (!g.fx && esLarga(g.a)) || (!g.fxb && esLarga(g.b)) || invLargo(g) || fxLargo(g)); });
  return largo ? VELAS_LARGO : VELAS;
}
async function cargaMacroSiHaceFalta(M0, D) {
  const xs = M0 && M0.xs && M0.xs.length ? M0.xs : M0 && M0.x ? [M0.x] : [];
  if (!xs.some((x) => x && x.g && x.g.inv && JSON.stringify(x.g.inv.f).includes('"fng"'))) return;
  try { const { leeFearGreed } = await import("./investigador.mjs"); const fng = await leeFearGreed(F); if (fng) D.macro = { fng }; } catch (e) {}
}
// #774 · 🎟️ si hay más señales que huecos, primero la cripto con más dinero movido en los últimos 7 días (la misma regla que el laboratorio). Las cestas (rotación) conservan su orden
export function porTurno(quiere, D) { if (!quiere.length || quiere.some((q) => q.peso != null)) return quiere; const i = D.T.length - 1; return quiere.map((q) => [volSemana(D.M[q.c], i), q]).sort((a, b) => b[0] - a[0]).map((z) => z[1]); }
// #788 · 💧 una moneda casi sin movimiento sale cara al entrar y al salir, y una financiación muy en contra se come la ganancia. Se mide con las mismas velas de la señal:
//   dinero movido en las últimas 24 velas y lo que pagarías al día según las últimas 8 horas (positivo = pagas). Las cestas no se filtran (llevan su propio reparto)
export { VOL24_MIN, FIN_DIA_MAX };   // #789 · los mismos números que el laboratorio (caza-hl2.mjs)
export function mideEntrada(quiere, D) { const i = D.T.length - 1; for (const q of quiere) { const d = D.M[q.c]; if (!d || q.peso != null) continue; q.v24 = vol24(d, i); q.finD = finEnContra(d, i, q.dir); } return quiere; }
export function quitaCaras(quiere, pos, estado) { let n = 0; for (let z = quiere.length - 1; z >= 0; z--) { const q = quiere[z], poco = q.v24 != null && !(q.v24 >= VOL24_MIN), cara = q.finD != null && q.finD > FIN_DIA_MAX; if ((!poco && !cara) || (pos || []).some((p) => p.coin === q.c)) continue; quiere.splice(z, 1); n++; const m = poco ? `mueve poco dinero al día (${(q.v24 / 1e6).toFixed(2).replace(".", ",")} M$; pido 1 M$)` : `pagarías un ${(q.finD * 100).toFixed(2).replace(".", ",")} % al día de financiación (máximo ${String(FIN_DIA_MAX * 100).replace(".", ",")} %)`; apunta(estado.hist, { c: q.c, l: q.dir, e: "no", m }); privado(`💧 ${q.c}: ${m}: no la abro`); } return n; }
async function senalesVivas(M0, idx) {
  // v1.0 · 🎲 con varios métodos (modo especulativo): los datos se leen UNA vez; cada señal lleva las reglas (duración y stop) de su método; si una cripto
  //   la piden dos métodos, manda el primero. Un método que no se reconoce se salta (sin aviso) mientras otro sí funcione.
  const vel = velasNecesarias(M0);   /* #627/#650/#652 · las lentas, familias diarias, filtro BTC 100 d e inventos largos necesitan ~110 días */
  if (M0.xs && M0.xs.length) { const D = await datosVivos(M0.U.filter((c) => idx.has(c)), vel), quiere = [], vistos = new Set(), giros = []; let err = null, ok = 0;
    await cargaMacroSiHaceFalta(M0, D);
    const stats = []; for (const x of M0.xs) { const r = await senalesUno({ ...M0, x }, D); if (r.err) { err = err || r; continue; } ok++; giros.push(...(r.giros || [])); if (r.st) stats.push({ ...r.st, k: x.k, n0: x.n, q: r.quiere.length }); for (const q of r.quiere) if (!vistos.has(q.c)) { vistos.add(q.c); quiere.push({ ...q, g: x.g, k: x.k, n: x.n, esc: escReal(x) }); } }
    return ok ? { quiere: mideEntrada(porTurno(quiere, D), D), stats, giros, sem: semaforoSeguro(D) } : err || { err: "Ningún método especulativo disponible." }; }
  const D1 = await datosVivos(M0.U.filter((c) => idx.has(c)), vel); await cargaMacroSiHaceFalta(M0, D1); const r1 = await senalesUno(M0, D1); return r1 && !r1.err ? { ...r1, quiere: M0.x && M0.x.g && M0.x.g.inv && M0.x.g.inv.rot ? r1.quiere : mideEntrada(porTurno(r1.quiere || [], D1), D1), sem: semaforoSeguro(D1) } : r1; }
// #732 · 🧭 SEÑAL DE SALIDA de las posiciones cuyo método YA NO es el que sigue el bot (salió del podio, cambió el n.º 1 o no hay ninguno). La mayoría de las operaciones
//   se cierran por señal contraria: sin esto, al cambiar de método lo abierto se quedaba solo con el stop. El método se saca de la propia posición (gm) o, en las abiertas
//   antes de este arreglo, de los aprobados o retirados del laboratorio. Solo puede CERRAR; nunca abre. Si no se puede mirar, se dice (y sigue el stop).
// migración: a lo abierto antes de la #732 se le apunta SU método (solo si la clave es exactamente la misma: nunca hereda el del nuevo n.º 1)
export function apuntaMetodo(pm, xs) { let n = 0; for (const m of Object.values(pm || {})) { if (!m || !(+m.tr > 0) || !m.k || (m.gm && m.gn)) continue; const x = (xs || []).find((y) => y && y.g && y.n && y.k === m.k && !Array.isArray(y.g.eq)); if (x) { m.gm = x.g; m.gn = String(x.n).slice(0, 600); n++; } } return n; }
export async function girosHuerfanos({ pos, pm, sigue, idx, lee = null, datosFn = datosVivos }) { const H = (pos || []).filter((p) => { const m = pm[p.coin]; return m && +m.tr > 0 && m.k && !sigue.has(m.k) && !String(m.k).startsWith("tendencia-"); }); if (!H.length) return { giros: [], n: 0, mal: 0 };
  const get = lee || (async (rama, arch) => { const r = await leeGit(rama, arch); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); let L = null; const lab = async () => (L = L || (await get("caza-lab", "caza-lab.json").catch(() => ({})))), G = new Map(); let mal = 0; const giros = [];
  for (const p of H) { const m = pm[p.coin]; let g = m.gm, n = m.gn; if (!g || !n) { const x = [...((await lab()).aprobadas || []), ...((await lab()).retirados || [])].find((z) => z && z.k === m.k); if (x) { g = x.g; n = x.n; if (!Array.isArray(g.eq)) { m.gm = g; m.gn = String(n).slice(0, 600); } } } if (!g || !n || Array.isArray(g.eq)) { mal++; continue; } const z = G.get(m.k) || { g, n, cs: [] }; z.cs.push(p.coin); G.set(m.k, z); }
  for (const [k, z] of G) { try { let IA = [], RX = null; if (z.g.ia || z.g.iab) { RX = await import("./ia-receta.mjs"); const j = await get("ia-lab", "ia-lab.json"), FNk = Object.keys(FILTROS); IA = ((j && j.cripto && j.cripto.recetas) || []).map((r) => RX.validaReceta(r, FNk)).filter(Boolean); }
      const todas = z.g.fx || z.g.fxb || z.g.inv, U = [...new Set(["BTC", ...z.cs, ...(todas ? (await lab()).criptos || [] : [])])].filter((c) => idx.has(c)), Mx = { x: { k, n: z.n, g: z.g, RX }, IA, U }, D = await datosFn(U, velasNecesarias(Mx), { parcial: true }); if (z.g.inv) await cargaMacroSiHaceFalta(Mx, D); const r = await senalesUno(Mx, D); if (r.err || z.cs.some((c) => !D.M[c] || !D.M[c].ultima)) mal += r.err ? z.cs.length : z.cs.filter((c) => !D.M[c] || !D.M[c].ultima).length; for (const q of r.giros || []) if (z.cs.includes(q.c)) giros.push(q); } catch (e) { mal += z.cs.length; } }
  return { giros, n: H.length, mal }; }
async function senalesUno(M0, D) { const g = M0.x.g; if (g && g.inv) return senalesInv(M0, D);
  if (!D.M.BTC) return { err: "Sin datos de BTC; no abro nada esta hora." };
  const S0 = senales(D), A = pieza(S0, M0.IA, M0.x.RX, g.a, g.ia, g.fx, D), B = g.b != null ? pieza(S0, M0.IA, M0.x.RX, g.b, g.iab, g.fxb, D) : null, nomEsperado = `${A && A.nom}${B ? " + confirma " + B.nom : ""}`;
  if (!A || (g.b != null && !B) || !String(M0.x.n).startsWith(nomEsperado)) return { err: "El método del podio no coincide con las señales de este programa; no abro nada (aviso enviado).", avisar: "⚠️ Hyperliquid: no reconozco el método n.º 1 del podio; esta hora no abro nada." };
  const n = D.T.length, i = n - 1, X = contextoFiltros(D.M, D.U, D.T);   /* #670/#671 · mismo contexto causal que el laboratorio (BTC 200h/100d, volatilidad, amplitud 20d y dispersión p80) */
  const filtro = FILTROS[g.f] || FILTROS["sin filtro"], quiere = [];
  // v1.0 · #493 · 🔎 para «Qué hace» (diario cifrado): cuántas monedas mira, cuáles cumplen la idea principal y dónde se quedan (confirmación o filtro)
  const st = { idea: A.nom, conf: B ? B.nom : null, filtro: g.f && g.f !== "sin filtro" ? g.f : null, n: 0, a: [], sinB: [], sinF: [] }, giros = [];   /* #627 · 🐢 giros: la señal contraria cierra una lenta abierta */
  for (const c of D.U) { if (!D.M[c].ultima) continue; let a, b = null; try { a = A.fn(D.M[c], D.T, D.M.BTC); if (B) b = B.fn(D.M[c], D.T, D.M.BTC); } catch (e) { continue; } st.n++;
    const dir = a[i]; if (!dir) continue; st.a.push((dir > 0 ? "▲" : "▼") + c); if (g.tr > 0) giros.push({ c, dir, k: M0.x.k }); if (b) { let ok = false; for (let k = 0; k < 6 && !ok; k++) if (b[i - k] === dir) ok = true; if (!ok) { st.sinB.push(c); continue; } } if (!filtro(dir, i, X, c)) { st.sinF.push(c); continue; } quiere.push({ c, dir, px0: +D.M[c].C[i] || 0, ...(g.tr > 0 ? { atr: atrDiario(D.M[c], D.T, i) } : {}) }); }
  return { quiere, st, giros }; }

async function sueltaCandado(clave) { if (!TOKEN) return; try { await F(`https://api.github.com/repos/${REPO}/git/refs/tags/hl-lock-${clave}`, { method: "DELETE", headers: { Authorization: "Bearer " + TOKEN, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(15000) }); log("Ronda cortada antes de operar: suelto el candado de la hora para que se pueda reintentar."); } catch (e) {} }
// v1.0 · G-4.3 · si la ronda falla ANTES de mandar ninguna orden (p. ej. Hyperliquid no responde), el candado de la hora se suelta: el respaldo puede
//   reintentarla esa misma hora (revisar stops, cerrar por tiempo, freno). Si ya se mandó algo, se queda puesto (nunca dos rondas que operen en la misma hora).
// #601 · 🖐️ «Mirar señales ahora» (botón de la app): una ronda completa fuera de hora, con su PROPIO candado (una revisión a mano por hora,
//   «hl-lock-AAAAMMDDHHm»), así no choca con la de la hora en punto, que sigue sola. El cerrojo compartido impide que dos rondas o un «Cerrar»
//   se crucen. Usa la última vela cerrada, igual que la ronda de la hora. En el diario sale con su hora exacta.
let MANUAL = false, SEGUNDA = false;   // #778 · 🔁 SEGUNDA = segunda pasada de la hora: solo abre señales de las criptos que no dio tiempo a mirar
export async function revisaAhora() { const O = await leeOrden(env("ORDEN"), [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")]);
  if (!O.ok || O.tipo !== "revisa") { log("Revisión a mano: " + (O.err || "orden no válida")); process.exitCode = 1; return { ok: false }; }
  MANUAL = true; try { privado("🖐️ Revisión a mano: la has pedido tú desde la app"); await ronda(); return { ok: true }; } finally { MANUAL = false; } }
// #744 · quita de las señales las monedas retiradas o en votación (y apunta el motivo, para que se vea en la app). Nunca añade ni toca lo abierto
export function quitaVotadas(quiere, V, idx, pos, estado) { let n = 0; for (let z = quiere.length - 1; z >= 0; z--) { const q = quiere[z], I = idx.get(q.c), fuera = !!(I && I.fuera), voto = !!(V && V.has(q.c)); if ((!fuera && !voto) || (pos || []).some((p) => p.coin === q.c)) continue; quiere.splice(z, 1); n++; apunta(estado.hist, { c: q.c, l: q.dir, e: "no", m: fuera ? "Hyperliquid ha retirado esta moneda" : "Hyperliquid está votando si retira esta moneda" }); privado(`🗳️ ${q.c}: ${fuera ? "retirada" : "en votación para retirarse"}: no la abro`); } return n; }
export async function ronda() { CAND_ACT = null; ENVIADO = false; MX_ACT = false; SEGUNDA = false; try { return await ronda0(); } catch (e) { if (CAND_ACT && !ENVIADO) await sueltaCandado(CAND_ACT); throw e; } finally { if (MX_ACT) { MX_ACT = false; await sueltaCerrojo(); } } }
async function ronda0() { PUESTOS.length = 0;
  const forzar = env("FORZAR") === "1" || MANUAL;
  // v441 · una sola ronda por hora aunque la lancen dos sitios (el bot de cada minuto y el horario de respaldo); a mano (FORZAR=1) siempre
  if (!forzar) { try { const r = await F(`https://api.github.com/repos/${REPO}/contents/${ARCH}?ref=${RAMA}`, { headers: { Accept: "application/vnd.github.raw+json", ...(TOKEN ? { Authorization: "Bearer " + TOKEN } : {}) }, signal: AbortSignal.timeout(15000) });
    if (r.ok) { const j = await r.json(), h0 = Math.floor(Date.now() / H) * H; if (j && j.t && Date.parse(j.t) >= h0) { if (+j.falta > 0 && +j.faltaH === h0 && Date.now() - h0 < SEGUNDA_MIN * 60e3) { SEGUNDA = true; log(`🔁 Segunda pasada: faltaron ${+j.falta} criptos por mirar en la ronda de esta hora.`); } else { log("Hyperliquid real: la ronda de esta hora ya está hecha."); return; } } } } catch (e) {} }
  // v460 · 🔐 candado: si otro proceso ya tiene la ronda de esta hora, este no hace nada; si no se puede comprobar, este no ABRE nada (solo cierra y protege)
  const hora = new Date().toISOString().replace(/\D/g, "").slice(0, 10) + (MANUAL ? "m" : SEGUNDA ? "r" : ""), cand = await candado(hora); if (cand.ok) CAND_ACT = hora;   // v461 · también las lanzadas a mano o por el vigilante usan el candado de la hora: nunca dos rondas en la misma hora
  // v1.0 · G4-1.1 · lanzada A MANO o por el botón «Parar» (FORZAR=1) con el candado ya ocupado: NO se sale; se hace la ronda sin abrir nada
  //   (cierra lo que toque, el freno y «parado», y protege). Antes salía «sin hacer nada» y «Parar» no cerraba hasta la hora siguiente.
  if (!cand.ok && cand.ocupado && !forzar) { log("Hyperliquid real: otro proceso ya está haciendo la ronda de esta hora (candado ocupado). No hago nada."); return; }
  if (!cand.ok && cand.ocupado && MANUAL) { log("Revisión a mano: ya hiciste una esta hora; cierro y protejo, pero no abro nada."); privado("🖐️ Ya hiciste una revisión a mano esta hora: no abro nada nuevo (la ronda de la hora en punto sigue sola)."); }
  else if (!cand.ok && cand.ocupado && forzar) log("Hyperliquid real: la ronda de esta hora ya se hizo; como es una orden tuya (p. ej. «Parar»), cierro y protejo, pero no abro nada.");
  let sinCandado = !cand.ok;
  if (cand.ok || forzar) { const mx = await cerrojo(4 * 60e3); MX_ACT = mx.ok; if (!mx.ok && !sinCandado) { sinCandado = true; log(`Hyperliquid real: el «Cerrar» inmediato está trabajando (o no he podido comprobarlo: ${mx.err || "ocupado"}). Esta hora no abro nada; solo cierro y protejo.`); } }   // #589 · H-02
  if (sinCandado && !cand.ocupado && !cand.ok) log(`Hyperliquid real: no he podido comprobar el candado (${cand.err}). Por seguridad esta hora NO abro nada; solo cierro y protejo.`);
  const pk = env("HL_AGENT_KEY"), yo = env("HL_WALLET").toLowerCase();
  if (!pk || !/^0x[0-9a-f]{40}$/.test(yo)) { log("Hyperliquid real: faltan las claves (HL_AGENT_KEY y HL_WALLET). No opero."); return; }
  if (!/^(0x)?[0-9a-fA-F]{64}$/.test(pk)) { log("Hyperliquid real: la clave de agente no tiene el formato correcto (64 caracteres hexadecimales). No opero."); return; }
  const PK = pk.startsWith("0x") ? pk : "0x" + pk, dirDe = deps.direccion || (async (k) => { await libs(); return new ETH.Wallet(k).address.toLowerCase(); }), mia = await dirDe(PK);
  if (mia === yo) { log("⚠️ Has puesto la clave privada de tu cartera principal, no la de un agente. Por seguridad no opero: crea una clave de agente en app.hyperliquid.xyz/API."); await aviso("⚠️ Hyperliquid: la clave que has puesto es la de tu cartera principal (puede retirar dinero). Bórrala de Ajustes y crea una clave de agente en app.hyperliquid.xyz/API."); return; }
  const meta = await info({ type: "meta" }), idx = new Map(meta.universe.map((u, i) => [u.name, { a: i, szd: u.szDecimals, ...(u.isDelisted ? { fuera: 1 } : {}) }]));
  const st = await info({ type: "clearinghouseState", user: yo }), mids = await info({ type: "allMids" });
  let eq = saldoValido(st);
  const pos = posDe(st).map((x) => x.position).filter((p) => +p.szi !== 0);
  let ledOk = true; const led = await leeLedger(yo).then((r) => { if (!r) { ledOk = false; return []; } return r; }, () => { ledOk = false; return []; });   /* #614 · completo */   // v461 · sin el historial de ingresos no se puede calcular el freno → esta hora no se abre nada
  const neto = netoIngresado(led, yo);   // v1.0 · cuenta también los ingresos que no llegan como «deposit»
  // v1.0 · G-4.4 · el USDC que esté en Spot también es tuyo: cuenta para el freno (mover dinero de futuros a Spot ya no lo dispara). Si no se puede leer, 0.
  let spotUsdc = 0, spotOk = true, spotOtros = 0, spotSinPx = 0; try { const sp = await info({ type: "spotClearinghouseState", user: yo }); if (!sp || !Array.isArray(sp.balances)) spotOk = false;   /* v1.0 · G3 · una respuesta sin «balances» no es un 0 */ spotUsdc = ((sp && sp.balances) || []).filter((b) => /^USDC$/i.test(b.coin)).reduce((a, b) => a + (+b.total || 0), 0); if (!(spotUsdc >= 0)) { spotUsdc = 0; spotOk = false; }
    const otras = ((sp && sp.balances) || []).filter((b) => b && !/^USDC$/i.test(b.coin) && +b.total > 0); let pxS = {}; if (otras.length) { try { pxS = preciosSpot(await info({ type: "spotMetaAndAssetCtxs" })); } catch (e) { pxS = {}; } }
    spotOtros = valorSpotOtros(sp && sp.balances, pxS); spotSinPx = spotSinPrecio(sp && sp.balances, pxS); } catch (e) { spotUsdc = 0; spotOk = false; }
  // v1.0 · R6-11 · el dinero que tengas en un vault (p. ej. HLP) sigue siendo tuyo: cuenta para el freno (si no se puede leer, 0, como antes)
  //   #587 · auditoría #586 (H-01): si NO se puede leer, ya no cuenta como 0 a secas: «vaultOk» = false y, como con Spot, no se echa el freno por eso
  let vaultOk = true; try { const v = await info({ type: "userVaultEquities", user: yo }); if (Array.isArray(v)) spotOtros += v.reduce((a, x) => a + (+(x && x.equity) > 0 ? +x.equity : 0), 0); else vaultOk = false; } catch (e) { vaultOk = false; }
  // #623 · 🏦 CUENTA UNIFICADA (auditoría Gemini): en modo «unifiedAccount» o «portfolioMargin» Hyperliquid pone TODO el saldo en Spot y lo de futuros
  //   no vale por separado; sumar los dos contaba el dinero dos veces (el freno no saltaba). Ahora, como la app: en esos modos el total es Spot + vaults.
  //   Si no se puede leer el modo, se usa el de la ronda anterior; sin ninguno, el normal (el de tu cuenta hoy).
  const LA = await leeAnterior(), prev = LA.ok ? LA.S : null, estadoOk = LA.ok; BASE_T = (prev && prev.t) || null; YA_VISTOS = new Set(BASE_T ? [BASE_T] : []);   // #625 · se lee antes: hace falta para el modo de la cuenta
  let modo = null; try { const m = await info({ type: "userAbstraction", user: yo }); if (typeof m === "string") modo = m; } catch (e) {} if (!modo && prev && typeof prev.modo === "string") modo = prev.modo;
  const unificada = /^(unifiedAccount|portfolioMargin)$/.test(modo || "");
  const totalCuenta = unificada ? spotUsdc + spotOtros : eq + spotUsdc + spotOtros;
  if (unificada) eq = spotUsdc;   /* #753 · en una cuenta unificada el dinero para operar está en Spot: antes el tamaño se calculaba con lo de futuros (podía ser 0) */
  if (saldoCeroSospechoso(unificada ? totalCuenta : eq, pos, neto, ledOk)) throw new Error(msgSaldoCero(spotUsdc));
  const netoMal = ledOk && !(neto > 0);   // v466 · lo ingresado neto no es positivo: el freno no tiene base fiable → no se abre nada
  let fillsOk = true; const fills = await info({ type: "userFills", user: yo }).catch(() => { fillsOk = false; return []; });   // v465 · si falla, NO se inventa la antigüedad de las posiciones
  const abierta = (c) => { const f = (fills || []).filter((z) => z.coin === c && /^Open/.test(z.dir)).sort((a, b) => b.time - a.time)[0]; return f ? +f.time : null; };
  if (!estadoOk) { log(`Hyperliquid real: ${LA.motivo}. Esta hora no abro nada ni cierro por tiempo (las posiciones siguen con su stop).`); await aviso(`⚠️ Hyperliquid: ${LA.motivo}. Mientras no pueda leerlo no abro operaciones nuevas ni cierro por tiempo; tus posiciones siguen con su stop.`); }
  // v460 · 🔒 AJUSTES: con los tuyos leídos bien, como siempre. Si no se pueden leer: NO se abre nada; lo ya abierto se gestiona con los últimos
  //   conocidos (si estaba «parado», se sigue cerrando). Sin ninguno conocido: en pausa.
  const lc = await leeCtl(await ctlTFirmado()), prevCtl = prev && prev.ctl && ["on", "pausa", "parado"].includes(prev.ctl.estado) ? validaCtl({}, prev.ctl) : null;
  const CTL = lc.ok ? lc.ctl : prevCtl ? { ...prevCtl, estado: prevCtl.estado === "on" ? "pausa" : prevCtl.estado } : { ...CTL0, estado: "pausa" };
  if (CTL.motor === "podio") CTL.motor = "trailing";   /* #713 · el podio clásico ya no existe: quien lo tuviera puesto sigue al de trailing */
  if (!lc.ok) { log(`Hyperliquid real: ${lc.motivo}. Por seguridad NO abro nada esta hora; lo abierto sigue con su stop y su tiempo.`); if (!prev || !prev.ctlNoLeido) await aviso(`⚠️ Hyperliquid: ${lc.motivo}. Mientras tanto no abro operaciones nuevas (lo abierto sigue con su stop). Si sigue así, vuelve a guardar los ajustes desde la app.`); }
  // #605 · 🚫 retirada automática: se juzga con lo real de la ronda anterior; «Devolver» desde la app deja una marca hl-sigue-metodos
  let AP = { ap: (prev && prev.apartados) || {}, nuevos: [], vueltos: [] }; try { const hay = apartadosActivos(AP.ap).size > 0; const SG = hay ? await (deps.leeSigue || leeSigue)() : null; AP = apartaMetodos(AP.ap, prev && prev.realM, prev && prev.aprende, Date.now(), (SG && SG.metodos) || 0); } catch (e) {}
  if (AP.nuevos.length || AP.vueltos.length) log(`🚫 Retirada automática: ${AP.nuevos.length} apartado(s), ${AP.vueltos.length} vuelve(n).`);
  const M0 = await (deps.metodo || (CTL.motor === "podio" || CTL.motor === "trailing" ? (...a) => metodo(...a.slice(0, 7), CTL.motor, a[7], a[8], a[9]) : metodoTendencia))(CTL.puesto, CTL.esp === true, (prev && prev.espK) || [], (prev && prev.realM) || null, (prev && prev.semaforo) || null, (prev && prev.realReg) || null, apartadosActivos(AP.ap), (prev && prev.sigueK) || null, pos.some((p) => !!(prev && prev.pm && prev.pm[p.coin])), (prev && prev.aprobCopia) || null).catch((e) => { log("No he podido leer el método del laboratorio: " + String((e && e.message) || e).slice(0, 80)); return null; }); const h = M0 && M0.x && M0.x.g ? M0.x.g.h || (M0.x.g.tr > 0 ? 168 : 16) : 16;   /* #627 · un método «lento» lleva h = 0 (no cierra por reloj): nunca 0 como respaldo */
  // v456 · cada posición recuerda SU método (duración y stop): si el método cambia, las abiertas siguen con sus reglas. Las que no lo tienen
  //   apuntado (abiertas antes de esta versión) son del método en uso.
  const pm = (prev && prev.pm) || {}; for (const m of Object.values(pm)) if (m && m.k) m.k = kEstable(m.k);   /* #619 · 🏷️ */
  // v466 · 🧩 ESTADO DESAPARECIDO CON POSICIONES ABIERTAS: no se adoptan (podrían ser tuyas, o de otro método); no se abre nada, no se cierran por tiempo
  //   y no se toca su stop si ya tienen uno que las cubre. Hace falta que lo revises: al volver a guardar los ajustes, el bot las da por suyas.
  // v2.0 · #567 · 🔓 el FRENO de pérdidas solo se rearma con el botón «Rearmar freno» de la app (CTL.rearme), no con cualquier ajuste que guardes
  //   (3.ª auditoría, punto 4: un cambio de % o un reenvío automático de un ajuste pendiente lo rearmaba sin querer)
  const reArmF = (iso) => lc.ok && !!CTL.rearme && Date.parse(CTL.rearme) > Date.parse(iso);
  const reArmA = (iso) => lc.ok && !!CTL.adopta && Date.parse(CTL.adopta) > Date.parse(iso);   // #621 · 🤝 solo con el botón «Son del bot»
  const recon = !estadoOk || !pos.length ? null : LA.nuevo ? new Date().toISOString() : prev && prev.reconciliar && !reArmA(prev.reconciliar) ? prev.reconciliar : null;   /* #622 · solo con «🤝 Son del bot» (antes cualquier ajuste) */
  if (recon) { log("Hyperliquid real: hay posiciones abiertas pero no hay estado guardado del bot. No las adopto, no abro nada y no las cierro por tiempo hasta que lo revises."); if (LA.nuevo) await aviso("⚠️ Hyperliquid: hay posiciones abiertas en la cuenta pero el bot no tiene su estado guardado (se ha borrado o es la primera vez). No las toco (siguen con su stop), no abro nada y no las cierro por tiempo. Revísalas en app.hyperliquid.xyz y, cuando estén como quieras, pulsa «🤝 Son del bot» en los ajustes de Hyperliquid de la app: entonces el bot las gestionará con su método."); }
  // v477 · 🔑 POSICIONES QUE EL BOT NO TIENE APUNTADAS (con su estado bien leído): ya NO se adoptan solas. Solo son suyas si la ronda anterior se cortó
  //   justo al abrir (dejó el estado «antes de abrir») y la posición se abrió en esa ronda. Cualquier otra (p. ej. una que abras tú a mano) no se toca:
  //   no se le cambia el stop ni se cierra por tiempo; ocupa plaza y cuenta como dinero usado, y se avisa una vez. Si vuelves a guardar los ajustes
  //   de Hyperliquid después del aviso, el bot la da por suya.
  // v478 · 🎯 INTENCIONES DE APERTURA: antes de mandar cada apertura, el bot apunta (en el estado cifrado, guardado ANTES de abrir) qué cripto, en qué
  //   dirección, a qué hora, con qué método y qué stops había ya en esa cripto. Una posición que no tiene apuntada solo es suya si coincide con una de
  //   esas intenciones (misma cripto y dirección, abierta entre 1 min antes y 15 min después). Así una respuesta perdida no deja la posición sin gestionar,
  //   y una posición tuya nunca se confunde con una del bot. Las intenciones sin resolver se conservan 6 horas.
  const INT_VENT = 15 * 60e3, INT_VIDA = 6 * H, ahoraR = Date.now();
  const intPrev = (Array.isArray(prev && prev.intentos) ? prev.intentos : []).filter((i) => i && i.c && (i.dudosa || ahoraR - i.t < INT_VIDA));   // v479 · una apertura de resultado desconocido no caduca: se aclara
  // v479 · PRUEBA de que una posición es del bot: en el historial hay ejecuciones de APERTURA en esa cripto y dirección dentro de la ventana de la intención,
  //   que suman exactamente el tamaño de la posición, y la posición no es mayor que la orden que mandó el bot. Devuelve la hora de apertura o null.
  const prueba = (i, p, fl) => { const lado = +p.szi > 0 ? 1 : -1; if (!i || i.c !== p.coin || Math.sign(i.dir) !== lado || !Array.isArray(fl)) return null;
    const mio = deIntento(i, fl), fx = fl.filter((z) => z.coin === p.coin && (lado > 0 ? /^Open Long/ : /^Open Short/).test(String(z.dir)) && +z.time >= i.t - 60e3 && +z.time <= i.t + INT_VENT && mio(z)); if (!fx.length) return null;
    const tam = Math.abs(+p.szi), suma = fx.reduce((a, z) => a + Math.abs(+z.sz || 0), 0);
    if (!(Math.abs(suma - tam) <= tam * 0.001 + 1e-9) || (i.sz > 0 && !(tam <= i.sz * 1.001 + 1e-9))) return null;
    return Math.min(...fx.map((z) => +z.time)); };
  const ajenasPrev = (prev && prev.ajenasPos) || {}, ajenasPos = {}, propias = new Map();   // propias: cripto → stops que ya había antes de que el bot la abriera
  const adopta = (c, i, t0, px = 0) => { const nA = String((i && (i.n || (i.g && i.g.n))) || (M0 && M0.x && M0.x.n) || "").split(" · ")[0].slice(0, 140); pm[c] = { h: (i && i.g && i.g.h) || h, sl: i && i.g ? i.g.sl || 0 : M0 && M0.x && M0.x.g ? M0.x.g.sl || 0 : 0, k: (i && i.g && i.g.k) || (M0 && M0.x ? M0.x.k : null), ...(t0 ? { t0 } : {}), ...(nA ? { n: nA } : {}), ...(i && i.g && i.g.tr > 0 && i.atr > 0 ? { tr: i.g.tr, atr: i.atr, lado: i.dir, ...(px > 0 ? { ext: px, px0: px } : {}), ...(i.g.maxH > 0 ? { maxH: i.g.maxH } : {}) } : {}), ...(i && +i.esc > 0 ? { esc: +i.esc } : {}), ...(i && +i.peso > 0 ? { peso: +i.peso } : {}) };   /* #627 · 🐢 las lentas, con su trailing */   /* #580 · + el nombre (la app ya no dice «método que ya no está en el laboratorio») */ propias.set(c, new Set((i && i.antes) || [])); };
  // v480 · H17: si hay una apertura SIN ACLARAR en esa cripto y dirección y el historial todavía NO muestra ninguna apertura desde entonces (puede ir con retraso),
  //   la posición no se da por ajena: queda «por identificar» (no se toca), se conserva la intención y se sigue sin abrir nada. Solo es ajena si el historial
  //   SÍ muestra cómo se abrió y no cuadra con la orden del bot.
  const sinAperturaVisible = (p, ints, fl) => { const lado = +p.szi > 0 ? 1 : -1, i = (ints || []).find((x) => x && x.dudosa && x.c === p.coin && Math.sign(x.dir) === lado); if (!i || !Array.isArray(fl)) return false;
    return !fl.some((z) => z.coin === p.coin && (lado > 0 ? /^Open Long/ : /^Open Short/).test(String(z.dir)) && +z.time >= i.t - 60e3); };   /* #599 · sin filtrar por número: «aún no se ve cómo se abrió» */
  const porIdentificar = new Set();   // v479 · sin historial de ejecuciones no se puede demostrar de quién es: no se toca, no se adopta y no se da por ajena
  if (!recon) for (const p of pos) if (!pm[p.coin] && estadoOk) {
    const i = fillsOk ? intPrev.find((x) => prueba(x, p, fills) != null) : null, t = i ? prueba(i, p, fills) : null, desde = ajenasPrev[p.coin] || (prev && prev.porIdent && prev.porIdent[p.coin]) || new Date().toISOString();
    if (i) { adopta(p.coin, i, t, +p.entryPx || 0); log("Posición abierta por el bot en una ronda anterior sin confirmar: se recupera y se gestiona."); }
    else if (reArmA(desde) && M0 && M0.x && M0.x.g) adopta(p.coin, null, null, +p.entryPx || 0);   /* #571 · sin método aprobado no se adopta (se quedaría con reglas inventadas: 16 h y sin stop propio); sigue sin tocarse */
    else if (!fillsOk && !ajenasPrev[p.coin]) porIdentificar.add(p.coin);
    else if (!ajenasPrev[p.coin] && sinAperturaVisible(p, intPrev, fills)) porIdentificar.add(p.coin);   // v480 · H17: el historial aún no la muestra
    else ajenasPos[p.coin] = desde; }
  const intentos = intPrev.filter((i) => !pm[i.c] && !ajenasPos[i.c]);   // las que aún no se han resuelto siguen apuntadas
  // v479 · una apertura de resultado DESCONOCIDO se aclara con el historial: si no hay posición ni ejecución de apertura en esa cripto desde entonces, no se hizo.
  //   Mientras siga sin aclararse, no se abre nada nuevo (y se avisa una vez al día).
  for (let k = intentos.length - 1; k >= 0; k--) { const i = intentos[k]; if (!i.dudosa) continue;
    const mio = deIntento(i, fills), hayFill = (fills || []).some((z) => z.coin === i.c && /^Open/.test(z.dir) && +z.time >= i.t - 60e3 && mio(z));
    const hayPos = pos.some((p) => p.coin === i.c && !(ajenasPos[p.coin] && (fills || []).some((z) => z && z.cloid) && !hayFill));   /* #599 · una posición tuya (demostrado: el historial no tiene el número del bot) no mantiene viva la duda */
    if (fillsOk && !hayPos && !hayFill && ahoraR - i.t > 2 * 60e3) { intentos.splice(k, 1); log("Una apertura de resultado desconocido NO se llegó a hacer (comprobado en el historial): se da por aclarada."); continue; }
    // v1.0 · H-003 · SÍ se abrió y ya se ha cerrado entre rondas (p. ej. saltó su stop): el historial lo demuestra → aclarada (si no, bloquearía las aperturas para siempre)
    const tOpen = Math.min(...(fills || []).filter((z) => z.coin === i.c && /^Open/.test(z.dir) && +z.time >= i.t - 60e3 && mio(z)).map((z) => +z.time));
    if (fillsOk && !hayPos && hayFill && (fills || []).some((z) => z.coin === i.c && /^Close/.test(z.dir) && +z.time >= tOpen)) { intentos.splice(k, 1); log("Una apertura de resultado desconocido SÍ se hizo y ya se ha cerrado (comprobado en el historial): se da por aclarada."); } }
  const bloqueoInt = intentos.some((i) => i.dudosa);
  // v480 · una posición que lleva más de un día «por identificar» se avisa una vez al día (sigue sin tocarse y sin abrir nada nuevo)
  const piPrev = (prev && prev.porIdent) || {}, porIdent = {}; for (const c of porIdentificar) porIdent[c] = piPrev[c] || new Date().toISOString();
  const piViejas = Object.entries(porIdent).filter(([, d]) => ahoraR - Date.parse(d) > 24 * H).map(([c]) => c);
  // v465 · cada posición guarda la HORA DE APERTURA confirmada; si falta, se toma del historial (solo si se ha podido leer)
  for (const p of pos) if (pm[p.coin] && !pm[p.coin].t0 && fillsOk) { const t = abierta(p.coin); if (t) pm[p.coin].t0 = t; }
  // v1.0 · G5-1.2 · ESPERA TRAS UN STOP: una posición del bot que ha desaparecido sin que la cerrara él (saltó su stop en Hyperliquid, o la cerraste tú)
  //   deja esa cripto y su plaza «en espera» hasta la hora en que habría cerrado. Así hace lo mismo que el laboratorio que lo examinó (allí la plaza
  //   sigue ocupada hasta su hora de fin) y no vuelve a entrar enseguida en una cripto que se está desplomando.
  const enfria = {}, enfriaT0 = {}, eT0p = (prev && prev.enfriaT0) || {}; for (const [c, t] of Object.entries((prev && prev.enfria) || {})) if (+t > ahoraR) { enfria[c] = +t; enfriaT0[c] = +eT0p[c] || 0; }
  const idas = [];   /* #715 · las que ya no están y no cerró el bot */
  for (const c of Object.keys(pm)) if (!pos.some((p) => p.coin === c)) { const z = pm[c]; idas.push({ c, l: z && z.lado, sp: z && !z.man ? +z.sp || undefined : undefined, k0: +(z && z.t0) || undefined, ...porQueNoEsta(c, z, fills) }); if (z && z.t0 && z.h && !(+z.tr > 0) /* #774 · con trailing no hay hora de fin: su hueco queda libre al salir, como en el laboratorio. Una apertura recuperada sin confirmar heredaba «168 h» y bloqueaba el hueco hasta 7 días */ && z.t0 + z.h * H > ahoraR) { enfria[c] = Math.max(enfria[c] || 0, z.t0 + z.h * H); enfriaT0[c] = Math.max(enfriaT0[c] || 0, +z.t0); } delete pm[c]; }
  if (idas.length) await marcaBoton(idas, [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")].filter(Boolean), deps.leeSigue || leeSigue).catch(() => 0);   /* #801 */
  // #600 · la espera se quita si TÚ la cerraste con «Cerrar y seguir» (o pulsaste «Quitar bloqueos») DESPUÉS de que se abriera. Tras un stop, se mantiene.
  if (Object.keys(enfria).length) { const SG = await (deps.leeSigue || leeSigue)(); if (SG) { const ps = [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")].filter(Boolean); let n = 0;
    for (const c of Object.keys(enfria)) { const tL = Math.max(SG.todas || 0, ...ps.map((p) => SG[vetoId(c, p)] || 0)); if (tL && tL >= Math.floor((enfriaT0[c] || 0) / 1000) * 1000) {   /* las marcas van al segundo */ delete enfria[c]; delete enfriaT0[c]; n++; } }
    if (n) log(`Esperas quitadas porque las cerraste tú («Cerrar y seguir» o «Quitar bloqueos»): ${n}.`); } }
  const enEspera = Object.keys(enfria).filter((c) => !pos.some((p) => p.coin === c));
  // v451 · 🔑 CADUCIDAD DE LA CLAVE DEL BOT: Hyperliquid dice hasta cuándo vale el agente; 30 días antes, aviso diario (a las 10 de la mañana)
  // #578 · auditoría #577 (hallazgo 6): para ABRIR hace falta confirmar que la clave del bot está autorizada y en vigor (cerrar y proteger, siempre)
  let agenteHasta = null, agenteOk = false; try { const ag = await info({ type: "extraAgents", user: yo }), a = (ag || []).find((x) => String(x.address).toLowerCase() === mia);
    agenteOk = !!a && (!(+a.validUntil > 0) || +a.validUntil > Date.now());
    if (a && a.validUntil) { agenteHasta = +a.validUntil; const dias = Math.floor((agenteHasta - Date.now()) / 864e5), hMad = +new Date().toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false });
      if (dias <= 30 && hMad === 10) await aviso(`🔑 Hyperliquid: la clave del bot ${dias <= 0 ? "CADUCA HOY" : `caduca en ${dias} día${dias === 1 ? "" : "s"}`} (${new Date(agenteHasta).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}).\nCrea otra: en Rabby abre app.hyperliquid.xyz/API → nombre «botrading» → Generate → Authorize API Wallet → firma. Copia la Private Key nueva y pégala en la app (⚙️ Ajustes → ☁️ Ajustes → 🪙 Claves → HL_AGENT_KEY). Al usar el mismo nombre, la vieja deja de valer sola.`); }
    else if (ag && !a) { log("⚠️ La clave del bot no aparece entre los agentes autorizados de tu cuenta."); if (new Date().getUTCMinutes() < 10) await aviso("🔑 Hyperliquid: la clave del bot ya no está autorizada en tu cuenta (caducada o borrada). El bot no puede operar: crea otra en app.hyperliquid.xyz/API y pégala en la app (HL_AGENT_KEY)."); } } catch (e) {}
  if (netoMal) { log("Lo ingresado neto en Hyperliquid no es positivo: el freno no tiene una base fiable y esta hora no abro nada."); if (!(prev && prev.netoMal)) await aviso("⚠️ Hyperliquid: según el historial, lo ingresado neto (ingresos − retiradas) no es positivo, así que el freno no puede calcularse. No abriré operaciones nuevas hasta que vuelva a serlo; lo abierto sigue con su stop."); }
  const FM = await marcasFreno(); if (!FM.ok) log("No he podido leer la marca del freno: esta hora no abro nada.");
  // #580 · 🗓️ DÍAS EN EL PODIO: desde cuándo sigue el bot, sin interrupción, a cada método (si sale del podio y vuelve, empieza de cero). Si esta hora
  //   no se ha podido leer el laboratorio, se conservan las fechas (un fallo no reinicia la cuenta). La app lo enseña en cada método del podio.
  const podioDesde = (() => { const ant = (prev && prev.podioDesde) || {}; if (!M0 || !M0.x) return Object.keys(ant).length ? ant : undefined; const ids = M0.xs ? M0.xs.map((y) => (y.esp ? identEsp(y) : String(y.k || y.n))) : M0.x ? [String(M0.x.k || M0.x.n)] : [];
    const o = {}; for (const id of ids) o[id] = ant[id] || new Date().toISOString(); return Object.keys(o).length ? o : undefined; })();
  let abortoSeg = false;   // #621 · 🚨 una apertura quedó (quizá) SIN stop y sin poder cerrarla: esta ronda no se manda ninguna orden más (ni recargas)
  let cierraNotas = null;   /* #778 */
  const hechos = [], estado = { sinTpsl: (prev && prev.sinTpsl) || undefined, podioDesde, sigueK: M0 && !M0.tend && M0.sigueK ? M0.sigueK : (M0 ? undefined : (prev && prev.sigueK) || undefined),   /* #681 · el método que sigue (cifrado) */ espK: M0 && M0.xs && M0.xs.some((y) => y.esp) ? M0.xs.filter((y) => y.esp).map(identEsp) : undefined, enfria: Object.keys(enfria).length ? enfria : undefined, enfriaT0: Object.keys(enfriaT0).length ? enfriaT0 : undefined, porIdent: Object.keys(porIdent).length ? porIdent : undefined, intentos, ajenasPos: Object.keys(ajenasPos).length ? ajenasPos : undefined, agenteHasta, slip: Array.isArray(prev && prev.slip) ? prev.slip.slice(-300) : [], misStops: Array.isArray(prev && prev.misStops) ? prev.misStops : undefined, reconciliar: recon || undefined, netoMal: netoMal ? 1 : undefined, w: yo, ctl: lc.ok ? CTL : prevCtl || CTL, ctlNoLeido: lc.ok ? undefined : 1, t: new Date().toISOString(), eq, neto, ledDiag: ledOk ? ledDiag(led, yo) : undefined, metodo: M0 && M0.x ? M0.x.n : null, motorUsado: CTL.motor || null   /* #689 · con qué ajuste se eligió (la app avisa si lo has cambiado después) */, ops: [], pm, apartados: Object.keys(AP.ap).length ? AP.ap : undefined, modo: modo || undefined, aprobCopia: (M0 && M0.aprobCopia) || (prev && prev.aprobCopia) || undefined /* #780 */ };
  // #715 · 📖 historia de cada operación + 🔀 aviso si cambia el método + 💸 aviso si la financiación se come una posición (solo apuntan y avisan)
  estado.hist = Array.isArray(prev && prev.hist) ? prev.hist.slice(-HIST_MAX) : []; for (const x of idas) apunta(estado.hist, { ...x, e: "cierra", k0: undefined, sp: undefined, t0: x.k0 });
  { const cm = cambioMetodo(prev && prev.metAv, M0 && !M0.tend && !M0.relevo && !M0.pocas ? M0.sigueK : null, M0 && M0.x && M0.x.n); estado.metAv = cm.met; if (cm.a) { apunta(estado.hist, { e: "metodo", n: cortoMet(cm.a), de: cortoMet(cm.de) }); await aviso(textoCambio(cm.de, cm.a, pos.length > 0)); } }
  for (const p of pos) { const m = pm[p.coin], f = m && costeFund(p); if (!f) continue; m.fund = +f.usd.toFixed(4); const nv = nivelFund(f.r); if (nv > (+m.fundAv || 0)) { m.fundAv = nv; const pct = (f.r * 100).toFixed(1).replace(".", ","); apunta(estado.hist, { c: p.coin, l: +p.szi > 0 ? 1 : -1, e: "fund", m: `lleva pagado un ${pct} % en financiación` });
      await aviso(`💸 Hyperliquid: ${p.coin} ${+p.szi > 0 ? "LARGO" : "CORTO"} ya ha pagado ${D2(f.usd)} $ de financiación (un ${pct} % de lo invertido).\n\nNo hago nada: sigue con su stop y sus reglas. Te aviso por si quieres mirarla.`); } }
  for (const x of AP.nuevos) await aviso(textoAparta(x)); for (const x of AP.vueltos) await aviso(`↩️ Hyperliquid: el método «${x.nom || "sin nombre"}» vuelve a poder usarse${x.mano ? " (lo has devuelto tú)" : " (han pasado sus 30 días apartado)"}. Desde ahora solo cuentan sus operaciones nuevas.`);
  { const nuevas = Object.keys(ajenasPos).filter((c) => !ajenasPrev[c]); if (Object.keys(ajenasPos).length) log(`Posiciones que el bot no tiene apuntadas: ${Object.keys(ajenasPos).length} (no las toco).`);
    if (nuevas.length) await aviso(`ℹ️ Hyperliquid: hay ${nuevas.length === 1 ? "una posición" : nuevas.length + " posiciones"} en la cuenta que el bot no ha abierto (${nuevas.join(", ")}). No ${nuevas.length === 1 ? "la" : "las"} toco: ni stop ni cierre por tiempo, y ocupa${nuevas.length === 1 ? "" : "n"} plaza. Si es del bot, pulsa «🤝 Son del bot» en los ajustes de Hyperliquid de la app y la gestionará.`); }
  log(`Hyperliquid real: ${pos.length} posiciones abiertas · ${CTL.estado === "on" ? "activo" : CTL.estado === "pausa" ? "en pausa (no abre nuevas)" : "parado (cierra todo)"} · método ${M0 && M0.tend ? "🐢 tendencia lenta (medias 20/100 diario, trailing 3 ATR)" : M0 && M0.x ? (M0.eq ? "👥 equipo n.º " + CTL.puesto + " del podio (" + M0.xs.length + " métodos a la vez)" : M0.xs ? "🎲 especulativo (" + M0.xs.length + " casi aprobados a la vez)" : "n.º " + CTL.puesto + " del podio") : CTL.esp ? "🎲 especulativo: ningún casi aprobado sirve ahora" : "no disponible"}`);

  // 1) freno: la cuenta ha caído por debajo de lo ingresado menos el freno → cerrar todo y no abrir
  // v465 · 🧯 FRENO ENCLAVADO: una vez salta, se queda echado aunque la cuenta se recupere; solo se rearma cuando TÚ vuelves a guardar los ajustes de Hyperliquid en la app
  // v479 · 🛑 FRENO POR DESLIZAMIENTO: con al menos 20 órdenes ejecutadas, si de media se paga más del triple de lo que supone el laboratorio (0,05 % por
  //   orden), no se abre nada nuevo y se avisa. NO cierra posiciones ni toca sus stops. Se levanta solo cuando la media vuelve a estar por debajo.
  const slipDesde = Math.max(Date.now() - 14 * 864e5, lc.ok && CTL.vs && +CTL.vs.estado > 0 ? Math.min(Date.now(), +CTL.vs.estado) : 0);   /* #753 · solo vuelve a contar si tocas Activo/Pausa: antes, guardar cualquier ajuste borraba este freno */   // v1.0 · G-4.4 · antes podía quedarse echado para siempre (sin órdenes nuevas, la media no cambiaba)
  const slipVal = (estado.slip || []).filter((x) => x && (x.x === "señal" || x.x === "cierra")   /* #568 · al abrir cuenta lo que se paga respecto al CIERRE de la vela (lo que supone el laboratorio), no solo respecto al precio del momento */ && Number.isFinite(+x.d) && !(Date.parse(x.t) < slipDesde)), slipMed = slipVal.length ? slipVal.reduce((a, x) => a + +x.d, 0) / slipVal.length : 0;
  const frenoSlip = slipVal.length >= SLIP_FRENO_N && slipMed > 3 * SLIP_LAB_PCT;
  estado.frenoSlip = frenoSlip ? { n: slipVal.length, media: +slipMed.toFixed(4) } : undefined;
  if (frenoSlip && !(prev && prev.frenoSlip)) await aviso(`🛑 Hyperliquid: en las últimas ${slipVal.length} órdenes se ha pagado de media un ${slipMed.toFixed(2).replace(".", ",")} % de deslizamiento, más del triple de lo que supone el laboratorio (${SLIP_LAB_PCT.toString().replace(".", ",")} %). No abro operaciones nuevas hasta que baje; lo abierto sigue igual, con su stop.`);
  if (!frenoSlip && prev && prev.frenoSlip) await aviso("✅ Hyperliquid: el deslizamiento medio ha vuelto a lo normal; vuelvo a poder abrir operaciones.");
  try { const S0 = prev && Array.isArray(prev.slipStop) ? prev.slipStop : null, N = S0 ? idas.map((x) => slipDeStop(x, fills)).filter(Boolean) : slipViejos(estado.hist, fills); estado.slipStop = [...(S0 || []), ...N].slice(-150); } catch (e) { estado.slipStop = (prev && prev.slipStop) || undefined; }   /* #803 · solo mide: no abre, no cierra ni frena nada */
  SLIPS = estado.slip;   // v476 · aquí se van apuntando los deslizamientos de esta ronda
  const frenoMarca = FM.ok && FM.t && !reArmF(new Date(FM.t).toISOString()) ? new Date(FM.t).toISOString() : null;   // v466 · la segunda vía
  const frenoAhora = neto > 0 && totalCuenta < neto * (1 - CTL.freno),   /* #623 · sin contar dos veces en cuenta unificada */   /* v1.0 · R6-11 · también las otras criptos de Spot y los vaults: cambiar USDC por otra cosa no es una pérdida */ frenoEst = prev && prev.frenoDesde && !reArmF(prev.frenoDesde) ? prev.frenoDesde : null, frenoPrev = frenoEst || frenoMarca;
  // v1.0 · G2-4 · si NO se ha podido leer Spot y sin él saltaría el freno (y no estaba ya echado), no se sabe si es una caída de verdad: esta hora no se hace nada
  if (frenoAhora && !spotOk && !frenoPrev) throw new Error("No he podido leer tu saldo en Spot y sin él saltaría el freno. Esta hora no hago nada (ni echo el freno); lo reintento.");
  if (frenoAhora && !vaultOk && !frenoPrev) throw new Error("No he podido leer tu dinero en vaults y sin él saltaría el freno. Esta hora no hago nada (ni echo el freno); lo reintento.");   /* #587 · H-01 */
  const freno = frenoAhora || !!frenoPrev, parar = CTL.estado === "parado", todo = freno || parar;
  let marcaOk = true; if (freno) { estado.frenoDesde = frenoPrev || new Date().toISOString(); if (!(FM.ok && FM.t && FM.t >= Date.parse(estado.frenoDesde) - 1000)) marcaOk = await ponMarcaFreno(estado.frenoDesde); } else { if (prev && prev.frenoDesde) log("Freno rearmado: has pulsado «Rearmar freno» después de que saltase."); if (FM.ok && FM.t && lc.ok && CTL.rearme && !(await limpiaMarcasFreno(Date.parse(CTL.rearme)))) { estado.limpiezaFreno = 1; log("No he podido borrar del todo las marcas viejas del freno; lo reintento en la próxima ronda."); if (!(prev && prev.limpiezaFreno)) await aviso("ℹ️ Hyperliquid: no he podido borrar las marcas viejas del freno. No estorban (son anteriores a tu último guardado de ajustes, así que el freno está rearmado); lo reintento cada hora."); } }
  // 2) cerrar las que ya han cumplido su tiempo (con 10 min de margen) o todas si salta el freno o está parado.
  //    v460 · cada cierre va por separado (un fallo no para a los demás) y, si había que cerrar todo, se comprueba en Hyperliquid y se reintenta
  for (const p of pos) { const c = p.coin, t0 = (pm[c] && pm[c].t0) || (fillsOk ? abierta(c) : null), edad = t0 ? Date.now() - t0 : null, I = idx.get(c); if (!I) continue;
    if (!todo && (edad == null || !estadoOk || !pm[c])) { if (edad == null) log("No sé desde cuándo está abierta una posición: no la cierro por tiempo esta hora (sigue con su stop)."); continue; }   // v465 · sin dato fiable, no se cierra por tiempo
    // #627 · 🐢 LENTAS: no cierran por reloj. Cada hora se mira el TRAILING: el mejor precio desde la entrada ∓ tr × ATR diario (fijado al entrar)
    //   × precio de entrada; si el precio de ahora lo cruza, se cierra. (#648: las del podio trailing del laboratorio llevan tope maxH = 720 h = 30 días.)
    let porTr = false, porMax = false; if (pm[c] && pm[c].tr > 0 && pm[c].atr > 0 && !todo) { const z = pm[c], mid = +mids[c], l0 = +p.szi > 0 ? 1 : -1, p0 = +z.px0 || +p.entryPx;
      if (+z.maxH > 0 && edad >= +z.maxH * H - 10 * 60e3) porMax = true;
      else { if (!(mid > 0) || !(p0 > 0)) continue; z.ext = l0 > 0 ? Math.max(+z.ext || p0, mid) : Math.min(+z.ext || p0, mid); const nivel = z.ext - l0 * z.tr * z.atr * p0; if (l0 > 0 ? mid >= nivel : mid <= nivel) continue; porTr = true; } }
    else { const hP = (pm[c] && pm[c].h) || h; if (!todo && edad < hP * H - 10 * 60e3) continue; }
    const lado = +p.szi > 0;
    if (pm[c]) pm[c].cz = Date.now();   /* #798 */ const r = await cierraUna(p, I, mids, PK);
    if (r.ok) { delete pm[c];   /* v1.0 · G-4.1 · si se reabre esta hora, empieza de cero (no hereda la hora de apertura vieja) */ const pnl = (+p.unrealizedPnl || 0); hechos.push(`${pnl >= 0 ? "🟢" : "🔴"} Cierra ${lado ? "largo" : "corto"} en ${c}${porTr ? " (saltó su trailing)" : porMax ? " (límite de 30 días)" : ""}${edad != null ? ` tras ${Math.round(edad / H)} h` : ""} · ${pnl >= 0 ? "+" : ""}${D2(pnl)} $ aprox.`); estado.ops.push({ t: Date.now(), c, x: "cierra", lado: lado ? 1 : -1, pnl }); apunta(estado.hist, { c, l: lado ? 1 : -1, e: "cierra", t0: t0 || undefined, px: +mids[c] || undefined, m: todo ? (parar ? "lo paraste tú desde la app" : "saltó el freno de emergencia") : porTr ? "cruzó su trailing" : porMax ? "llegó al límite de 30 días" : "cumplió su tiempo" }); }
    else hechos.push(`⚠️ No he podido cerrar ${c}: ${r.err}`); }
  let quedan = 0;
  if (todo) { for (let v = 0; v < 3; v++) { let ab = []; try { const s2 = await info({ type: "clearinghouseState", user: yo }); ab = posDe(s2).map((x) => x.position).filter((p) => +p.szi !== 0); } catch (e) { ab = null; }
      if (ab && !ab.length) { quedan = 0; break; } quedan = ab ? ab.length : -1; if (v === 2 || !ab) break; await deps.espera(3000);
      const m2 = await info({ type: "allMids" }).catch(() => mids); for (const p of ab) { const I = idx.get(p.coin); if (I) await cierraUna(p, I, m2, PK, 0.05); } }
    if (quedan) { estado.pendienteCierre = quedan; hechos.push(quedan > 0 ? `🚨 Quedan ${quedan} posiciones sin cerrar: lo reintento en cada ronda (siguen con su stop en Hyperliquid).` : "🚨 No he podido comprobar si se ha cerrado todo: lo reviso en la próxima ronda."); } }
  if (parar || freno) { const qh = await quitaHuerfanos(yo, PK, idx, prev && prev.misStops); estado.misStops = qh.quedan; if (qh.n) { log(`Stops del bot sin posición quitados: ${qh.n}.`); hechos.push(`🧹 He quitado ${qh.n} stop${qh.n === 1 ? "" : "s"} que ya no protegía${qh.n === 1 ? "" : "n"} nada.`); } if (!qh.ok) log("No he podido quitar todos los stops sobrantes: lo reintento en la próxima ronda."); }   // #619 · 🧹
  if (parar) { log("Hyperliquid real: parado desde los ajustes. No abro nada."); if (hechos.length) await aviso((quedan ? "🛑 Hyperliquid: lo has parado desde la app. He intentado cerrar todo, pero NO se ha cerrado del todo.\n\n" : "🛑 Hyperliquid: lo has parado desde la app. He cerrado todo (comprobado en Hyperliquid).\n\n") + hechos.join("\n")); estado.parado = 1; await guarda(estado); return; }
  if (freno) { log("Hyperliquid real: freno activado (la cuenta ha caído más de lo permitido respecto a lo ingresado). No abro nada."); if (hechos.length || !(prev && prev.frenoDesde === estado.frenoDesde)) await aviso("🛑 Hyperliquid: la cuenta ha caído más de un " + CTL.freno * 100 + " % respecto a lo que ingresaste" + (frenoPrev && !frenoAhora ? " (el freno sigue echado hasta que lo rearmes)" : "") + ". " + (quedan ? "He intentado cerrar todo, pero NO se ha cerrado del todo; lo reintento cada hora." : hechos.length ? "He cerrado todo (comprobado en Hyperliquid)" : "No había nada abierto") + " y no abriré más hasta que lo revises: para rearmarlo, pulsa «🔓 Rearmar freno» en los ajustes de Hyperliquid de la app.\n\n" + hechos.join("\n")); estado.freno = 1;
    // v466 · el freno se comprueba guardado: si el estado no se puede guardar, sigue echado por la marca; si fallan las dos vías, aviso urgente
    const gOk = await guarda(estado); if (!gOk || !marcaOk) { log(`Freno: ${gOk ? "" : "estado NO guardado"}${!gOk && !marcaOk ? " y " : ""}${marcaOk ? "" : "marca NO puesta"}.`); await aviso(!gOk && !marcaOk ? "🚨 Hyperliquid: ha saltado el freno pero NO he podido dejarlo guardado (ni el estado ni la marca). Por seguridad pon Hyperliquid en PAUSA desde la app ahora." : "⚠️ Hyperliquid: ha saltado el freno y una de sus dos copias no se ha podido guardar; sigue echado por la otra. Lo reintento en la próxima ronda."); }
    return; }

  // 3) abrir en las plazas libres según la señal de la última vela cerrada (solo con tus ajustes leídos bien y el candado conseguido)
  if (CTL.estado === "pausa") log("En pausa: no abro posiciones nuevas.");
  if (CTL.estado === "on" && !ledOk) log("No he podido leer el historial de ingresos (lo necesita el freno): esta hora no abro nada.");
  if (CTL.estado === "on" && (!estadoOk || !fillsOk)) log("Sin estado o historial fiable: esta hora no abro nada.");
  if (CTL.estado === "on" && bloqueoInt) { log("Hay una apertura de resultado desconocido sin aclarar: esta hora no abro nada."); const hoyB = new Date().toISOString().slice(0, 10); estado.avBloqueo = hoyB; if (!(prev && prev.avBloqueo === hoyB)) await aviso("⚠️ Hyperliquid: una apertura quedó sin confirmar y todavía no sé si se hizo. No abro nada nuevo hasta aclararlo (lo compruebo cada hora con el historial). Lo abierto sigue con su stop."); }
  if (piViejas.length) { const hoyP = new Date().toISOString().slice(0, 10); estado.avPorIdent = hoyP; if (!(prev && prev.avPorIdent === hoyP)) await aviso(`⚠️ Hyperliquid: hay ${piViejas.length === 1 ? "una posición" : piViejas.length + " posiciones"} (${piViejas.join(", ")}) que llevan más de un día sin poder identificarse (el historial no muestra cómo se abrieron). No las toco y no abro nada nuevo. Si son del bot, pulsa «🤝 Son del bot» en los ajustes de Hyperliquid de la app y las gestionará; si son tuyas, revísalas en app.hyperliquid.xyz.`); }
  if (CTL.estado === "on" && frenoSlip) log("Freno por deslizamiento: esta hora no abro nada.");
  const spotDudoso = spotSinPx > 0.05 * Math.max(1, eq + spotUsdc); if (CTL.estado === "on" && spotDudoso) log("Hay criptos en Spot sin precio actual (más del 5 % de la cuenta): esta hora no abro nada.");   /* #567 */
  if (CTL.estado === "on" && M0 && M0.sinAprobacion) { log(`🔒 ${M0.sinAprobacion}: esta hora no abro nada nuevo (lo abierto sigue con su stop y su tiempo).`); estado.aprobErr = 1; if (!(prev && prev.aprobErr)) await aviso("⚠️ Hyperliquid: no he podido leer bien las aprobaciones del examen nuevo. Mientras no las lea, no abro operaciones nuevas; lo abierto sigue con su stop y su cierre por tiempo."); }
  if (CTL.estado === "on" && !agenteOk) log("🔑 No he podido confirmar que la clave del bot está autorizada: esta hora no abro nada nuevo.");
  const cierraGiros = async (giros) => {
    for (const gz of giros || []) { const p = pos.find((x) => x.coin === gz.c), m = pm[gz.c]; if (!p || !m || !(m.tr > 0) || (m.k && gz.k && m.k !== gz.k) || Math.sign(+p.szi) !== -gz.dir || estado.ops.some((o) => o.c === gz.c && o.x === "cierra")) continue;
      const I = idx.get(gz.c); if (!I) continue; m.cz = Date.now();   /* #798 */ const r = await cierraUna(p, I, mids, PK), l0 = +p.szi > 0;
      if (r.ok) { delete pm[gz.c]; const pnl = +p.unrealizedPnl || 0; hechos.push(`${pnl >= 0 ? "🟢" : "🔴"} Cierra ${l0 ? "largo" : "corto"} en ${gz.c} (su tendencia ha girado) · ${pnl >= 0 ? "+" : ""}${D2(pnl)} $ aprox.`); estado.ops.push({ t: Date.now(), c: gz.c, x: "cierra", lado: l0 ? 1 : -1, pnl }); apunta(estado.hist, { c: gz.c, l: l0 ? 1 : -1, e: "cierra", t0: +m.t0 || undefined, px: +mids[gz.c] || undefined, m: "su tendencia giró (señal contraria)" }); }
      else hechos.push(`⚠️ No he podido cerrar ${gz.c} por el giro de su tendencia: ${r.err}`); }
  };
  if (M0 && M0.relevo) { log("🤝 El método que seguía ha salido del podio y aún hay algo abierto: no abro nada nuevo hasta que se cierre."); privado("🤝 Cambio de método pendiente: cuando se cierre lo que hay abierto, empiezo con el nuevo n.º 1. Hasta entonces no abro nada nuevo"); }
  if (M0 && M0.pocas && CTL.estado === "on") { const hoyU = new Date().toISOString().slice(0, 10); estado.avPocas = hoyU; if (!(prev && prev.avPocas === hoyU)) await aviso("🩺 Hyperliquid: al laboratorio le faltan criptos y su podio no es de fiar. No abro nada nuevo hasta que se recupere. Lo abierto sigue con su stop."); } else if (prev && prev.avPocas && (!M0 || M0.pocas)) estado.avPocas = prev.avPocas; else if (prev && prev.avPocas) await aviso("✅ Hyperliquid: el laboratorio ya tiene sus criptos. Vuelvo a abrir operaciones con normalidad.");   /* #752 */
  const puedeAbrir = !(M0 && (M0.relevo || M0.pocas)) && CTL.estado === "on" && agenteOk && lc.ok && ledOk && !netoMal && estadoOk && !recon && FM.ok && fillsOk && !sinCandado && !bloqueoInt && !frenoSlip && !spotDudoso && M0 && (M0.autorizado === true || M0.demostrada === true) && M0.x && M0.x.g;
  // #732 · 🧭 primero, la señal de salida de lo abierto con OTRO método (también en pausa y aunque no haya ningún método que seguir)
  if (estadoOk && !recon && pos.some((p) => pm[p.coin] && pm[p.coin].tr > 0)) { const xsM = M0 && M0.x ? [M0.x, ...(M0.xs || [])].filter(Boolean) : [], mig = apuntaMetodo(pm, xsM); if (mig) log(`🧭 ${mig} posición(es) abierta(s) antes de la #732: les apunto su propio método (el que las abrió).`); const sigue = new Set(xsM.map((y) => y.k).filter(Boolean)), h = await (deps.huerfanos || girosHuerfanos)({ pos, pm, sigue, idx }).catch(() => ({ giros: [], n: 1, mal: 1 })); if (h.n) { log(`🧭 ${h.n} posición(es) de un método anterior: miro también su señal de salida${h.mal ? ` (${h.mal} sin poder mirar: siguen con su stop)` : ""}.`); await cierraGiros(h.giros); const hoyH = new Date().toISOString().slice(0, 10); estado.huerAv = (prev && prev.huerAv) || undefined; if (h.mal && estado.huerAv !== hoyH) { estado.huerAv = hoyH; await aviso("⚠️ Hyperliquid: esta hora no he podido mirar la señal de salida de una posición abierta con un método anterior. Sigue protegida por su stop. Lo reintento cada hora (solo te aviso una vez al día)."); } } }
  const hayTrAbierta = pos.some((p) => pm[p.coin] && pm[p.coin].tr > 0 && !estado.ops.some((o) => o.c === p.coin && o.x === "cierra"));
  if (!puedeAbrir && hayTrAbierta && estadoOk && !recon && M0 && (M0.autorizado === true || M0.demostrada === true) && M0.x && M0.x.g && (esTrM(M0.x.g) || (M0.xs && M0.xs.some((y) => y && esTrM(y.g))))) {
    const SVg = await (deps.senales || senalesVivas)(M0, idx).catch(() => null);
    if (SVg && !SVg.err) await cierraGiros(SVg.giros);
  }
  if (puedeAbrir) {
    const g = M0.x.g, SV = await (deps.senales || senalesVivas)(M0, idx);
    if (SV.err) { log(SV.err); if (SV.avisar) await aviso(SV.avisar); }
    else { const quiere = SV.quiere;
        // #778 · 🧾 toda señal que no acaba en operación deja escrito por qué (así nadie se queda en «no encuentro el motivo»)
        if (SEGUNDA) { const F0 = new Set((prev && prev.vivas && prev.vivas.h === Math.floor(Date.now() / H) * H && prev.vivas.sin) || []); for (let z = quiere.length - 1; z >= 0; z--) if (!F0.has(quiere[z].c)) quiere.splice(z, 1); }
        const dio = quiere.map((q) => ({ c: q.c, l: q.dir })), porQ = new Map(), nota = (q, m) => { if (!porQ.has(q.c)) porQ.set(q.c, m); }; cierraNotas = () => { for (const q of dio) { if (pos.some((p) => p.coin === q.c) || estado.ops.some((o) => o.c === q.c && o.x === "abre") || (estado.intentos || []).some((i) => i.c === q.c && i.dudosa) || estado.hist.some((h) => h.e === "no" && h.c === q.c && h.l === q.l && Date.now() - h.t < H)) continue; apunta(estado.hist, { c: q.c, l: q.l, e: "no", m: porQ.get(q.c) || "la ronda no llegó a abrirla" }); } };
        // v1.0 · G6-I4 · justo antes de abrir se vuelven a leer tus ajustes: si acabas de pulsar «Parar» (o pausar) durante esta ronda, no abre nada
        { const c2 = await leeCtl().catch(() => null); if (c2 && c2.ok && c2.ctl && c2.ctl.estado && c2.ctl.estado !== "on" && quiere.length) { log("Acabas de cambiar Hyperliquid a «" + c2.ctl.estado + "»: esta ronda no abre nada."); quiere.forEach((q) => nota(q, "acababas de pausar o parar el bot")); quiere.splice(0); } }
        // #627 · 🐢 GIRO: una posición «lenta» del bot cuya señal da ahora la CONTRARIA se cierra (como en el laboratorio); su hueco queda libre esta hora.
        await cierraGiros(SV.giros);
        // #593 · 🚦 semáforo: con Bitcoin en «alcista fuerte», fuera las señales CORTAS (las largas sí pueden entrar)
        if (VIVAS) { estado.vivas = SEGUNDA ? { ...VIVAS, seg: 1 } : VIVAS; estado.sinMirar = apuntaSinMirar(prev && prev.sinMirar, VIVAS); const mal = VIVAS.n < VIVAS.de * 0.9, malAntes = prev && prev.vivas && prev.vivas.n < prev.vivas.de * 0.9; if (mal && !malAntes) await aviso(`⚠️ Hyperliquid: esta hora solo he podido mirar ${VIVAS.n} de ${VIVAS.de} criptos. Las demás las miro en unos minutos, en una segunda pasada.`); }   /* #708 */
        if (SV.sem) { estado.semaforo = { ...SV.sem, t: new Date().toISOString() }; if (!M0.tend && sinCortos(SV.sem)) { const nC = quiere.filter((q) => q.dir < 0).length; if (nC) { for (let z = quiere.length - 1; z >= 0; z--) if (quiere[z].dir < 0) { nota(quiere[z], "el semáforo no deja abrir cortos: Bitcoin sube con fuerza"); quiere.splice(z, 1); } log(SV.sem.r === "sindatos" ? `🚦 Semáforo sin datos fiables de Bitcoin de hace 30 o 7 días: por prudencia no abro ${nC} cortos esta hora.` : SV.sem.r !== "alcista" && SV.sem.rebote ? `🚦⚡ Rebote: Bitcoin +${(SV.sem.c7 * 100).toFixed(1)} % en 7 días: no abro ${nC} cortos nuevos.` : `🚦 Semáforo: Bitcoin ${(SV.sem.c30 * 100).toFixed(1)} % en 30 días (alcista fuerte): no abro ${nC} cortos nuevos.`); } } }
        // plazas: como en el laboratorio, hasta 5 a partes iguales (o 2·k en rotación neutral/vs_btc); con poco saldo, menos plazas (cada orden necesita ≥ 11 $). Sin apalancamiento.
        // #734 · ⚖️ los métodos con trailing entran con menos dinero en las criptos que más se mueven (la misma función que el laboratorio); nunca con más que antes
        const volQ = (q) => { const gq = (q && q.g) || g; return gq && gq.tr > 0 ? pesoVol(q && q.atr) : 1; };
        const escQ = (q) => escReal(q && q.esc != null ? q : M0.x);   /* #712 · el tamaño del método que dio ESA señal */
        const uso = eq * CTL.uso / 100, plazasObj = M0.tend ? TEND.plazas : (g && g.inv && g.inv.rot ? Math.max(CTL.plazas || 5, FX.plazasDe(g.inv)) : CTL.plazas || 5), plazas = Math.max(0, Math.min(plazasObj, Math.floor((uso * (M0.tend ? TEND.tam : 1)) / MIN_ORDEN))), tamQ = (q) => (M0.tend ? Math.min((uso * TEND.tam) / plazas * (TEND.objATR > 0 ? Math.min(1, TEND.objATR / (+q.atr || Infinity)) : 1), eq) : +q.peso > 0 ? Math.min((uso / plazas) * +q.peso * escQ(q), eq) : Math.min((uso / plazas) * escQ(q), eq) * volQ(q)) * 0.98, libres = plazas - pos.filter((p) => !estado.ops.some((o) => o.c === p.coin && o.x === "cierra")).length - enEspera.length;   /* v1.0 · G5-1.2 · las plazas en espera tras un stop siguen ocupadas */
        for (let z = quiere.length - 1; z >= 0; z--) if (enfria[quiere[z].c]) { nota(quiere[z], "esa cripto estaba en espera tras cerrarse antes de hora"); quiere.splice(z, 1); }   // ni se vuelve a entrar en esa cripto hasta su hora
        // #744 · 🗳️ (permiso del usuario, 23/12/2026) una moneda retirada o que se está votando retirar no se ABRE. Lo ya abierto no se toca.
        const posQ = pos.filter((p) => !estado.ops.some((o) => o.c === p.coin && o.x === "cierra"));   /* #747 · la que se acaba de cerrar esta hora tampoco se reabre si se vota o se retira */
        if (quiere.some((q) => !posQ.some((p) => p.coin === q.c))) { const V = await (deps.votan || ((U) => vetadasPorVoto(U, { f: F })))([...idx.keys()]).catch(() => null), nF = quitaVotadas(quiere, V, idx, posQ, estado); if (nF) log(`🗳️ ${nF} señal(es) en monedas que Hyperliquid retira o vota retirar: no las abro.`);
          { const nC = quitaCaras(quiere, posQ, estado); if (nC) log(`💧 ${nC} señal(es) en monedas con muy poco movimiento o con la financiación muy en contra: no las abro.`); }   /* #788 */
          if (nF && g && g.inv && g.inv.rot && ["vs_btc", "neutral"].includes(g.inv.rot.modo)) quiere.length = 0;   /* una cesta compensada no se abre a medias */ if (V === null) log("🗳️ No he podido leer el canal de avisos de Hyperliquid: esta hora sigo sin esa comprobación."); }
        // #623 · 🛡️ COMO MUCHO 3 CORTOS A LA VEZ (lo decidió el usuario el 16/12/2026 tras la prueba de 3 años: con el semáforo, mejora el resultado
        //   y baja la peor caída del −54 % al −34 %, también con costes dobles). Cuentan TODOS los cortos abiertos (también los tuyos a mano) salvo los
        //   que se cierran esta hora. Las señales cortas que no caben se quitan ANTES de apuntar intenciones, para que no le quiten el sitio a una larga.
        //   No cambia el tamaño: cada posición sigue siendo su parte (uso / plazas); las plazas que no se usan para cortos quedan libres o para largos.
        if (!M0.tend) { const sigueAb = (c) => pos.some((p) => p.coin === c) && !estado.ops.some((o) => o.c === c && o.x === "cierra");
          const vivos = pos.filter((p) => +p.szi < 0 && sigueAb(p.coin)).length; let cupo = Math.max(0, MAX_CORTOS - vivos), fuera = 0;
          for (let z = 0; z < quiere.length; z++) { const q = quiere[z]; if (!(q.dir < 0) || sigueAb(q.c)) continue; if (cupo > 0) { cupo--; continue; } nota(q, `ya había ${MAX_CORTOS} cortos, el máximo a la vez`); quiere.splice(z, 1); z--; fuera++; }
          { const rot = g && g.inv && g.inv.rot; if (fuera && rot && (rot.modo === "vs_btc" || rot.modo === "neutral")) { quiere.length = 0; privado("🛡️ Esta cesta compensa largos con cortos y no caben todos los cortos: no abro solo la mitad"); } }   /* #712 */
          if (fuera) { log(`Tope de cortos: ya hay ${vivos} abiertos (como mucho ${MAX_CORTOS}); dejo pasar ${fuera} señal(es) corta(s).`); privado(`🛡️ Tope de ${MAX_CORTOS} cortos a la vez: ${fuera} señal(es) corta(s) se quedan fuera esta hora (las largas sí pueden entrar)`); } }
        estado.plazas = plazas; estado.senales = quiere.length;
        log(`Señales esta hora: ${quiere.length} · plazas ${plazas} · libres ${Math.max(0, libres)}`);
        { const nom = (q) => { const k = String(q.k || (M0.x && M0.x.k) || ""), x = (M0.xs || [M0.x]).find((y) => y && y.k === k) || M0.x; return x && x.n ? String(x.n).split(" · ")[0].slice(0, 60) : "método"; };
          const corto = nomCorto;
          for (const z of (SV.stats || (SV.st ? [{ ...SV.st, n0: M0.x && M0.x.n, q: quiere.length }] : []))) { const lst = (a) => a.slice(0, 5).join(", ") + (a.length > 5 ? "…" : "");
            privado(`🔎 ${corto(z.n0)}: miro ${z.n} monedas → ${z.a.length ? z.a.length + (z.a.length > 1 ? " candidatas" : " candidata") + " por " + entreC(z.idea) + " (" + lst(z.a) + ")" : "ninguna cumple la idea " + entreC(z.idea) + " ahora"}${z.a.length && z.conf ? ((ok) => ` → ${ok > 0 ? ok + (ok > 1 ? " confirmadas" : " confirmada") : "ninguna confirmada"} por ${entreC(z.conf)}`)(z.a.length - z.sinB.length) : ""}${z.sinF.length ? ` · ${lst(z.sinF)}: no ${z.sinF.length > 1 ? "pasan" : "pasa"} su filtro${z.filtro ? ` «${z.filtro}»` : ""}` : ""} → ${z.q ? z.q + " señal" + (z.q > 1 ? "es" : "") : "no entro"}`); }
          try { estado.radar = radarDe(SV.stats || (SV.st ? [{ ...SV.st, q: quiere.length }] : [])); } catch (e) {}   /* #806 · solo para explicarlo (Agente): cuántas señales confirmadas paró el filtro del método. No decide nada */
          for (const v of vigila(pm, pos, mids, estado.aprende || (prev && prev.aprende))) { privado(`👀 ${v.c}: va peor de lo normal (máx. en contra −${(v.mae * 100).toFixed(1).replace(".", ",")} %); no hago nada, solo aviso`); await aviso(textoVigila(v)); }   // #604
          for (const p of pos) { const m = pm[p.coin], mid = +mids[p.coin]; if (!m || !(mid > 0) || !(+p.entryPx > 0)) continue; const lado = +p.szi > 0 ? 1 : -1, va = lado * (mid / +p.entryPx - 1) * 100, fin = (+m.t0 || 0) + (+m.h || 0) * H;
            privado(`⏳ Mantengo ${p.coin} ${lado > 0 ? "LARGO" : "CORTO"} · va ${va >= 0 ? "+" : ""}${va.toFixed(2).replace(".", ",")} % · ${textoStop({ lado, ent: +p.entryPx, sz: Math.abs(+p.szi), sp: +m.sp, dist: m.sl > 0 ? m.sl : STOP_EMERG })} · ${m.tr > 0 && m.atr > 0 ? `trailing a ${(Math.abs(1 - (m.ext - lado * m.tr * m.atr * (+m.px0 || +p.entryPx)) / mid) * 100).toFixed(1).replace(".", ",")} % de aquí` : "cierra " + (m.t0 ? "en " + Math.max(0, Math.round((fin - Date.now()) / H)) + " h" : "a su hora")}`); }
          if (!quiere.length) privado(`Hora revisada: ningún método da señal · ${pos.length} ${pos.length === 1 ? "posición abierta" : "posiciones abiertas"}`);
          let lib = Math.max(0, libres); for (const q of quiere) { const ya = pos.some((p) => p.coin === q.c), mot = ya ? "ya la tengo abierta" : lib > 0 ? "intento abrirla" : "no hay hueco libre (todas las plazas ocupadas)"; if (!ya && lib <= 0) apunta(estado.hist, { c: q.c, l: q.dir, e: "no", m: "no había hueco: todas las plazas ocupadas" }); if (!ya && lib > 0) lib--; privado(`Señal ${q.dir > 0 ? "LARGO" : "CORTO"} en ${q.c} · ${nom(q)} → ${mot}`); } }
        // v465 · antes de abrir, el estado se guarda (y se comprueba que se ha guardado): si no se puede, no se abre nada (no habría memoria de lo abierto)
        // v478 · antes de abrir: qué stops hay ya (para saber después cuáles pone el bot) y las intenciones de esta hora. Sin esa lectura no se abre.
        let antes = null, pendExpo = 0; if (quiere.length && libres > 0) { try { const oo = ordDe(await info({ type: "frontendOpenOrders", user: yo })); antes = oo.map((o) => ({ c: o.coin, oid: o.oid }));
            // v2.0 · #563 · 2.ª auditoría, punto 7: una orden de ENTRADA pendiente (tuya, a mano: ni stop ni reduceOnly) cuenta ya para el tope de exposición,
            //   porque si se ejecuta después sumaría a lo que abre el bot. No se toca; solo se cuenta.
            const ep = exposicionPendiente(oo, mids); pendExpo = ep.v; if (!ep.ok) { antes = null; log("Hay una orden pendiente que no sé valorar: esta hora no abro nada."); } } catch (e) { antes = null; }
          if (!antes) { log("No he podido leer las órdenes abiertas antes de abrir: esta hora no abro nada."); quiere.forEach((q) => nota(q, "Hyperliquid no dejó leer las órdenes abiertas y, por seguridad, no abrió")); quiere.length = 0; }
          else { const tI = Date.now(); for (const q of quiere.filter((q) => !pos.some((p) => p.coin === q.c) || estado.ops.some((o) => o.c === q.c && o.x === "cierra")).slice(0, Math.max(0, libres) + 3)) {   /* v1.0 · R6-6 · se filtra ANTES de cortar: antes, las señales de criptos ya abiertas ocupaban el corte y una nueva se mandaba sin intención apuntada */   /* v1.0 · G-4.1 · también la que se cerró esta hora y se reabre */ const I = idx.get(q.c), mid = +mids[q.c], szE = I && mid > 0 ? tamOk(tamQ(q) / mid, I.szd) : 0;   /* v479 · el tamaño que mandará (misma cuenta que al abrir) */
            const gq = q.g || g; estado.intentos.push({ c: q.c, dir: q.dir, t: tI, cl: nuevoCl(), sz: szE || undefined, ...(!M0.tend && escQ(q) < 1 ? { esc: escQ(q) } : {}), ...(+q.peso > 0 ? { peso: +q.peso } : {}), g: { h: gq.h, sl: gq.sl || 0, k: q.k || M0.x.k, ...(gq.tr > 0 ? { tr: gq.tr, ...(!M0.tend ? { maxH: 720 } : {}) } : {}) }, ...(q.atr > 0 ? { atr: q.atr } : {}), antes: antes.filter((o) => o.c === q.c).map((o) => o.oid) }); } } }
        if (quiere.length && libres > 0 && !(await guarda({ ...estado, preApertura: 1 }))) { log("No he podido guardar el estado antes de abrir: esta hora no abro nada."); await aviso("⚠️ Hyperliquid: no he podido guardar el estado antes de abrir operaciones; esta hora no abro nada."); quiere.forEach((q) => nota(q, "no se pudo guardar en GitHub antes de abrir y, por seguridad, no abrió")); quiere.length = 0; }
        const enviadas = new Set(), marcaDudosa = (c) => { for (const i of estado.intentos) if (i.c === c && i.t >= ahoraR) i.dudosa = 1; }; let usadas = 0; for (const q of quiere) { if (usadas >= libres) break; if (pos.some((p) => p.coin === q.c) && !estado.ops.some((o) => o.c === q.c && o.x === "cierra")) continue;
          if (Date.now() - T_PROCESO > (deps.limiteAbrir ?? LIMITE_ABRIR_MS)) { log("⏱️ La ronda va tarde: no abro más esta hora (que GitHub no la corte justo después de abrir y antes del stop)."); quiere.forEach((y) => nota(y, "la ronda iba tarde y no dio tiempo a abrirla")); break; }   /* #578 · auditoría (hallazgo 5) */
          if (!(estado.intentos || []).some((i) => i.c === q.c && i.t >= ahoraR)) { log("Una señal sin intención guardada antes de abrir: no se manda (nunca se abre nada que luego no se pueda reconocer)."); continue; }   // v1.0 · R6-6
          try {
          const g = q.g || M0.x.g, kq = q.k || M0.x.k;   /* v1.0 · 🎲 las reglas del método que dio ESTA señal */
          const I = idx.get(q.c), mid = +mids[q.c]; if (!I || !(mid > 0)) continue;
          if (g.tr > 0 && !(q.atr > 0)) { log("Una señal de un método lento sin ATR diario fiable: no la abro (no sabría dónde poner su trailing)."); nota(q, "sin datos bastantes para saber dónde poner su stop"); continue; }   /* #627 */
          if (q.px0 > 0 && (q.dir > 0 ? mid > q.px0 * (1 + PERSIGUE_MAX) : mid < q.px0 * (1 - PERSIGUE_MAX))) { log(`Una señal ya se ha movido más de un ${PERSIGUE_MAX * 100} % desde el cierre de la vela: no la persigo.`); apunta(estado.hist, { c: q.c, l: q.dir, e: "no", px: mid, m: `el precio ya se había movido un ${(Math.abs(mid / q.px0 - 1) * 100).toFixed(2).replace(".", ",")} % (máximo ${String(PERSIGUE_MAX * 100).replace(".", ",")} %)` }); /* #732 · para saber cuántas se pierden y qué hicieron después */ continue; }   // v1.0 · G-4.2
          const notional = tamQ(q), sz = tamOk(notional / mid, I.szd); if (sz * mid < 10.2) { if (volQ(q) < 1) { log("Una cripto se mueve tanto que su tamaño queda por debajo del mínimo de Hyperliquid: no la abro (nunca se sube al mínimo)."); apunta(estado.hist, { c: q.c, l: q.dir, e: "no", m: `se mueve demasiado (${(q.atr * 100).toFixed(0)} % al día): el tamaño que le toca no llega al mínimo de 10 $` }); privado(`⚖️ ${q.c}: se mueve un ${(q.atr * 100).toFixed(0)} % al día y el tamaño que le toca no llega al mínimo: no la abro`); } continue; }
          // v461 · tope de exposición explícito: lo que ya hay abierto (a precio de ahora) + lo abierto esta hora + esta orden ≤ el dinero que se usa (nunca más que el saldo)
          const expo = pos.filter((p) => !estado.ops.some((o) => o.c === p.coin && o.x === "cierra")).reduce((a, p) => a + Math.abs(+p.szi) * (+mids[p.coin] || +p.entryPx || 0), 0) + estado.ops.filter((o) => o.x === "abre").reduce((a, o) => a + (o.v || 0), 0) + pendExpo;
          if (expo + sz * mid > Math.min(uso, eq)) { log("Tope de exposición: con esta orden se pasaría del dinero que se usa; no la abro."); nota(q, "no quedaba dinero libre suficiente"); continue; }
          // #619 · 🔗 margen CRUZADO obligatorio (auditoría externa, medio 8): si una cripto está en margen AISLADO (puesto a mano en la web), la posición
          //   se liquidaría mucho antes que su stop. Solo se lee (no se cambia nada en tu cuenta); si no se puede leer o es aislado, esa cripto no se abre.
          { const mg = await margenDe(yo, q.c); if (mg !== "cross") { log(mg === "isolated" ? "Una cripto está en margen AISLADO en tu cuenta: no la abro (el stop no la protegería)." : "No he podido comprobar el tipo de margen de una cripto: no la abro esta hora."); nota(q, mg === "isolated" ? "la tienes en margen aislado" : "no se pudo comprobar su tipo de margen"); const hoyM = new Date().toISOString().slice(0, 10); if (mg === "isolated" && !(prev && prev.mgAv && prev.mgAv[q.c] === hoyM) && !(estado.mgAv && estado.mgAv[q.c] === hoyM)) { estado.mgAv = { ...((prev && prev.mgAv) || {}), ...(estado.mgAv || {}), [q.c]: hoyM }; await aviso(`⚠️ Hyperliquid: ${q.c} está en margen AISLADO en tu cuenta. El bot no la abre así (se liquidaría antes que su stop). Si quieres que la use, pásala a «Cross» en app.hyperliquid.xyz.`); } continue; } }
          { const vt = await vetada(q.c); if (vt !== false) { log(vt ? "Una cripto que cerraste a mano hace menos de 24 h: no la reabro." : "No he podido comprobar las criptos cerradas a mano: esta hora no abro nada más."); if (vt === null) { quiere.forEach((y) => nota(y, "no se pudieron comprobar las criptos que cerraste a mano")); break; } nota(q, "la cerraste tú a mano hace menos de 24 h"); continue; } }   // #590 · H-03
          const dS0 = g.sl > 0 ? g.sl : STOP_EMERG, hijo0 = TPSL_JUNTOS && !estado.sinTpsl ? ordenStop(I.a, q.dir, mid, sz, I.szd, dS0) : null; let hijo = hijo0;   // #596 · ALTO-01
          const iq = estado.intentos.find((i) => i.c === q.c && i.t >= ahoraR);   /* #599 · el número propio, ya guardado */
          enviadas.add(q.c); let r = await mandar(orden(I.a, q.dir > 0, precioOk(mid * (q.dir > 0 ? 1 + SLIP_ABRE : 1 - SLIP_ABRE), I.szd), sz, false, iq && iq.cl), PK, hijo);
          // #712 · 🔁 REINTENTO (decisión del usuario 22/12, por GRIFFAIN): solo si Hyperliquid dice CLARAMENTE que no había nadie al otro lado (nada ejecutado).
          //   Hasta 2 veces más, con 12 s de espera, NUNCA peor que el límite del primer intento (0,5 %) ni persiguiendo el precio, y guardando antes cada orden nueva.
          let prob = 1; for (let v = 1; v <= REINTENTOS && !r.ok && r.rechazo && !r.tpslMal && SIN_PAREJA.test(String(r.err)); v++) {
            if (Date.now() - T_PROCESO > (deps.limiteAbrir ?? LIMITE_ABRIR_MS)) break; await deps.espera(REINTENTO_MS);
            const m2 = +((await info({ type: "allMids" }).catch(() => ({}))) || {})[q.c]; if (!(m2 > 0)) break;
            if (q.px0 > 0 && (q.dir > 0 ? m2 > q.px0 * (1 + PERSIGUE_MAX) : m2 < q.px0 * (1 - PERSIGUE_MAX))) { privado(`${q.c}: el precio ya se ha ido más de un ${PERSIGUE_MAX * 100} %: no lo reintento más`); break; }
            iq.cl = nuevoCl(); if (!(await guarda({ ...estado, preApertura: 1 }))) { log("No he podido guardar antes de reintentar una apertura: no la repito."); break; }
            const lim = q.dir > 0 ? Math.min(mid, m2) * (1 + SLIP_ABRE) : Math.max(mid, m2) * (1 - SLIP_ABRE); hijo = hijo0 ? ordenStop(I.a, q.dir, m2, sz, I.szd, dS0) : null;
            privado(`🔁 ${q.c}: no había nadie al otro lado; lo intento otra vez (${v} de ${REINTENTOS})`); prob++; r = await mandar(orden(I.a, q.dir > 0, precioOk(lim, I.szd), sz, false, iq.cl), PK, hijo); }
          if (!r.ok && r.tpslMal) { estado.sinTpsl = new Date().toISOString(); log("Hyperliquid no acepta la entrada con su stop junta: vuelvo al sistema de siempre (stop aparte)."); }
          if (r.ok) { pm[q.c] = { ...(volQ(q) < 1 ? { vol: +volQ(q).toFixed(3) } : {}), h: g.h, sl: g.sl || 0, k: kq, lado: q.dir, t0: Date.now(), sz: +r.sz || undefined, ...(!M0.tend && escQ(q) < 1 ? { esc: escQ(q) } : {}), ...(+q.peso > 0 ? { peso: +q.peso } : {}), ...(g.tr > 0 ? { tr: g.tr, atr: q.atr, ext: r.px, px0: r.px, ...(!M0.tend ? { maxH: 720 } : {}), gm: g, gn: String(q.n || (M0.x && M0.x.n) || "").slice(0, 600) /* #732 · el método entero: su señal de salida se sigue mirando aunque salga del podio */ } : {}), n: String(q.n || (M0.x && M0.x.n) || "").split(" · ")[0].slice(0, 140) || undefined };   /* v1.0 · #540 · + el NOMBRE del método (la app lo enseña aunque luego el método salga del laboratorio) */ propias.set(q.c, new Set((antes || []).filter((o) => o.c === q.c).map((o) => o.oid))); estado.intentos = estado.intentos.filter((i) => i.c !== q.c); anotaSlip("abre", q.dir > 0, mid, r.px); if (q.px0 > 0) anotaSlip("señal", q.dir > 0, q.px0, r.px); }   // v477 · ⏱️ y cuánto se ha movido el precio desde el cierre de la vela de la señal (el laboratorio entra a ese precio)
          // v459 · 🛡️ una posición NUNCA se queda sin su stop: si no se puede poner, se reintenta al momento y, si vuelve a fallar, se cierra ya
          if (r.ok) { const dS = dS0; let okS = false;
            if (hijo && r.hijoOk) { PUESTOS.push({ a: I.a, side: hijo.b ? "B" : "A", sz: +hijo.s, trig: +hijo.t.trigger.triggerPx }); if (+r.sz > 0 && +r.sz !== +hijo.s) PUESTOS.push({ a: I.a, side: hijo.b ? "B" : "A", sz: +r.sz, trig: +hijo.t.trigger.triggerPx });   /* #621 · si se llenó solo una parte, su stop puede ser de ese tamaño */ try { okS = await stopYaPuesto(yo, q.c, q.dir, r.sz, +hijo.t.trigger.triggerPx); } catch (e) { okS = false; } }   /* apuntado como DEL BOT aunque no cuadre (llenado parcial): la revisión lo deja en uno del tamaño justo */   /* como ponStop: queda apuntado como stop DEL BOT */   // #596 · el stop conjunto vale si se VE con el tamaño llenado
            for (let z = 0; z < 2 && !okS; z++) { try { okS = await ponStop(I.a, q.dir, r.px, r.sz, I.szd, PK, dS); } catch (e) { okS = false; } if (!okS) { await deps.espera(2500); try { okS = await stopYaPuesto(yo, q.c, q.dir, r.sz, +ordenStop(I.a, q.dir, r.px, r.sz, I.szd, dS).t.trigger.triggerPx); } catch (e) { okS = false; } } }   /* #567 · respuesta perdida: antes de repetir el stop, se mira si ya está puesto */
            if (!okS) { const mid2 = +((await info({ type: "allMids" }).catch(() => ({})))[q.c]) || r.px, rc = await cierraUna({ coin: q.c, szi: q.dir * r.sz, entryPx: r.px }, I, { [q.c]: mid2 }, PK);
              let sigue = null; try { const s4 = await info({ type: "clearinghouseState", user: yo }); sigue = posDe(s4).some((x) => x.position.coin === q.c && +x.position.szi !== 0); } catch (e) { sigue = null; }   // v462 · cerrado solo si se COMPRUEBA
              if (sigue === false) delete pm[q.c];
              hechos.push(`🚨 ${q.c}: no he podido ponerle el stop después de abrir, así que ${sigue === false ? "la he cerrado al momento (comprobado)" : sigue === null ? "he intentado cerrarla pero no he podido comprobarlo; lo reviso en la próxima ronda" : "he intentado cerrarla (NO se ha podido: revísala en Hyperliquid)"}`);
              if (sigue !== false) { await aviso(`🚨 Hyperliquid: ${q.c} puede estar abierta SIN stop (no he podido ${sigue ? "cerrarla" : "comprobar si se cerró"}). Revísala en app.hyperliquid.xyz.`); abortoSeg = true; break; }   // resultado no confirmado: esta hora no se abre nada más
              estado.ops.push({ t: Date.now(), c: q.c, x: "cierra", lado: q.dir, pnl: 0, sinStop: 1 }); continue; } }
          if (r.ok) { usadas++; hechos.push(`${q.dir > 0 ? "📈 Abre LARGO" : "📉 Abre CORTO"} en ${q.c} · ${D2(r.sz * r.px)} $ a ${r.px} · ${g.tr > 0 ? `sale por trailing (${g.tr} ATR) o por giro` : `cierra en ${g.h} h`}`); estado.ops.push({ t: Date.now(), c: q.c, x: "abre", lado: q.dir, px: r.px, v: r.sz * r.px }); apunta(estado.hist, { c: q.c, l: q.dir, e: "abre", px: r.px, v: +(r.sz * r.px).toFixed(2), sp: +ordenStop(I.a, q.dir, r.px, r.sz, I.szd, dS0).t.trigger.triggerPx, tr: g.tr > 0 ? g.tr : undefined, h: g.tr > 0 ? undefined : g.h, n: cortoMet(q.n || (M0.x && M0.x.n)), pr: prob > 1 ? prob : undefined }); }
          else if (r.rechazo) { enviadas.delete(q.c); apunta(estado.hist, { c: q.c, l: q.dir, e: "no", m: SIN_PAREJA.test(String(r.err)) ? `no había nadie al otro lado a buen precio (${prob === 1 ? "1 intento" : prob + " intentos"})` : "Hyperliquid la rechazó: " + String(r.err).slice(0, 90) }); hechos.push(`⚠️ No he podido abrir ${q.c}: ${SIN_PAREJA.test(String(r.err)) ? `no había nadie al otro lado a buen precio (${prob === 1 ? "1 intento" : prob + " intentos"})` : r.err}`); }   /* v478 · rechazada con respuesta clara: no hay nada que recuperar */
          else { marcaDudosa(q.c); hechos.push(`⚠️ ${q.c}: Hyperliquid no ha confirmado si la apertura se hizo; lo compruebo y no abro nada más hasta aclararlo`); break; }   /* v479 · resultado desconocido */
          } catch (e) { marcaDudosa(q.c); hechos.push(`⚠️ ${q.c}: error al abrir (${String(e.message).slice(0, 60)}); en la próxima ronda se revisa lo que haya en la cuenta`); break; }   // v460 · resultado dudoso: no se sigue abriendo esta hora
        }
        estado.intentos = estado.intentos.filter((i) => i.t < ahoraR || enviadas.has(i.c));   /* v478 · solo quedan las que se llegaron a mandar sin respuesta clara */
        // v1.0 · 💧 RECARGA (27/11/2026, pedido del usuario: «si meto más dinero tiene que meterlo en lo que tiene, para que no se quede parado»):
        //   si hay dinero libre y una posición del bot ha quedado PEQUEÑA respecto a lo que hoy le toca (menos del 70 % de su parte), se le añade
        //   hasta su parte, en el mismo sentido. Solo si: es del bot, no se ha tocado esta hora, le queda más de 1/4 de su duración y no va perdiendo
        //   más de la mitad de lo que hay hasta su stop. Se guarda el estado ANTES de mandar. Su stop se rehace del tamaño nuevo más abajo (revisión de stops).
        if (!abortoSeg && CTL.recarga !== false && CTL.estado === "on" && plazas > 0 && !(estado.intentos || []).some((i) => i.dudosa)) {
          // #712 · cada posición se recarga hasta SU parte: con el tamaño reducido (esc) y el peso con los que se abrió (antes, hasta la plaza entera)
          const objDe = (m) => Math.min((uso / plazas) * (+m.peso > 0 ? +m.peso : 1) * (+m.esc > 0 ? escReal(m) : M0 && M0.x && m.k && M0.x.k === m.k ? escReal(M0.x) : 1), eq) * 0.98;
          let epR = { v: 0, ok: false }; try { epR = exposicionPendiente(ordDe(await info({ type: "frontendOpenOrders", user: yo })), mids); } catch (e) { epR = { v: 0, ok: false }; }   /* #567 · la recarga también cuenta tus órdenes pendientes */
          let libre = !epR.ok ? 0 : Math.min(uso, eq) - epR.v - pos.filter((p) => !estado.ops.some((o) => o.c === p.coin && o.x === "cierra")).reduce((a, p) => a + Math.abs(+p.szi) * (+mids[p.coin] || +p.entryPx || 0), 0) - estado.ops.filter((o) => o.x === "abre" || o.x === "recarga").reduce((a, o) => a + (o.v || 0), 0);
          for (const p of pos) { const m = pm[p.coin], I = idx.get(p.coin), mid = +mids[p.coin]; if (!m || !I || !(mid > 0) || ajenasPos[p.coin] || porIdentificar.has(p.coin) || estado.ops.some((o) => o.c === p.coin) || m.tr > 0) continue;   /* #627 · las lentas no se recargan */
            // #578 · auditoría #577 (hallazgo 2): el bot apunta el TAMAÑO de lo suyo. Si cambia sin que lo haya hecho él (alguien la ha tocado, o un stop la
            //   ha cerrado en parte), no se recarga nunca más: no se rellena lo que otro ha quitado ni se suma a lo que otro ha puesto. (Su stop y su
            //   cierre por tiempo siguen funcionando: solo reducen riesgo.)
            if (Date.now() - T_PROCESO > (deps.limiteAbrir ?? LIMITE_ABRIR_MS)) { log("⏱️ La ronda va tarde: esta hora no recargo nada (que GitHub no la corte entre la recarga y el ajuste del stop)."); break; }   /* #579 · 2.ª auditoría externa: el mismo límite que las aperturas */
            { const szA = Math.abs(+p.szi); if (+m.recPend > 0) { if (Math.abs(szA / +m.recPend - 1) <= 0.02) m.sz = szA; delete m.recPend; }   // #619 · una recarga sin confirmar que SÍ entró es del bot (no un cambio ajeno)
              if (!(+m.sz > 0)) m.sz = szA; else if (!m.conflicto && Math.abs(szA / +m.sz - 1) > 0.02) { m.conflicto = 1; await aviso(`ℹ️ Hyperliquid: el tamaño de una posición del bot ha cambiado sin que lo hiciera él. Ya no la recargo; sigue con su stop y su cierre por tiempo.`); }
              if (m.conflicto) { privado(`${p.coin}: su tamaño cambió sin que lo hiciera el bot: no la recargo`); continue; } }
            const lado = +p.szi > 0 ? 1 : -1, nocional = Math.abs(+p.szi) * mid, quedaH = ((+m.t0 || 0) + (+m.h || 0) * H - Date.now()) / H, dist = m.sl > 0 ? m.sl : STOP_EMERG, va = lado * (mid / (+p.entryPx || mid) - 1);
            const obj = objDe(m); if (nocional >= obj * 0.7 || !(+m.t0 > 0)) continue;   // sin su hora de apertura no se sabe cuánto le queda: no se toca
            if (!(quedaH > (+m.h || 0) * 0.25)) { privado(`${p.coin}: hay dinero libre pero le quedan pocas horas (${Math.max(0, Math.round(quedaH))} h): no la recargo`); continue; }
            if (va < -dist / 2) { privado(`${p.coin}: hay dinero libre pero va perdiendo un ${(-va * 100).toFixed(1)} %: no la recargo`); continue; }
            const add = Math.min(obj - nocional, libre * 0.98), sz = tamOk(add / mid, I.szd); if (!(sz * mid >= 10.2)) { if (libre < 10.2) break; continue; }
            privado(`${p.coin}: es pequeña (${D2(nocional)} $ de ${D2(obj)} $) y hay dinero libre → la recargo con ${D2(sz * mid)} $`);
            if (sinCortos(estado.semaforo) && lado < 0) { privado(`${p.coin}: semáforo (alcista fuerte, rebote o sin datos): no recargo cortos`); continue; }   // #593 · 🚦
            { const vt = await vetada(p.coin); if (vt !== false) { privado(`${p.coin}: ${vt ? "la cerraste a mano hace menos de 24 h" : "no he podido comprobar las cerradas a mano"}: no la recargo`); if (vt === null) break; continue; } }   // #590 · H-03
            { const mg = await margenDe(yo, p.coin); if (mg !== "cross") { privado(`${p.coin}: ${mg === "isolated" ? "está en margen aislado" : "no he podido comprobar su tipo de margen"}: no la recargo`); continue; } }   /* #712 · como al abrir */
            m.recPend = +(Math.abs(+p.szi) + sz).toFixed(8);   /* #712 · la intención de ESTA recarga se guarda ANTES de mandarla (antes se apuntaba después) */
            if (!(await guarda({ ...estado, preApertura: 1 }))) { delete m.recPend; log("No he podido guardar el estado antes de recargar: esta hora no recargo."); break; }
            const hijoR = TPSL_JUNTOS && !estado.sinTpsl ? ordenStop(I.a, lado, mid, sz, I.szd, dist) : null;   // #596 · ALTO-01 · la parte recargada lleva su stop desde el primer momento (la revisión de abajo lo deja en uno del tamaño total)
            let r; try { r = await mandar(orden(I.a, lado > 0, precioOk(mid * (lado > 0 ? 1 + SLIP_ABRE : 1 - SLIP_ABRE), I.szd), sz, false), PK, hijoR); } catch (e) { r = { ok: false, err: String(e.message).slice(0, 60) }; }
            if (r && !r.ok && r.tpslMal) estado.sinTpsl = new Date().toISOString(); if (r && r.ok && hijoR && r.hijoOk) { PUESTOS.push({ a: I.a, side: hijoR.b ? "B" : "A", sz: +hijoR.s, trig: +hijoR.t.trigger.triggerPx }); if (+r.sz > 0 && +r.sz !== +hijoR.s) PUESTOS.push({ a: I.a, side: hijoR.b ? "B" : "A", sz: +r.sz, trig: +hijoR.t.trigger.triggerPx }); }   /* #621 */
            if (r.ok || r.rechazo) delete m.recPend;
            if (r.ok) { libre -= r.sz * r.px; m.sz = Math.abs(+p.szi) + r.sz; estado.ops.push({ t: Date.now(), c: p.coin, x: "recarga", lado, px: r.px, v: r.sz * r.px }); hechos.push(`➕ Recarga ${lado > 0 ? "LARGO" : "CORTO"} en ${p.coin} · +${D2(r.sz * r.px)} $ a ${r.px} (su stop se ajusta al tamaño nuevo)`); }
            else if (r.rechazo) hechos.push(`⚠️ No he podido recargar ${p.coin}: ${r.err}`);
            else { m.recPend = +(Math.abs(+p.szi) + sz).toFixed(8); hechos.push(`⚠️ ${p.coin}: Hyperliquid no ha confirmado la recarga; la revisa la próxima ronda (su stop se ajusta a lo que haya)`); break; } } }
      }
  }
  // v441 · 🛡️ revisión de stops: cada posición abierta debe tener su stop de emergencia; las órdenes que ya no tengan posición se cancelan
  try { const stx = await info({ type: "clearinghouseState", user: yo }), ab = posDe(stx).map((x) => x.position).filter((p) => +p.szi !== 0), oo = ordDe(await info({ type: "frontendOpenOrders", user: yo })), midsS = await info({ type: "allMids" }).catch(() => mids);
    // v468 · el bot SOLO toca órdenes de tipo stop (las suyas son siempre «Stop Market»; las de abrir y cerrar son IOC y nunca quedan en el libro).
    //   Una orden límite tuya (o una toma de beneficios) no se cancela nunca: solo se avisa si está en una cripto que el bot gestiona.
    // v469 · solo los tipos de stop CONOCIDOS («Stop Market» y «Stop Limit»). Una orden condicional de tipo desconocido no se cancela nunca: se avisa.
    const esStop = (o) => /^stop (market|limit)$/i.test(String(o.orderType || "").trim());
    const raras = oo.filter((o) => o.isTrigger === true && !esStop(o) && !/^take profit/i.test(String(o.orderType || "").trim())); estado.raras = raras.length || undefined;
    if (raras.length && !(prev && prev.raras === raras.length)) { log(`Órdenes condicionales de tipo desconocido: ${raras.length} (no las toco).`); await aviso(`⚠️ Hyperliquid: hay ${raras.length} orden${raras.length === 1 ? "" : "es"} condicional${raras.length === 1 ? "" : "es"} de un tipo que el bot no conoce. No la${raras.length === 1 ? "" : "s"} toco: revísala${raras.length === 1 ? "" : "s"} en app.hyperliquid.xyz → Open Orders.`); }
    // v476 · 🔑 PROPIEDAD: el bot solo cancela stops que son SUYOS: los que apuntó en rondas anteriores (estado cifrado, «misStops») o los de las posiciones
    //   que él gestiona. Un stop tuyo en una cripto sin posición del bot (o en una posición que no es del bot) NO se toca nunca: se avisa una vez.
    // v477 · ya NO basta con que la cripto sea del bot: un stop es suyo si lo tiene apuntado, o si es de una posición que el bot acaba de abrir en esta ronda.
    //   (Solo la primera vez, si aún no había nada apuntado —estado de antes de la v476—, se dan por suyos los de sus posiciones, para no tocar los que ya había.)
    // v1.0 · H-002 · una orden que ha aparecido después de que el bot abriera solo es suya si es EXACTAMENTE lo que pone el bot: la que acaba de mandar en esta ronda,
    //   o (si la ronda anterior se cortó) la que su método pone a esa posición: lado contrario, toda la cantidad y precio del método. Un stop tuyo distinto no se toca nunca.
    const wantDe = (p) => { const m = pm[p.coin] || {}, lado = +p.szi > 0 ? 1 : -1; return stopObjetivo({ lado, ent: +p.entryPx, dist: m.sl > 0 ? m.sl : STOP_EMERG, tr: +m.tr || 0, atr: +m.atr || 0, ext: +m.ext || 0, px0: +m.px0 || 0, sp: +m.sp || 0, mid: +(midsS && midsS[p.coin]) || +mids[p.coin] || 0 }); };   /* #644 */
    const delBot = (o) => { if (!idx.has(o.coin)) return false; if (cuadraConPuesto(o, idx.get(o.coin).a)) return true; const p = ab.find((x) => x.coin === o.coin), m = pm[o.coin]; if (!p || !m) return false;
      const lado = +p.szi > 0 ? 1 : -1, W = wantDe(p), tam = Math.abs(+p.szi);
      return o.side === (lado > 0 ? "A" : "B") && Math.abs(+(o.sz ?? o.origSz) - tam) <= tam * 0.001 && [W.want, W.cur, W.base].some((w) => Math.abs(+o.triggerPx / w - 1) < 0.006); };
    const sinApuntar = !(prev && Array.isArray(prev.misStops)), mios = new Set(sinApuntar ? [] : prev.misStops), gest = (c) => !!pm[c] && ab.some((p) => p.coin === c),
      ooIds = new Set(oo.map((o) => o.oid)), esMio = (o) => mios.has(o.oid) || (propias.has(o.coin) && !propias.get(o.coin).has(o.oid) && delBot(o)) || (sinApuntar && gest(o.coin) && delBot(o)) || (idx.has(o.coin) && cuadraConPuesto(o, idx.get(o.coin).a));   /* #597 · un stop que el bot acaba de poner ESTA ronda (p. ej. el que va junto a una recarga) es suyo */   /* #578 · auditoría (hallazgo 4): sin apuntes, solo es suyo lo que es EXACTAMENTE lo que pone el bot; lo demás no se toca nunca (mejor dos stops que cancelar uno tuyo) */
    // v478 · una apertura de ESTA hora cuya respuesta se perdió: la posición no estaba al empezar y coincide con una intención → es del bot (se gestiona ya)
    // v479 · y solo si el HISTORIAL lo demuestra: una ejecución de apertura en esa cripto y dirección dentro de la ventana de la intención. Sin esa prueba no se adopta:
    //   si el historial no se puede leer, no se toca (se aclara en la próxima ronda); si se lee y no cuadra, es ajena (no se toca y se avisa).
    let f3 = null; const nuevasR = ab.filter((p) => !pm[p.coin] && !ajenasPos[p.coin] && !porIdentificar.has(p.coin) && (!pos.some((x) => x.coin === p.coin) || estado.ops.some((o) => o.c === p.coin && o.x === "cierra")));   // v1.0 · G2-5 · también la que se cerró y se reabrió esta hora
    if (nuevasR.length) { try { f3 = (await info({ type: "userFills", user: yo })) || []; } catch (e) { f3 = null; } }
    for (const p of nuevasR) { const i = f3 ? estado.intentos.find((x) => prueba(x, p, f3) != null) : null, tF = i ? prueba(i, p, f3) : null;
      if (i && tF) { adopta(p.coin, i, tF, +p.entryPx || 0); estado.intentos = estado.intentos.filter((x) => x !== i); hechos.push(`🔎 ${p.coin}: la apertura no confirmó, pero el historial demuestra que se hizo; la gestiona el bot (stop y cierre por tiempo).`); }
      else if (!f3 || sinAperturaVisible(p, estado.intentos, f3)) porIdentificar.add(p.coin);   /* v480 · H17: sin historial, o aún sin la apertura: no se decide */
      else { ajenasPos[p.coin] = new Date().toISOString(); estado.ajenasPos = ajenasPos; await aviso(`ℹ️ Hyperliquid: ha aparecido una posición en ${p.coin} que no puedo demostrar que haya abierto el bot. No la toco: ni stop ni cierre por tiempo. Si es del bot, pulsa «🤝 Son del bot» en los ajustes de Hyperliquid de la app.`); } }
    const ajenos = oo.filter((o) => esStop(o) && !esMio(o)); estado.ajenos = ajenos.length || undefined;
    if (ajenos.length && !(prev && prev.ajenos === ajenos.length)) { log(`Stops que no son del bot: ${ajenos.length} (no los toco).`); await aviso(`ℹ️ Hyperliquid: hay ${ajenos.length} stop${ajenos.length === 1 ? "" : "s"} que no ha puesto el bot. No ${ajenos.length === 1 ? "lo" : "los"} toco. Si no ${ajenos.length === 1 ? "es tuyo" : "son tuyos"}, revísa${ajenos.length === 1 ? "lo" : "los"} en app.hyperliquid.xyz → Open Orders.`); }
    const canc = oo.filter((o) => esStop(o) && mios.has(o.oid) && !ab.some((p) => p.coin === o.coin) && idx.has(o.coin)).map((o) => ({ a: idx.get(o.coin).a, o: o.oid })), quitar = [...canc];   // v466 · todo lo que se cancela se comprueba después
    if (canc.length) await exchange({ type: "cancel", cancels: canc }, PK).catch(() => {});
    // v456 · el stop de cada posición va donde dice SU método (p. ej. −8 %), igual que en la prueba; si el método no tiene stop, el de emergencia (−25 %)
    for (const p of ab) { const I = idx.get(p.coin); if (!I) continue;
      if (porIdentificar.has(p.coin)) { log("Una posición sin poder identificar (historial no disponible): no la toco esta hora."); continue; }   // v479
      if (ajenasPos[p.coin]) { const hoyA = new Date().toISOString().slice(0, 10), sinS = !oo.some((o) => o.coin === p.coin && esStop(o)); if (sinS) { estado.ajSinStop = { ...(estado.ajSinStop || {}), [p.coin]: hoyA }; } if (sinS && !(prev && prev.ajSinStop && prev.ajSinStop[p.coin] === hoyA)) await aviso(`⚠️ Hyperliquid: la posición de ${p.coin} que no ha abierto el bot está SIN stop. No la toco: revísala en app.hyperliquid.xyz.`); continue; }   // v477 · no es del bot: no se toca
      const lado = +p.szi > 0 ? 1 : -1, ent = +p.entryPx, dist = pm[p.coin] && pm[p.coin].sl > 0 ? pm[p.coin].sl : STOP_EMERG, W = wantDe(p), want = W.want, esTrP = !!(pm[p.coin] && (pm[p.coin].tr > 0 || pm[p.coin].man)) /* #777 · un stop tuyo también puede estar en ganancia */, midP = +(midsS && midsS[p.coin]) || +mids[p.coin] || 0;   /* #644 */
      if (W.cruzado) log("Trailing: el precio ya ha cruzado el nivel nuevo; no pongo un disparo imposible (se cierra a mercado en el repaso de cierres).");
      // v459 · el stop tiene que estar bien en TODO: precio, lado (vende si es largo, compra si es corto) y cantidad (cubre toda la posición)
      const sts = oo.filter((o) => o.coin === p.coin && esStop(o)), tam = Math.abs(+p.szi), ladoOk = (o) => (lado > 0 ? o.side === "A" : o.side === "B"), tamOk2 = (o) => { const z = +(o.sz ?? o.origSz), u = Math.pow(10, -(+I.szd || 0)); return z > 0 && Math.abs(z - tam) <= u / 2 + 1e-12; }   /* #588 · N-16 · igual a la posición, a la unidad mínima de esa cripto */   /* v1.0 · G9-1 · tampoco MAYOR que la posición (tras un cierre parcial, el stop se rehace del tamaño justo) */, soloCierra = (o) => o.reduceOnly === true;   // v466 · y tiene que ser «solo cerrar» (nunca puede abrir una posición al revés)   // v465 · sin lado o sin cantidad = NO verificado
      // v467 · se revisa la lista ENTERA de órdenes de esa cripto: se queda UN stop válido y todas las demás (malas o sobrantes) se cancelan y se comprueba.
      //   Válido = «Stop Market», «solo cerrar», lado y cantidad correctos y precio PROTECTOR: en el lado bueno de la entrada y donde dice su método
      //   (o, si la posición no tiene método conocido, a no más del −25 % de la entrada).
      const tipoOk = (o) => o.isTrigger === true && o.orderType === "Stop Market", tp = +p.entryPx || 0, sinMem = !pm[p.coin] /* #747 · sin memoria del bot (no se pudo leer su estado): un stop que ya asegura ganancia también protege; antes lo daba por malo, ponía otro peor y, si fallaba, cerraba */, techo = esTrP || sinMem ? (midP > 0 ? midP * (lado > 0 ? 1.003 : 0.997) : lado > 0 ? Infinity : 0) /* #748 · también si falta el precio de ahora */ : tp, protege = (o) => { const x = +o.triggerPx; return x > 0 && tp > 0 && (lado > 0 ? x < techo && x >= tp * (1 - STOP_EMERG) * 0.999 : x > techo && x <= tp * (1 + STOP_EMERG) * 1.001); };   /* #644 · con trailing, el stop puede estar por encima de la entrada (asegura ganancia), nunca más allá del precio de ahora (0,3 % de margen mid/mark) */
      const valido = (o) => tipoOk(o) && soloCierra(o) && ladoOk(o) && tamOk2(o) && protege(o) && (pm[p.coin] ? Math.abs(+o.triggerPx / want - 1) < 0.006 : true);
      const todas = oo.filter((o) => o.coin === p.coin && esStop(o) && esMio(o)), bueno = sts.find(valido);   // v468 · solo stops · v476 · y solo los del bot
      if (bueno) { if (esTrP) pm[p.coin].sp = +bueno.triggerPx; const sob = todas.filter((o) => o.oid !== bueno.oid).map((o) => ({ a: I.a, o: o.oid })); if (sob.length) { quitar.push(...sob); await exchange({ type: "cancel", cancels: sob }, PK).catch(() => {}); log(`Órdenes sobrantes o incorrectas canceladas en una posición: ${sob.length}.`); } continue; }
      // #644 · 🐢 SUBIR EL TRAILING: primero se pone el stop NUEVO (solo cerrar, tamaño real de la posición) y, solo si Hyperliquid lo confirma, se cancelan los viejos
      //   (y se comprueba abajo). Si no se puede poner, NO se cierra la posición: se queda el stop anterior, que sigue protegiendo, y se avisa una vez al día.
      const anterior = W.nuevo && sts.some((o) => tipoOk(o) && soloCierra(o) && ladoOk(o) && tamOk2(o) && Math.abs(+o.triggerPx / W.cur - 1) < 0.006);
      const distW = lado > 0 ? 1 - want / ent : want / ent - 1;
      if (anterior) { let okT = false; try { okT = await ponStop(I.a, lado, ent, Math.abs(+p.szi), I.szd, PK, distW); } catch (e) { okT = false; }
        if (okT) { pm[p.coin].sp = +ordenStop(I.a, lado, ent, Math.abs(+p.szi), I.szd, distW).t.trigger.triggerPx; if (todas.length) { const cs = todas.map((o) => ({ a: I.a, o: o.oid })); quitar.push(...cs); await exchange({ type: "cancel", cancels: cs }, PK).catch(() => {}); } log(`🐢 Trailing: stop subido en Hyperliquid (${lado > 0 ? "−" : "+"}${(Math.abs(midP / want - 1) * 100).toFixed(1).replace(".", ",")} % del precio de ahora).`); const suyo = !!pm[p.coin].man; delete pm[p.coin].man;   /* #777 · el trailing ya va mejor que el stop que pusiste tú: vuelve a mandar el método */ hechos.push(`🐢 ${p.coin}: stop real movido a su trailing${suyo ? " (ya mejora el que pusiste tú)" : ""}`); apunta(estado.hist, { c: p.coin, l: lado, e: "stop", de: +W.cur || undefined, px: pm[p.coin].sp, ...(suyo ? { tras: 1 } : {}) }); }
        else { const hoyT = new Date().toISOString().slice(0, 10); estado.trFallo = { ...(estado.trFallo || {}), [p.coin]: hoyT }; log("🐢 Trailing: no he podido subir el stop en Hyperliquid; se queda el anterior y lo reintento la hora siguiente.");
          if (!(prev && prev.trFallo && prev.trFallo[p.coin] === hoyT)) await aviso(`⚠️ Hyperliquid: no he podido subir el stop de ${p.coin} a su trailing. Sigue protegida con el stop anterior; lo reintento cada hora (solo te aviso una vez al día).`); }
        continue; }
      let okS = false; try { okS = await ponStop(I.a, lado, ent, Math.abs(+p.szi), I.szd, PK, esTrP ? distW : dist); } catch (e) { okS = false; }   /* #644 · con trailing, el stop va a su nivel */
      if (okS && esTrP) pm[p.coin].sp = +ordenStop(I.a, lado, ent, Math.abs(+p.szi), I.szd, distW).t.trigger.triggerPx;
      if (okS) { if (todas.length) { const cs = todas.map((o) => ({ a: I.a, o: o.oid })); quitar.push(...cs); await exchange({ type: "cancel", cancels: cs }, PK).catch(() => {}); } log(sts.length ? "Stop de una posición movido a lo que dice su método." : "Stop puesto en una posición que no lo tenía."); }
      else {   // v461 · sin stop, o con uno que el bot acaba de ver que está MAL, y sin poder poner el bueno: se cierra la posición y se comprueba
        // v462 · el cierre solo cuenta como hecho si una consulta que FUNCIONA demuestra que la posición ya no está; si la consulta falla, el estado es
        //   «desconocido»: no se quita ningún stop (aunque sea imperfecto, protege algo), se avisa y se vuelve a comprobar en la ronda siguiente
        if (pm[p.coin]) pm[p.coin].cz = Date.now();   /* #798 */ const rc = await cierraUna(p, I, mids, PK); let sigue = null; try { const s3 = await info({ type: "clearinghouseState", user: yo }); sigue = posDe(s3).some((x) => x.position.coin === p.coin && +x.position.szi !== 0); } catch (e) { sigue = null; }
        if (sigue === false && todas.length) { const cs = todas.map((o) => ({ a: I.a, o: o.oid })); quitar.push(...cs); await exchange({ type: "cancel", cancels: cs }, PK).catch(() => {}); }
        const que = sigue === false ? "la he cerrado (comprobado en Hyperliquid)" : sigue === null ? `he intentado cerrarla${rc.ok ? " (la orden se aceptó)" : ""}, pero NO he podido comprobar si sigue abierta; mantengo su stop y lo reviso en la próxima ronda` : "he intentado cerrarla (NO se ha podido: revísala en Hyperliquid)";
        hechos.push(`🚨 ${p.coin}: ${sts.length ? "su stop no era correcto" : "estaba sin stop"} y no he podido poner el bueno, así que ${que}`); if (sigue !== false) await aviso(`🚨 Hyperliquid: ${p.coin} ${sigue ? "está abierta sin un stop correcto y no he podido cerrarla. Ciérrala a mano." : "puede seguir abierta sin un stop correcto (no he podido comprobarlo). Revísala en Hyperliquid."}`); } }
    // v476 · se apuntan los stops del bot que quedan (los de sus posiciones, incluidos los que acaba de poner, y los suyos de antes que sigan vivos)
    try { const ab2 = posDe(await info({ type: "clearinghouseState", user: yo })).map((x) => x.position).filter((p) => +p.szi !== 0), oo2 = ordDe(await info({ type: "frontendOpenOrders", user: yo }));
      estado.misStops = oo2.filter((o) => esStop(o) && (esMio(o) || (!ooIds.has(o.oid) && !!pm[o.coin] && !ajenasPos[o.coin] && ab2.some((p) => p.coin === o.coin) && delBot(o)))).map((o) => o.oid); }   /* v477 · los suyos de antes + los que ha puesto en esta ronda */ catch (e) { estado.misStops = [...mios]; }
    // v466 · ✅ las cancelaciones se COMPRUEBAN: se vuelve a pedir la lista de órdenes; si alguna sigue viva se reintenta una vez y, si sigue, se avisa (stop duplicado)
    if (quitar.length) { const vivas = async () => { const o2 = ordDe(await info({ type: "frontendOpenOrders", user: yo })); return quitar.filter((x) => o2.some((o) => o.oid === x.o)); };
      let v = null; try { v = await vivas(); if (v.length) { await exchange({ type: "cancel", cancels: v }, PK).catch(() => {}); await deps.espera(2000); v = await vivas(); } } catch (e) { v = null; }
      if (v === null) { log("No he podido comprobar que las órdenes canceladas ya no están."); hechos.push("⚠️ No he podido comprobar que se cancelaron las órdenes viejas: lo reviso en la próxima ronda"); }
      else if (v.length) { hechos.push(`🚨 ${v.length} orden${v.length === 1 ? "" : "es"} que debía${v.length === 1 ? "" : "n"} cancelarse sigue${v.length === 1 ? "" : "n"} viva${v.length === 1 ? "" : "s"} (posible stop duplicado)`); await aviso(`🚨 Hyperliquid: ${v.length} orden${v.length === 1 ? "" : "es"} vieja${v.length === 1 ? "" : "s"} no se ha${v.length === 1 ? "" : "n"} podido cancelar (posible stop duplicado). Revísalo en app.hyperliquid.xyz → Open Orders.`); } } } catch (e) { log("Revisión de stops: " + String(e.message).slice(0, 60)); hechos.push("⚠️ No he podido revisar los stops esta hora"); await aviso("⚠️ Hyperliquid: esta hora NO he podido revisar los stops (" + String(e.message).slice(0, 60) + "). Lo reintento en la próxima; si se repite, mira app.hyperliquid.xyz → Open Orders."); }
  // v1.0 · #495 · 📊 registro de qué método abrió cada operación (moneda@hora de apertura → método), para la pantalla «Resultados» de la app; los 300 últimos
  { const reg = Object.fromEntries(Object.entries((prev && prev.reg) || {}).map(([kk, v]) => [kk, v && v.k ? { ...v, k: kEstable(v.k) } : v]));   /* #619 · 🏷️ y ~1 KB menos por entrada */ for (const [c, m] of Object.entries(pm)) if (m && +m.t0 > 0 && m.k) reg[c + "@" + Math.round(+m.t0)] = { k: m.k, l: m.lado || undefined, n: m.n || undefined };   /* #594 · + el nombre del método */
    for (const x of idas) if (x.tuyo && reg[x.c + "@" + Math.round(x.k0)]) reg[x.c + "@" + Math.round(x.k0)].tuyo = x.tuyo;   /* #777 · #798 */
    { const H0 = estado.hist.filter((h) => h && h.e === "cierra" && !h.tuyo && +h.t0 > 0 && /a mano o por su stop|su stop en Hyperliquid|fuera del bot/.test(h.m || "")); if (H0.length) await marcaBoton(H0, [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")].filter(Boolean), deps.leeSigue || leeSigue).catch(() => 0); for (const h of H0) if (h.tuyo) { const e = reg[h.c + "@" + Math.round(+h.t0)]; if (e) e.tuyo = h.tuyo; } }   /* #801 · y las de los dos últimos días que quedaron en duda */
    repasaManuales(estado.hist, reg);
    estado.reg = Object.fromEntries(Object.entries(reg).sort((x, y) => +y[0].split("@")[1] - +x[0].split("@")[1]).slice(0, 300));
    // #587 · H-05 · con la financiación: si no se puede leer su historial, NO se recalcula (se queda el último completo)
    try { const fT = fillsOk ? await fillsCompletos(yo, fills, estado.reg) : null, fu = fT ? await leeFunding(yo, fT) : null; estado.realM = fT && fu ? realPorMetodo(fT, estado.reg, M0 && M0.alias, fu) : (prev && prev.realM) || undefined;
      // #594 · 💵 lo aprendido del dinero real (solo con el historial completo; si no, se queda lo de antes)
      estado.aprende = fT && fu ? await aprendeReal(fT, estado.reg, fu, prev && prev.aprende) : (prev && prev.aprende) || undefined; estado.realReg = estado.aprende ? resumenRealReg(estado.aprende) : (prev && prev.realReg) || undefined; if (estado.realReg && M0 && M0.alias) for (const [k, ik] of Object.entries(M0.alias)) if (estado.realReg[k] && ik) estado.realReg[ik] = estado.realReg[k];   /* #597 · también con el nombre de la app */
    } catch (e) { estado.realM = (prev && prev.realM) || undefined; estado.aprende = (prev && prev.aprende) || undefined; estado.realReg = (prev && prev.realReg) || undefined; } }   // #585 · 💵 resultados reales por método
  try { if (cierraNotas) cierraNotas(); } catch (e) {}
  const st2 = await info({ type: "clearinghouseState", user: yo }).catch(() => null); if (st2 && st2.marginSummary && Array.isArray(st2.assetPositions)) { estado.eq = unificada ? eq : +st2.marginSummary.accountValue || eq;   /* #712 · una respuesta a medias ya no impide guardar la ronda */ estado.pos = (Array.isArray(st2.assetPositions) ? st2.assetPositions : []).map((x) => x.position).filter((p) => +p.szi !== 0).map((p) => ({ c: p.coin, lado: +p.szi > 0 ? 1 : -1, v: +p.positionValue, pnl: +p.unrealizedPnl, entrada: +p.entryPx, desde: (pm[p.coin] && pm[p.coin].t0) || abierta(p.coin), h: pm[p.coin] && pm[p.coin].h ? pm[p.coin].h : undefined, ...(pm[p.coin] && pm[p.coin].tr > 0 && pm[p.coin].atr > 0 ? { tr: pm[p.coin].tr, trD: +(pm[p.coin].tr * pm[p.coin].atr * (+pm[p.coin].px0 || +p.entryPx)).toPrecision(6) /* #727 · distancia fija del trailing, para que la app diga desde qué precio asegura ganancia */, trPx: +(+pm[p.coin].ext - (+p.szi > 0 ? 1 : -1) * pm[p.coin].tr * pm[p.coin].atr * (+pm[p.coin].px0 || +p.entryPx)).toPrecision(6) } : {}), k: (pm[p.coin] && pm[p.coin].k) || undefined, sl: pm[p.coin] && pm[p.coin].sl > 0 ? pm[p.coin].sl : undefined, man: (pm[p.coin] && pm[p.coin].man) || undefined, n: (pm[p.coin] && pm[p.coin].n) || undefined, mae: pm[p.coin] && Number.isFinite(+pm[p.coin].mae) ? +pm[p.coin].mae : undefined, mfe: pm[p.coin] && Number.isFinite(+pm[p.coin].mfe) ? +pm[p.coin].mfe : undefined })); }   /* #604 · 👀 */   // v471 · cada posición lleva SU duración (para que la app muestre bien cuándo cierra)
  // #619 · las cerradas con TODAS sus comisiones (antes solo la del cierre: 55,28 en vez de 54,77) y bien partidas si una da la vuelta
  try { const f2 = await info({ type: "userFills", user: yo }); const todas = opsReales(f2 || []).sort((a, b) => b.t1 - a.t1); estado.cierres = todas.slice(0, 80).map((o) => ({ t: o.t1, t0: o.t0, c: o.c, lado: o.lado, pnl: +o.neto.toFixed(4), v: +o.v.toFixed(2) })); estado.ganado = +todas.reduce((a, o) => a + (+o.neto || 0), 0).toFixed(4);   /* #712 · de todas, no solo de las 80 últimas */ } catch (e) {}
  estado.h = h; estado.plazas = estado.plazas != null ? estado.plazas : Math.max(0, Math.min(CTL.plazas || 5, Math.floor(eq * CTL.uso / 100 / MIN_ORDEN)));
  await limpiaCandados();
  for (const x of hechos) if (/^(⚠️|🚨)/u.test(x)) privado(x);   /* #708 · el MOTIVO de lo que falla, también en el diario cifrado de la app (antes solo iba por Telegram) */
  log(`Hyperliquid real: ${hechos.length} movimientos esta hora.`);
  if (hechos.length) await aviso("💧 Hyperliquid (dinero real)\n" + hechos.join("\n") + `\n\nCuenta: ${D2(estado.eq)} $ · ingresado ${D2(neto)} $`);
  if (!(await guarda(estado))) { log("⚠️ No he podido guardar el estado de esta ronda."); await aviso("⚠️ Hyperliquid: no he podido guardar el estado de esta ronda. Lo reintento en la próxima; tus posiciones siguen con su stop."); process.exitCode = 1; }   /* v1.0 · G8-3 · en rojo también en GitHub */
}

// prueba de firma SIN dinero: manda una orden imposible (cantidad 0) firmada; Hyperliquid responde con la dirección que ha leído de la firma.
// Si coincide con la del agente, la firma es correcta.
export async function pruebaFirma() {
  await libs(); const pk = env("HL_AGENT_KEY") ? (env("HL_AGENT_KEY").startsWith("0x") ? env("HL_AGENT_KEY") : "0x" + env("HL_AGENT_KEY")) : ETH.Wallet.createRandom().privateKey, dir = new ETH.Wallet(pk).address.toLowerCase();
  const meta = await info({ type: "meta" }), a = meta.universe.findIndex((u) => u.name === "BTC"), mids = await info({ type: "allMids" });
  const res = await exchange({ type: "order", orders: [orden(a, true, precioOk(+mids.BTC * 0.5, meta.universe[a].szDecimals), 0.00001, false)], grouping: "na" }, pk);
  const txt = JSON.stringify(res.j || res.t), leida = (txt.match(/0x[0-9a-f]{40}/i) || [""])[0].toLowerCase();
  log(`Prueba de firma: HTTP ${res.http} · ${env("HL_AGENT_KEY") ? "clave del agente" : "clave inventada"} · ${leida ? (leida === dir ? "✅ Hyperliquid lee la firma correctamente" : "❌ la firma no cuadra") : "respuesta: " + txt.replace(/0x[0-9a-f]{40}/gi, "0x…").slice(0, 160)}`);
}
// #580 · ✋ CIERRE MANUAL DE UNA POSICIÓN (botón «Cerrar» de cada posición en la app) y de varias a la vez. La app manda la orden CIFRADA con tu
//   contraseña (el registro de GitHub es público: ahí nunca aparece qué cripto es). Solo vale una orden de los últimos 15 minutos (no se puede
//   repetir una vieja). Se cierra a mercado con una orden «solo reducir» del tamaño exacto (nunca abre ni da la vuelta), se comprueba en
//   Hyperliquid y se reintenta con más margen si hace falta; después se cancelan los stops DEL BOT de esa cripto. No toca el estado del bot:
//   en la ronda siguiente ve que la posición ya no está y deja esa cripto en espera hasta su hora (no vuelve a entrar enseguida).
export const ORDEN_VIDA_MS = 15 * 60e3;
export async function leeOrden(txt, pws, ahora = Date.now()) { let o; try { o = JSON.parse(txt || ""); } catch (e) { return { err: "orden ilegible" }; }
  if (!o || !o.enc || !o.c) return { err: "la orden no viene cifrada" };   // nunca se acepta en claro
  const { openAny } = await import("./real-cfg.mjs"), r = await openAny(o, pws); if (r.error) return { err: "no se puede descifrar la orden (¿contraseña distinta?)" };
  const j = r.j, t = Date.parse(j && j.t); if (!j || !["cerrar", "levanta", "revisa", "stop"].includes(j.tipo) || !Number.isFinite(t)) return { err: "orden no válida" };
  if (ahora - t > ORDEN_VIDA_MS || t - ahora > 2 * 60e3) return { err: "orden caducada (de hace más de 15 minutos)" };
  if (j.tipo === "levanta" || j.tipo === "revisa") return { ok: true, tipo: j.tipo, cs: [], t, veto: false, metodos: j.tipo === "levanta" && j.metodos === true };   // #605 · «metodos» = devolver los métodos apartados   // #601 · «revisa» = mirar señales ahora   // #598 · quitar los bloqueos de 24 h
  if (j.tipo === "stop") { const c = String(j.c || ""), v = +j.v; if (!/^[A-Za-z0-9:_-]{1,20}$/.test(c) || !["cero", "gana", "precio", "metodo"].includes(j.modo) || ![1, -1].includes(j.l) || (["gana", "precio"].includes(j.modo) && !(v > 0 && Number.isFinite(v)))) return { err: "orden de stop no válida" }; return { ok: true, tipo: "stop", cs: [c], c, l: j.l, modo: j.modo, v, t, veto: false }; }   // #777
  const cs = (Array.isArray(j.cs) ? j.cs : [j.c]).map((c) => String(c || "")).filter((c) => /^[A-Za-z0-9:_-]{1,20}$/.test(c)); if (!cs.length || cs.length > 10) return { err: "orden sin criptos válidas" };
  return { ok: true, cs: [...new Set(cs)], t, veto: j.veto === true }; }   // #598 · el veto de 24 h solo si lo pides («Cerrar y no volver a entrar»)
// #598 · 🔓 «Quitar bloqueos de 24 h»: borra TODOS los vetos (hl-veto-*) que pusiste al pulsar «Cerrar y no volver a entrar en 24 h». La orden llega
//   cifrada como las de cerrar. No abre ni cierra nada: la siguiente ronda decide con normalidad. En el registro público solo sale el recuento.
export async function levantaVetos() {
  const O = await leeOrden(env("ORDEN"), [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")]); if (!O.ok || O.tipo !== "levanta") { log("Quitar bloqueos: " + (O.err || "orden no válida")); process.exitCode = 1; return { ok: false }; }
  if (!TOKEN) { log("Quitar bloqueos: sin token"); process.exitCode = 1; return { ok: false }; }
  if (O.metodos) { const ok = await ponMarca("hl-sigue", ["metodos"]); log(`Devolver métodos apartados: ${ok ? "hecho" : "NO se ha podido"}.`);   // #605 · solo eso: no toca bloqueos ni esperas
    await aviso(ok ? "↩️ Hyperliquid: devuelvo los métodos apartados. Desde la próxima ronda se pueden volver a usar (solo contarán sus operaciones nuevas)." : "⚠️ Hyperliquid: no he podido devolver los métodos apartados. Vuelve a intentarlo en un rato."); return { ok }; }
  let n = 0, mal = 0; try { const r = await F(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/hl-veto-`, { headers: HGH(), signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error("HTTP " + r.status);
    for (const x of ((await r.json()) || []).slice(0, 100)) { if (!/^refs\/tags\/hl-veto-/.test(String(x.ref))) continue; const d = await F(`https://api.github.com/repos/${REPO}/git/${x.ref}`, { method: "DELETE", headers: HGH(), signal: AbortSignal.timeout(15000) }).catch(() => null); if (d && (d.ok || d.status === 204 || d.status === 422)) n++; else mal++; } }
  catch (e) { log("Quitar bloqueos: no he podido leerlos (" + String(e.message).slice(0, 60) + ")"); await aviso("⚠️ Hyperliquid: no he podido quitar los bloqueos de 24 h. Vuelve a intentarlo en un rato."); return { ok: false }; }
  const libOk = await ponMarca("hl-sigue", ["todas"]); if (!libOk) mal++;   // #600 · y también las ESPERAS tras cerrar antes de hora
  log(`Quitar bloqueos: ${n} quitados, ${mal} fallidos, esperas ${libOk ? "liberadas" : "NO liberadas"}.`);
  await aviso(mal ? `⚠️ Hyperliquid: he quitado ${n} bloqueos de 24 h, pero ${mal} no se han podido quitar. Vuelve a pulsar «Quitar bloqueos».` : `🔓 Hyperliquid: he quitado ${n} bloqueos de 24 h y las esperas de las que cerraste antes de hora. Desde la próxima ronda el bot puede volver a entrar si su método da señal.`);
  if (mal) process.exitCode = 1; return { ok: !mal, n, mal }; }
export async function cierraManual() { const pk = env("HL_AGENT_KEY"), yo = env("HL_WALLET").toLowerCase();
  if (!pk || !/^0x[0-9a-f]{40}$/.test(yo) || !/^(0x)?[0-9a-fA-F]{64}$/.test(pk)) { log("Cierre manual: faltan las claves o no tienen el formato correcto. No hago nada."); throw new Error("claves no válidas"); }
  const O0 = await leeOrden(env("ORDEN"), [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")]), O = O0.tipo === "levanta" || O0.tipo === "revisa" || O0.tipo === "stop" ? { err: "esta orden no es de cerrar" } : O0; if (!O.ok) { log("Cierre manual: " + O.err + ". No hago nada."); await aviso("⚠️ Hyperliquid: no he hecho el cierre que pediste: " + O.err + ". Vuelve a pulsar «Cerrar» en la app."); throw new Error(O.err); }
  const PK = pk.startsWith("0x") ? pk : "0x" + pk, dirDe = deps.direccion || (async (k) => { await libs(); return new ETH.Wallet(k).address.toLowerCase(); }); if ((await dirDe(PK)) === yo) { log("Cierre manual: la clave es la de la cartera principal. No hago nada."); throw new Error("clave principal"); }
  // #589 · H-02 · 🔒 se coge el cerrojo de la ronda (espera hasta 3 min): mientras se cierra, ninguna ronda puede abrir ni firmar a la vez.
  //   Si no se consigue, se cierra igual (cerrar «solo reducir» es seguro), pero NO se quita ningún stop: los sobrantes los quitará la ronda.
  // #590 · H-03 · lo PRIMERO: el veto de 24 h (así una ronda que esté a punto de abrir esa cripto ya no la abre)
  const sigueOk = O.veto ? true : await ponMarca("hl-sigue", [...new Set([env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")].filter(Boolean).flatMap((p) => O.cs.map((c) => vetoId(c, p))))]);   // #600 · «Cerrar y seguir»: plaza y cripto libres al momento
  if (!sigueOk) log("Cierre manual: no he podido apuntar «seguir» (la plaza quedará en espera hasta su hora).");
  const vetoOk = O.veto ? await ponVeto(O.cs) : true; if (!vetoOk) log("Cierre manual: no he podido apuntar el veto de 24 h (la ronda podría reabrirla si su método lo pide).");
  const mx = await cerrojo(6 * 60e3);   // #596 · espera más a la ronda (antes 3 min) antes de cerrar sin cerrojo
  if (!mx.ok) log("Cierre manual: no he podido coger el cerrojo (" + (mx.err || "la ronda está trabajando") + "); cierro, pero no quito stops.");   // #619 · se había quedado dentro del comentario
  try {
  const meta = await info({ type: "meta" }), idx = new Map(meta.universe.map((u, i) => [u.name, { a: i, szd: u.szDecimals, ...(u.isDelisted ? { fuera: 1 } : {}) }]));
  const abiertas = async () => posDe(await info({ type: "clearinghouseState", user: yo })).map((x) => x.position).filter((p) => +p.szi !== 0 && O.cs.includes(p.coin));
  let ab = await abiertas(); const hechos = [], quiso = ab.map((p) => p.coin), noEstaba = O.cs.filter((c) => !quiso.includes(c));
  for (let v = 0; v < 3 && ab.length; v++) { const mids = await info({ type: "allMids" }); for (const p of ab) { const I = idx.get(p.coin); if (!I) continue; const r = await cierraUna(p, I, mids, PK, v ? 0.05 : SLIP);
      if (r.ok) { const pnl = +p.unrealizedPnl || 0; hechos.push(`${pnl >= 0 ? "🟢" : "🔴"} Cerrada ${+p.szi > 0 ? "larga" : "corta"} en ${p.coin} · ${pnl >= 0 ? "+" : ""}${D2(pnl)} $ aprox.`); } }
    await deps.espera(2500); try { ab = await abiertas(); } catch (e) { ab = null; break; } }
  // los stops del bot en esas criptos (apuntados en su estado) ya no protegen nada: se cancelan. Uno tuyo no se toca.
  // #587 · auditoría #586 (C-04): si no se ha podido COMPROBAR cómo han quedado (ab = null), no se quita ningún stop: sin saberlo, el stop se queda.
  let cancel = 0, noQuit = 0, repuestos = 0; if (ab !== null && mx.ok) try { const LA = await leeAnterior(), mios = new Set((LA.ok && LA.S && Array.isArray(LA.S.misStops) ? LA.S.misStops : [])), oo = ordDe(await info({ type: "frontendOpenOrders", user: yo })), sigue = new Set([...(ab || []), ...(await abiertas())].map((p) => p.coin));   // #588 · N-08 · las posiciones se vuelven a leer JUSTO antes de cancelar (por si una ronda ha abierto otra en ese rato)
    const cs = oo.filter((o) => mios.has(o.oid) && O.cs.includes(o.coin) && !sigue.has(o.coin) && idx.has(o.coin) && /^stop (market|limit)$/i.test(String(o.orderType || "").trim())).map((o) => ({ a: idx.get(o.coin).a, o: o.oid }));
    if (cs.length) { await exchange({ type: "cancel", cancels: cs }, PK).catch(() => null); await deps.espera(1500);
      // #589 · H-04 · solo cuenta como quitado lo que YA NO está en la lista de Hyperliquid (antes se contaba sin mirar la respuesta)
      const oo2 = ordDe(await info({ type: "frontendOpenOrders", user: yo })), vivos = new Set(oo2.map((o) => o.oid)); cancel = cs.filter((c) => !vivos.has(c.o)).length; noQuit = cs.length - cancel;
      // #589 · H-02 · y se vuelve a mirar: si en esas criptos hay una posición SIN stop, se le pone el de emergencia en el acto
      const midsC = await info({ type: "allMids" }).catch(() => ({}));
      for (const p of await abiertas()) { const lado = +p.szi > 0 ? 1 : -1, I = idx.get(p.coin); if (!I || oo2.some((o) => vivos.has(o.oid) && o.coin === p.coin && stopCubre(o, p, I, +(midsC && midsC[p.coin]) || 0))) continue;
        let okS = false; try { okS = await ponStop(I.a, lado, +p.entryPx, Math.abs(+p.szi), I.szd, PK, STOP_EMERG); } catch (e) { okS = false; } if (okS) repuestos++;   // #590 · H-04 · solo cuenta si Hyperliquid lo confirma
        if (!okS) await aviso(`🚨 Hyperliquid: hay una posición en ${p.coin} SIN stop y no he podido ponérselo. Revísala ya en app.hyperliquid.xyz.`); } } } catch (e) { log("Cierre manual: no he podido comprobar los stops (" + String(e.message).slice(0, 60) + ")."); }
  // #590 · H-03/H-04 · lectura FINAL antes de decir «cerrado»: si algo de lo pedido vuelve a estar abierto (p. ej. una ronda lo abrió en ese instante),
  //   se cierra otra vez. Si esta lectura falla, el resultado es «sin comprobar», nunca «cerrado».
  if (ab !== null) { try { let fin = await abiertas(); for (let v = 0; v < 2 && fin.length; v++) { const mids = await info({ type: "allMids" }); for (const p of fin) { const I = idx.get(p.coin); if (I) await cierraUna(p, I, mids, PK, 0.05); } await deps.espera(2500); fin = await abiertas(); } ab = fin; } catch (e) { ab = null; } }
  const quedan = ab == null ? -1 : ab.length;
  log(`Cierre manual: pedidas ${O.cs.length} · cerradas ${quedan < 0 ? "sin comprobar" : quiso.length - quedan} · ya no estaban ${noEstaba.length} · ${quedan > 0 ? "quedan " + quedan : quedan < 0 ? "sin poder comprobar" : "comprobado en Hyperliquid"} · stops del bot quitados ${cancel}${noQuit ? ` (${noQuit} sin confirmar: siguen puestos)` : ""}${repuestos ? ` · stops de emergencia repuestos ${repuestos}` : ""}.`);
  const avisoSigue = sigueOk ? "" : "\n\nℹ️ No he podido apuntar «seguir»: esa plaza quedará en espera hasta la hora a la que el método la habría cerrado. Puedes liberarla con «🔓 Quitar bloqueos».";
  const avisoVeto = vetoOk ? avisoSigue : "\n\n⚠️ No he podido apuntar que NO la vuelva a abrir en 24 h: si su método lo pide, la ronda podría reabrirla. Si no quieres que opere, ponlo en Pausa.";   // #596 · ALTO-02 · se dice SIEMPRE
  const avisoMx = mx.ok ? "" : "\n\n⚠️ He cerrado sin poder coordinarme con la ronda (estaba trabajando): los stops que sobren los quita la próxima ronda.";
  await aviso((quedan > 0 ? "🚨 Hyperliquid: he intentado cerrar lo que pediste, pero NO se ha cerrado del todo (sigue con su stop). Vuelve a pulsar «Cerrar» o ciérrala en app.hyperliquid.xyz.\n\n" : quedan < 0 ? "⚠️ Hyperliquid: he mandado el cierre que pediste, pero no he podido comprobarlo. Míralo en la app.\n\n" : "✋ Hyperliquid: cierre manual hecho (comprobado en Hyperliquid).\n\n") + [...hechos, ...noEstaba.map((c) => `ℹ️ ${c} ya no estaba abierta.`)].join("\n") + avisoVeto + avisoMx);
  if (quedan !== 0) process.exitCode = 1; return { cerradas: quedan < 0 ? null : quiso.length - quedan, quedan, noEstaba: noEstaba.length, cancel, noQuit, repuestos };   /* #587 · M-07: sin comprobar, no se cuenta como cerrada */
  } finally { if (mx.ok) await sueltaCerrojo(); } }
// ============================================================================================
// #777 · 🛑 «MOVER STOP» (lo pidió el usuario, 28/12/2026): el dueño acerca el stop de UNA posición: a 0, a una ganancia o a un precio. Reglas:
//   · la orden llega CIFRADA y caduca a los 15 min; en el registro público no sale ni la cripto ni el precio
//   · solo se ACERCA: nunca más lejos que el stop del método (se puede volver a él). Nunca abre ni cierra nada
//   · siempre con el cerrojo de la ronda; se guarda ANTES de enviar; primero se pone el nuevo y, confirmado, se quita el viejo del bot
//   · el estado se lee de GitHub sin copias viejas y solo se guarda si nadie lo ha cambiado entre medias
//   · queda como stop TUYO (pm.man): la ronda lo respeta, el trailing solo lo mueve si lo mejora, y si salta no cuenta en la nota del método
// ============================================================================================
export const STOP_CERO = 0.001, STOP_AIRE = 0.003;   // a 0 = entrada + 0,1 % (las dos comisiones) · mínimo un 0,3 % entre el precio de ahora y el stop
export function nivelManual({ lado, ent, mid, met, modo, v }) { const l = lado > 0 ? 1 : -1; if (!(ent > 0) || !(mid > 0) || !(met > 0)) return { err: "me falta un precio fiable. Prueba otra vez en un minuto" };
  const px = modo === "cero" ? ent * (1 + l * STOP_CERO) : modo === "gana" ? ent * (1 + l * +v) : modo === "precio" ? +v : modo === "metodo" ? met : NaN; if (!(px > 0) || !Number.isFinite(px)) return { err: "ese precio no vale" };
  if (l * (mid / px - 1) < STOP_AIRE) return { err: modo === "cero" ? (l * (mid / ent - 1) <= 0 ? "ahora mismo no va ganando, así que un stop a 0 la cerraría al momento con pérdida" : "va ganando demasiado poco: un stop a 0 saltaría casi al momento") : "el precio de ahora ya ha llegado a ese nivel (o le falta menos de un 0,3 %): se cerraría al momento" };
  if (modo !== "metodo" && l * (px / met - 1) <= 0) return { err: "ese nivel protege menos que el stop del método, y aquí el stop solo se puede acercar" };
  return { px }; }
// el estado de VERDAD, sin copias viejas: la punta de la rama y el archivo de ese guardado exacto
async function leeFresco() { try { const pw = env("REAL_VIEW_PASS"); if (!pw || !TOKEN) return { ok: false }; const A = { ...HGH(), Accept: "application/vnd.github+json" }, r0 = await F(`https://api.github.com/repos/${REPO}/git/ref/heads/${RAMA}`, { headers: A, signal: AbortSignal.timeout(15000) }); if (!r0.ok) return { ok: false };
    const sha = ((await r0.json()).object || {}).sha; if (!sha) return { ok: false }; const r = await F(`https://api.github.com/repos/${REPO}/contents/${ARCH}?ref=${sha}`, { headers: { ...HGH(), Accept: "application/vnd.github.raw+json" }, signal: AbortSignal.timeout(20000) }); if (!r.ok) return { ok: false };
    const j = await r.json(), { openAny } = await import("./real-cfg.mjs"), o = await openAny(j, [pw, env("REAL_VIEW_PASS_OLD")]); return o.error || !o.j || typeof o.j !== "object" || !o.j.pm ? { ok: false } : { ok: true, S: o.j, t: j.t, sha }; } catch (e) { return { ok: false }; } }
export async function mueveStop() { const pk = env("HL_AGENT_KEY"), yo = env("HL_WALLET").toLowerCase();
  if (!pk || !/^0x[0-9a-f]{40}$/.test(yo) || !/^(0x)?[0-9a-fA-F]{64}$/.test(pk)) { log("Mover stop: faltan las claves o no tienen el formato correcto. No hago nada."); throw new Error("claves no válidas"); }
  const O0 = await leeOrden(env("ORDEN"), [env("REAL_VIEW_PASS"), env("REAL_VIEW_PASS_OLD")]), O = O0.ok && O0.tipo !== "stop" ? { err: "esta orden no es de mover un stop" } : O0; if (!O.ok) { log("Mover stop: " + O.err + ". No hago nada."); await aviso("⚠️ Hyperliquid: no he movido el stop: " + O.err + ". Vuelve a pedirlo en la app."); throw new Error(O.err); }
  const PK = pk.startsWith("0x") ? pk : "0x" + pk, dirDe = deps.direccion || (async (k) => { await libs(); return new ETH.Wallet(k).address.toLowerCase(); }); if ((await dirDe(PK)) === yo) { log("Mover stop: la clave es la de la cartera principal. No hago nada."); throw new Error("clave principal"); }
  const c = O.c, no = async (pub, txt, mal = true) => { log("Mover stop: " + pub); await aviso(`⚠️ ${c}: no he movido el stop: ${txt}.\n\nSigue con el stop que tenía.`); if (mal) process.exitCode = 1; return { ok: false, txt }; };
  const mx = await cerrojo(6 * 60e3); if (!mx.ok) return no("la ronda está trabajando.", "el bot está en mitad de una ronda. Vuelve a pedirlo en unos minutos");
  try {
    const A = await leeFresco(); if (!A.ok) return no("no he podido leer el estado.", "no he podido leer los apuntes del bot en GitHub. Vuelve a pedirlo en unos minutos"); const S = A.S, m = S.pm[c];
    const posC = async () => posDe(await info({ type: "clearinghouseState", user: yo })).map((x) => x.position).find((p) => p.coin === c && +p.szi !== 0), ordC = async () => ordDe(await info({ type: "frontendOpenOrders", user: yo })).filter((o) => o.coin === c && esStopO(o));
    const [meta, mids, p] = await Promise.all([info({ type: "meta" }), info({ type: "allMids" }), posC()]), a = meta.universe.findIndex((u) => u.name === c), szd = a >= 0 ? meta.universe[a].szDecimals : 0;
    if (!p || a < 0) return no("esa posición ya no está abierta.", "esa posición ya no está abierta", false); const lado = +p.szi > 0 ? 1 : -1, ent = +p.entryPx, tam = Math.abs(+p.szi), mid = +mids[c];
    if (lado !== O.l) return no("la posición ha cambiado de lado.", "la posición ha cambiado desde que lo pediste"); if (!m || (S.ajenasPos || {})[c]) return no("esa posición no la lleva el bot.", "esa posición no la abrió el bot. Ponle el stop en app.hyperliquid.xyz");
    // dónde estaría el stop del método sin ti (con su trailing al día): es el suelo, nunca se puede poner más lejos
    const met = stopObjetivo({ lado, ent, dist: m.sl > 0 ? m.sl : STOP_EMERG, tr: +m.tr || 0, atr: +m.atr || 0, ext: +m.ext || 0, px0: +m.px0 || 0, sp: m.man ? +m.man.met || 0 : +m.sp || 0, mid }).want;
    const N = nivelManual({ lado, ent, mid, met, modo: O.modo, v: O.v }); if (N.err) return no("ese nivel no se puede poner.", N.err, false);
    const dist = lado > 0 ? 1 - N.px / ent : N.px / ent - 1, trig = +ordenStop(a, lado, ent, tam, szd, dist).t.trigger.triggerPx, de = +m.sp || met, antes = JSON.stringify(S), ahora = Date.now(), op = { t: A.t, sha: A.sha };
    // 1) se guarda lo que se va a hacer. Si se cortara aquí, la siguiente ronda lo termina
    m.sp = trig; m.manT = ahora; if (O.modo === "metodo") delete m.man; else m.man = { px: trig, t: ahora, met: +met.toPrecision(8), modo: O.modo }; S.t = new Date(ahora).toISOString(); S.hist = Array.isArray(S.hist) ? S.hist : []; apunta(S.hist, { c, l: lado, e: "stop", de, px: trig, man: O.modo === "metodo" ? 2 : 1 });
    if (!(await guarda0(S, op))) return no("no he podido guardar; no he tocado nada.", "no he podido apuntarlo en GitHub y, sin apuntarlo, no toco nada");
    // 2) el stop nuevo, comprobado en Hyperliquid
    const bueno = (o) => o.isTrigger === true && o.orderType === "Stop Market" && o.reduceOnly === true && o.side === (lado > 0 ? "A" : "B") && Math.abs(+(o.sz ?? o.origSz) - tam) <= tam * 0.001 + 1e-12 && Math.abs(+o.triggerPx / trig - 1) < 0.0005;
    let L = null, nuevo = null; for (let z = 0; z < 2 && !nuevo; z++) { try { L = await ordC(); nuevo = L.find(bueno) || null; } catch (e) { L = null; } if (nuevo) break; try { await ponStop(a, lado, ent, tam, szd, PK, dist); } catch (e) {} await deps.espera(2000); try { L = await ordC(); nuevo = L.find(bueno) || null; } catch (e) { L = null; } }
    if (!nuevo) { let sigue = true; try { sigue = !!(await posC()); } catch (e) {} if (!sigue) return no("la posición se ha cerrado mientras tanto.", "la posición se ha cerrado mientras lo ponía", false);
      if (!L) { log("Mover stop: no he podido comprobarlo."); await aviso(`⚠️ ${c}: he pedido mover el stop, pero Hyperliquid no me contesta y no puedo comprobarlo. El stop de antes sigue puesto; la próxima ronda lo revisa.`); process.exitCode = 1; return { ok: false, duda: 1 }; }
      const V = JSON.parse(antes); V.t = new Date().toISOString(); if (V.pm[c]) V.pm[c].manT = Date.now(); const volvio = await guarda0(V, op); return no("Hyperliquid no lo ha aceptado.", "Hyperliquid no lo ha aceptado" + (volvio ? "" : ". Ojo: tampoco he podido borrar el apunte, así que la próxima ronda lo volverá a intentar")); }
    // 3) y solo ahora se quita el viejo (solo los del bot; uno que hayas puesto tú en Hyperliquid no se toca)
    const mios = new Set(Array.isArray(S.misStops) ? S.misStops : []), viejos = L.filter((o) => mios.has(o.oid) && o.oid !== nuevo.oid); let quedan = viejos.length; if (viejos.length) { await exchange({ type: "cancel", cancels: viejos.map((o) => ({ a, o: o.oid })) }, PK).catch(() => null); await deps.espera(1500); try { const vivos = new Set((await ordC()).map((o) => o.oid)); quedan = viejos.filter((o) => vivos.has(o.oid)).length; for (const o of viejos) if (!vivos.has(o.oid)) mios.delete(o.oid); } catch (e) {} }
    mios.add(nuevo.oid); S.misStops = [...mios]; if (Array.isArray(S.pos)) for (const q of S.pos) if (q && q.c === c) q.man = m.man; if (!(await guarda0(S, op))) log("Mover stop: puesto, pero no he podido apuntar su número (lo hará la próxima ronda).");
    const g = lado * (trig / ent - 1), usd = tam * Math.abs(trig - ent), num = (x) => String(+x.toPrecision(5)).replace(".", ","), r = g < 0 ? `perderías unos ${D2(usd)} $` : g < 0.002 ? "saldrías más o menos a 0" : `ganarías unos ${D2(usd)} $`;
    log(`Mover stop: hecho y comprobado en Hyperliquid · stops viejos sin quitar ${quedan}.`); privado(`✋ ${c}: stop movido por ti de ${num(de)} a ${num(trig)}`);
    await aviso(O.modo === "metodo" ? `↩️ ${c}: el stop vuelve al del método, en ${num(trig)}. Si salta, ${r}.` : `✋ ${c}: stop movido a ${num(trig)}, como has pedido (estaba en ${num(de)}).\n\nSi salta, ${r}. ${+m.tr > 0 ? "El trailing sigue: solo lo moverá si mejora el tuyo." : ""}`);
    return { ok: true, px: trig, de, quedan }; } finally { await sueltaCerrojo(); } }
// #590 · H-04 · un stop que de verdad CUBRE la posición: Stop Market, solo cerrar, lado, tamaño completo (a la unidad de la cripto) y precio protector
export const stopCubre = (o, p, I, mid = 0) => !!(o && o.isTrigger === true && o.orderType === "Stop Market" && o.reduceOnly === true && o.side === (+p.szi > 0 ? "A" : "B") && Math.abs(+(o.sz ?? o.origSz) - Math.abs(+p.szi)) <= Math.pow(10, -(+(I && I.szd) || 0)) / 2 + 1e-12 && stopProtege(o, p, mid));
// #589 · M-02 · el precio de disparo PROTEGE: positivo, del lado bueno de la entrada (o del precio actual si un trailing ya protege ganancias) y no más lejos que el de emergencia (−25 %)
export const stopProtege = (o, p, mid = 0) => { const x = +o.triggerPx, tp = +p.entryPx || 0, lado = +p.szi > 0 ? 1 : -1;
  const techo = +mid > 0 ? (lado > 0 ? Math.max(tp, +mid) : Math.min(tp, +mid)) : tp;
  return x > 0 && tp > 0 && (lado > 0 ? x < techo && x >= tp * (1 - STOP_EMERG) * 0.999 : x > techo && x <= tp * (1 + STOP_EMERG) * 1.001); };
export async function revisaStops() { const yo = env("HL_WALLET").toLowerCase(); const st = await info({ type: "clearinghouseState", user: yo }), ab = posDe(st).map((x) => x.position).filter((p) => +p.szi !== 0), oo = ordDe(await info({ type: "frontendOpenOrders", user: yo })), mids = await info({ type: "allMids" }).catch(() => ({}));
  const stopBueno = (p) => (o) => o.coin === p.coin && o.isTrigger === true && o.orderType === "Stop Market" && o.reduceOnly === true && o.side === (+p.szi > 0 ? "A" : "B") && Math.abs(+(o.sz ?? o.origSz) - Math.abs(+p.szi)) <= Math.abs(+p.szi) * 0.001 + 1e-12 && stopProtege(o, p, +(mids && mids[p.coin]) || 0);   // #588 · N-13 · misma vara que la ronda (#589 · M-02: también el precio)
  const con = ab.filter((p) => oo.some(stopBueno(p))).length; log(`Revisión: ${ab.length} posiciones abiertas · ${con} con stop · ${oo.length} órdenes en total`);
  const trig = oo.filter((o) => o.isTrigger || /stop/i.test(o.orderType || "")); log(`Stops «solo cerrar» (reduceOnly): ${trig.filter((o) => o.reduceOnly === true).length} de ${trig.length} · campo presente en ${trig.filter((o) => "reduceOnly" in o).length} · tipo «Stop Market»: ${trig.filter((o) => o.isTrigger === true && o.orderType === "Stop Market").length}`);   // v466-v467
  // v458 · a qué distancia está cada stop (solo porcentajes, sin criptos ni importes)
  const dist = ab.map((p) => { const o = oo.find((z) => z.coin === p.coin && +z.triggerPx > 0); return o ? Math.round(Math.abs(+o.triggerPx / +p.entryPx - 1) * 1000) / 10 : null; }).filter((x) => x != null).sort((a, b) => a - b); log(`Distancia de los stops respecto a la entrada: ${dist.map((x) => "−" + x + " %").join(" · ") || "—"}`);
  try { await libs(); const pk = env("HL_AGENT_KEY"), mia = new ETH.Wallet(pk.startsWith("0x") ? pk : "0x" + pk).address.toLowerCase(), ag = await info({ type: "extraAgents", user: yo }), a = (ag || []).find((x) => String(x.address).toLowerCase() === mia); log(a ? `Clave del bot: válida ${Math.floor((+a.validUntil - Date.now()) / 864e5)} días más` : `Clave del bot: no aparece entre los agentes (${(ag || []).length} agentes)`); } catch (e) { log("Clave del bot: no se pudo consultar"); } }
if (process.argv[1] && process.argv[1].endsWith("hl-real.mjs")) (process.argv[2] === "firma" ? pruebaFirma() : process.argv[2] === "stops" ? revisaStops() : process.argv[2] === "cierra" ? cierraManual() : process.argv[2] === "stop" ? mueveStop() : process.argv[2] === "levanta" ? levantaVetos() : process.argv[2] === "revisa" ? revisaAhora() : process.argv[2] === "ajustes" ? guardaAjustes() : ronda().then(async (x) => { try { await prepara(); } catch (e) { log("Preparación de datos: no se ha podido hacer (la hora en punto los pide como siempre)."); } return x; })).catch(async (e) => { const t = String(e.message).split("\n")[0].replace(/0x[0-9a-fA-F]{40,}/g, "0x…").slice(0, 160); console.log("Error: " + t); if (process.argv[2] === "ajustes") await aviso("🚨 Hyperliquid: NO he podido guardar tus ajustes (" + t + "). Siguen los anteriores (y si el freno estaba echado, sigue echado). Vuelve a guardarlos desde la app en un momento."); else if (!["firma", "stops", "cierra", "stop"].includes(process.argv[2])) await aviso("🚨 Hyperliquid: la ronda de esta hora ha fallado (" + t + "). Lo vuelve a intentar en la siguiente; tus posiciones siguen con su stop de emergencia."); process.exit(1); });
export { datosVivos as _datosVivos };   // solo para las pruebas
export { metodo as metodoParaPruebas };   // #605 · solo para las pruebas (no cambia nada)
