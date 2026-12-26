// Recoge lo que pulsas en Telegram (/parar, /seguir y los botones de cripto). v1.0 · 🪙 CriptoBot: sin Trading 212.
// Lo ejecuta telegram.yml cada ~5 minutos. No necesita instalar nada (solo fetch de Node).
// Seguridad: solo se obedece a TU chat (TELEGRAM_CHAT). Los registros de GitHub son públicos: aquí no se escribe ningún dato.
const env = (k) => (process.env[k] || "").trim();
const TOK = env("TELEGRAM_TOKEN"), CHAT = env("TELEGRAM_CHAT"), USER = env("TELEGRAM_USER"), GH = env("GITHUB_TOKEN"), REPO = env("GITHUB_REPOSITORY");
const api = async (m, body) => {
  let last;
  for (const w of [0, 3000, 8000]) {   // los fallos de red suelen ser momentáneos
    if (w) await new Promise((ok) => setTimeout(ok, w));
    try {
      const r = await fetch(`https://api.telegram.org/bot${TOK}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      if (j.ok) return j.result;
      last = new Error(`Telegram ${m}: HTTP ${r.status}`); if (r.status < 500 && r.status !== 429) throw last;
    } catch (e) { last = e; if (/HTTP 4/.test(String(e.message)) && !/429/.test(String(e.message))) throw e; }
  }
  throw last;
};
const say = (chat, text) => api("sendMessage", { chat_id: chat, text, disable_web_page_preview: true }).catch(() => {});

// #612 · los bots antiguos de memes y de Bitvavo/OKX se han quitado: /parar solo para Hyperliquid (sus ramas de control ya no existen)
// v1.0 · G4-1.3 · /parar también PARA Hyperliquid (guarda «parado» con su flujo de ajustes, que además lo cierra todo ya). /seguir no lo reanuda solo:
//   Hyperliquid se reanuda desde la app (así un /seguir no rearma por sorpresa su freno).
// #619 · 🔐 el «parado» va CIFRADO con tu contraseña (REAL_VIEW_PASS), como los de la app: el flujo de ajustes ya no acepta nada en claro.
//   Sin la contraseña no se puede mandar: se responde que no se ha podido (nunca un «parado» que no lo es).
import { existsSync } from "node:fs";   /* #753 · faltaba: con un 404 de GitHub daba error y tardaba 9 s de más */
const CON_HL = new URL("./hl-real.mjs", import.meta.url);
export async function hlParar(o, F = fetch, pw = env("REAL_VIEW_PASS")) { if (o.accion !== "parar") return true;
  if (!pw) return false; const { encrypt } = await import("./real-cfg.mjs");
  for (let i = 0; i < 3; i++) { try { const cambio = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "ajustes", cambio: { estado: "parado" }, t: new Date().toISOString() }), pw)) });
    const r = await F(`https://api.github.com/repos/${REPO}/actions/workflows/hl-ctl.yml/dispatches`, { method: "POST", headers: { Authorization: "Bearer " + GH, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ ref: "main", inputs: { cambio } }) }); if (r.status === 204) return true; if (r.status === 404) return !existsSync(CON_HL);   /* #748 · si esta app SÍ lleva Hyperliquid, un 404 es que NO se ha parado (permiso o fallo de GitHub): nunca se dice «PARADO» */   /* esta copia de la app no tiene Hyperliquid: nada que parar */ } catch (e) {} await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
  return false; }
// v1.0 · G4-1.3 · la orden solo se da por hecha si se ha guardado en TODOS los sitios que toca (antes bastaba con uno: «PARADO» sin estarlo)
// #587 · auditoría #586 (M-05): solo opera Hyperliquid. «/parar» está hecho si Hyperliquid ha guardado «parado» (Bitvavo y memes ya no llevan dinero:
//   si su rama vieja falla, ya no da un falso «no se ha podido»). «/seguir» no toca Hyperliquid (se reanuda desde la app).
export const todoGuardado = (accion, ok0, okBv, okHl) => (accion === "parar" ? !!okHl : ok0);

// v479 · 🔐 solo obedece a TU usuario: el botón tiene que venir de tu chat Y pulsarlo tu cuenta de Telegram (TELEGRAM_USER; en un chat privado
//   tu número de chat ES tu usuario, así que no hace falta configurarlo). En un grupo sin TELEGRAM_USER no se obedece a nadie.
//   TELEGRAM_USER tiene que ser tu NÚMERO de usuario (no tu @alias): con un @alias no obedecería a nadie (seguro, pero los botones no harían nada).
export const usuarioRaro = (user = "") => !!String(user || "").trim() && !/^\d+$/.test(String(user).trim());
export const autorizado = (fromId, chat, user = "") => { const f = String(fromId || ""); if (!f) return false; if (user) return f === String(user); return Number(chat) > 0 && f === String(chat); };
if (usuarioRaro(USER)) console.log("⚠️ TELEGRAM_USER no es un número de usuario de Telegram (¿has puesto tu @alias?): así no se obedece ningún botón. Pon tu número o bórralo si es un chat privado.");
// v479 · 📬 devuelve TODAS las órdenes en el orden en que se pulsaron (items), no solo la última; act/memes (la última) se mantienen por compatibilidad
export function parseUpdates(ups, chat, user = "") {
  let act = null, last = 0, memes = null; const replies = [], answers = [], items = [];
  for (const u of [...(ups || [])].sort((a, b) => (a.update_id || 0) - (b.update_id || 0))) {
    last = Math.max(last, u.update_id || 0);
    if (u.callback_query) {
      const q = u.callback_query, cid = String((q.message && q.message.chat && q.message.chat.id) || (q.from && q.from.id) || "");
      if (!chat || cid !== chat || !autorizado(q.from && q.from.id, chat, user)) { answers.push([q.id, "No autorizado."]); continue; }
      const mm = String(q.data || "").match(/^(ma|mx):([A-Za-z0-9_-]{1,40})$/);   // v175 · memes con dinero real: aprobar / todavía no
      if (mm) { memes = { accion: mm[1] === "ma" ? "aprobar" : "no", id: mm[2], msg: q.message ? { chat: cid, id: q.message.message_id } : null }; items.push({ id: u.update_id, memes, clave: q.data }); answers.push([q.id, mm[1] === "ma" ? "✅ Recibido: empiezo con dinero real" : "Vale, sigue en ficticio"]); continue; }
      const m = String(q.data || "").match(/^(ap|re|mc|mr|lb):([A-Za-z0-9_-]{1,40})$/);   // v478 · lb = «la he revisado: liberar» una orden de Trading 212 sin aclarar
      if (!m) { answers.push([q.id, "Botón no válido."]); continue; }
      act = { accion: { ap: "aprobar", re: "rechazar", mc: "metodo-si", mr: "metodo-no", lb: "liberar" }[m[1]], plan: m[2], msg: q.message ? { chat: cid, id: q.message.message_id } : null }; items.push({ id: u.update_id, act, clave: q.data });
      answers.push([q.id, { ap: "✅ Recibido: lo apruebo en unos minutos", re: "❌ Recibido: lo rechazo", mc: "✅ Recibido: cambio el método en unos minutos", mr: "❌ Recibido: sigues con tu método", lb: "🔓 Recibido: la libero en unos minutos" }[m[1]]]);
    } else if (u.message && u.message.chat) {
      const cid = String(u.message.chat.id), t = String(u.message.text || "").trim();
      if (!chat) replies.push([cid, `Hola 👋 Tu número de chat es:\n\n${cid}\n\nCópialo en la web: ⚙️ Ajustes → Claves → «Telegram: tu número de chat» (TELEGRAM_CHAT) y guarda. A partir de entonces te avisaré aquí de todo lo que haga CriptoBot.`]);
      else if (/^\/(id|chat|numero|número)\b/i.test(t)) replies.push([cid, `Tu número de chat es:\n\n${cid}\n\nCópialo en la web: ⚙️ Ajustes → «📤 Telegram en este dispositivo».`]);
      else if (cid === chat && /^\/(parar|stop|seguir|reanudar)\b/i.test(t) && !autorizado(u.message.from && u.message.from.id, chat, user)) replies.push([cid, "No autorizado."]);
      else if (cid === chat && /^\/(parar|stop)\b/i.test(t)) { memes = { accion: "parar" }; items.push({ id: u.update_id, memes, clave: "parar:" + u.update_id }); }
      else if (cid === chat && /^\/(seguir|reanudar)\b/i.test(t)) { memes = { accion: "seguir" }; items.push({ id: u.update_id, memes, clave: "seguir:" + u.update_id }); }
      else if (cid === chat && /^\/(start|ayuda|help)/i.test(t)) replies.push([cid, "Estoy conectado ✔\n\nTe aviso aquí de todo lo que hace CriptoBot con tu dinero real (Bitvavo, OKX e Hyperliquid). /parar lo para todo; /seguir lo reanuda."]);
    }
  }
  return { act, last, replies, answers, memes, items };
}

export async function procesa(ups, { api, say, CHAT, USER, parar = hlParar }) {
  // v479 · 📬 cada pulsación se procesa EN ORDEN y se marca como leída justo después (si el proceso se corta, las que faltan se procesan en la siguiente
  //   vuelta: no se pierde ninguna). Una pulsación repetida (mismo botón dos veces) se ejecuta una sola vez. Si GitHub falla al lanzar una, se para ahí
  //   y se reintenta en la siguiente vuelta (las acciones de la cartera real son idempotentes: repetir una ya hecha no hace nada).
  const { last, replies, answers, items } = parseUpdates(ups, CHAT, USER);
  for (const [id, text] of answers) await api("answerCallbackQuery", { callback_query_id: id, text }).catch(() => {});
  for (const [cid, text] of replies) await say(cid, text);
  const hechas = new Set(); let corte = null;
  for (const it of items) {
    if (hechas.has(it.clave)) { await api("getUpdates", { offset: it.id + 1, timeout: 0 }).catch(() => {}); continue; }
    if (it.memes) { const memes = it.memes;
      if (memes.msg) await api("editMessageReplyMarkup", { chat_id: memes.msg.chat, message_id: memes.msg.id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
      const okHl = await parar(memes).catch(() => false), ok = todoGuardado(memes.accion, true, true, okHl);
      if (!ok) { corte = it; await say(CHAT, "✖ No pude guardar la orden de Cripto en GitHub. Lo reintento en unos minutos."); break; }
      await say(CHAT, { aprobar: "ℹ️ Ese botón era del bot antiguo de Cripto, que ya no está: no hago nada.", no: "ℹ️ Ese botón era del bot antiguo de Cripto, que ya no está: no hago nada.", parar: "🛑 Hyperliquid PARADO: cierra lo que tenga abierto y no abre más. Para volver, reanúdalo desde la app (💧 Hyperliquid → Activo).", seguir: "▶️ Hyperliquid se reanuda desde la app (💧 Hyperliquid → Activo)." }[memes.accion]);
      console.log("Orden de Memes procesada"); }
    if (it.act) { const act = it.act;   // v1.0 · 🪙 CriptoBot: Trading 212 ya no está en la app; un botón antiguo de su cartera solo se contesta (nunca bloquea los demás)
      if (act.msg) await api("editMessageReplyMarkup", { chat_id: act.msg.chat, message_id: act.msg.id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
      await say(CHAT, "ℹ️ Ese botón era de Trading 212, que ya no está en CriptoBot: no hago nada."); console.log("Botón antiguo de Trading 212: ignorado"); }
    hechas.add(it.clave); await api("getUpdates", { offset: it.id + 1, timeout: 0 }).catch(() => {});   // marcada como hecha
  }
  if (!corte) await api("getUpdates", { offset: last + 1, timeout: 0 }).catch(() => {});   // el resto (mensajes sin orden) también como leídos
  if (!items.length) console.log("Mensajes de Telegram procesados: " + ups.length);
  return { items: items.length };
}

// v1.0 · G4-3 · 🔐 CANDADO: tres flujos leen Telegram (el suyo, el pulso de la cartera y el laboratorio). Para que nunca lo hagan dos a la vez
//   (pulsaciones procesadas dos veces), el que lee crea una etiqueta «tg-lock-…» (solo uno puede crearla) y la borra al terminar.
export async function tgCandado(F = fetch, ahora = new Date()) { if (!GH || !REPO) return { ok: true, sin: 1 };
  const H = { Authorization: "Bearer " + GH, Accept: "application/vnd.github+json", "Content-Type": "application/json" }, k = ahora.toISOString().replace(/\D/g, "").slice(0, 10) + String(Math.floor(ahora.getUTCMinutes() / 3)).padStart(2, "0");
  try { let sha = env("GITHUB_SHA"); if (!/^[0-9a-f]{40}$/.test(sha)) { const r0 = await F(`https://api.github.com/repos/${REPO}/git/ref/heads/main`, { headers: H, signal: AbortSignal.timeout(15000) }); sha = r0.ok ? (await r0.json()).object.sha : ""; }
    if (!sha) return { ok: true, sin: 1 };
    // #712 · los candados van por bloques de 3 min: si el del bloque ANTERIOR sigue puesto, hay otro leyendo ahora mismo (pasaba justo en el cambio de bloque)
    { const p = new Date(ahora.getTime() - 3 * 60e3), kp = p.toISOString().replace(/\D/g, "").slice(0, 10) + String(Math.floor(p.getUTCMinutes() / 3)).padStart(2, "0"); const rp = await F(`https://api.github.com/repos/${REPO}/git/ref/tags/tg-lock-${kp}`, { headers: H, signal: AbortSignal.timeout(15000) }).catch(() => null); if (rp && rp.status === 200) return { ok: false, ocupado: 1 }; }
    const r = await F(`https://api.github.com/repos/${REPO}/git/refs`, { method: "POST", headers: H, body: JSON.stringify({ ref: `refs/tags/tg-lock-${k}`, sha }), signal: AbortSignal.timeout(15000) });
    if (r.status === 422) return { ok: false, ocupado: 1 };
    const suelta = async () => { try { await F(`https://api.github.com/repos/${REPO}/git/refs/tags/tg-lock-${k}`, { method: "DELETE", headers: H, signal: AbortSignal.timeout(15000) }); } catch (e) {} };
    // v1.0 · G6-M3 · de paso, se borran los candados de más de un día (de procesos que murieron antes de soltarlo)
    try { const lr = await F(`https://api.github.com/repos/${REPO}/git/matching-refs/tags/tg-lock-`, { headers: H, signal: AbortSignal.timeout(15000) }); const L = lr.ok ? await lr.json() : [];
      const viejo = ahora.getTime() - 864e5; for (const x of (Array.isArray(L) ? L : []).slice(0, 50)) { const m = String(x.ref || "").match(/tg-lock-(\d{4})(\d{2})(\d{2})(\d{2})/); if (m && Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]) < viejo) await F(`https://api.github.com/repos/${REPO}/git/${x.ref}`, { method: "DELETE", headers: H, signal: AbortSignal.timeout(15000) }).catch(() => {}); } } catch (e) {}
    return { ok: true, suelta }; } catch (e) { return { ok: true, sin: 1 }; } }   // si GitHub no responde, se lee igual (lo de siempre): mejor eso que no leer /parar
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  (async () => {
    if (!TOK) { console.log("Telegram sin configurar (falta TELEGRAM_TOKEN): no hago nada."); return; }
    const cand = await tgCandado(); if (!cand.ok) { console.log("Otro proceso está leyendo Telegram ahora mismo: no hago nada."); return; }
    try { const ups = await api("getUpdates", { timeout: 0, allowed_updates: ["message", "callback_query"] });
      if (!ups.length) { console.log("Sin novedades en Telegram."); return; }
      await procesa(ups, { api, say, CHAT, USER }); } finally { if (cand.suelta) await cand.suelta(); }
  })().catch((e) => { console.log("Error con Telegram: " + String(e.message).slice(0, 120)); process.exit(1); });
}
