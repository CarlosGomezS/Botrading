// v175 · pruebas de las decisiones de Memes con dinero real (sin red ni cartera)
import test from "node:test";
import assert from "node:assert/strict";
import { parseUpdates, procesa, autorizado, usuarioRaro } from "../runner/telegram.mjs";

test("Telegram: botones de Memes y /parar /seguir, solo desde tu chat", () => {
  const cb = (data, chat = "7") => ({ update_id: 1, callback_query: { id: "q", data, from: { id: +chat }, message: { chat: { id: +chat }, message_id: 3 } } });
  assert.equal(parseUpdates([cb("ma:m123")], "7").memes.accion, "aprobar");
  assert.equal(parseUpdates([cb("mx:m123")], "7").memes.accion, "no");
  assert.equal(parseUpdates([cb("ma:m123", "9")], "7").memes, null, "otro chat no manda");
  assert.equal(parseUpdates([{ update_id: 2, message: { chat: { id: 7 }, from: { id: 7 }, text: "/parar" } }], "7").memes.accion, "parar");
  assert.equal(parseUpdates([{ update_id: 2, message: { chat: { id: 7 }, from: { id: 7 }, text: "/seguir" } }], "7").memes.accion, "seguir");
});
test("v478 · Telegram: el botón «la he revisado: liberar» lanza la acción «liberar» con el identificador de ESA orden; desde otro chat, no", () => {
  const cb = (data, chat = "7") => ({ update_id: 1, callback_query: { id: "q", data, from: { id: +chat }, message: { chat: { id: +chat }, message_id: 3 } } });
  const r = parseUpdates([cb("lb:dabc123")], "7"); assert.equal(r.act.accion, "liberar"); assert.equal(r.act.plan, "dabc123");
  assert.equal(parseUpdates([cb("lb:dabc123", "9")], "7").act, null);
});

// ---------- v479 · H-14 y H-15: Telegram ----------
const cbx = (id, data, { chat = 7, from = 7 } = {}) => ({ update_id: id, callback_query: { id: "q" + id, data, from: { id: from }, message: { chat: { id: chat }, message_id: id } } });
// v1.0 · 🪙 CriptoBot: sin Trading 212, las órdenes de Telegram que quedan son las de cripto (ma/mx, /parar, /seguir)
const falso = (fallaEn = new Set()) => { const F = { lanzadas: [], offsets: [], msgs: [], n: 0 };
  F.deps = { CHAT: "7", USER: "", say: async (c, t) => { F.msgs.push(t); }, api: async (m, b) => { if (m === "getUpdates") F.offsets.push(b.offset); return true; },
    memesCtl: async (o) => { F.n++; if (fallaEn.has(F.n)) return false; F.lanzadas.push(o.accion + ":" + o.id); return true; }, bvCtl: async () => true };
  return F; };

test("v479 · H-14: varios botones pulsados seguidos se ejecutan TODOS y en orden; el mismo botón dos veces, una sola vez", async () => {
  const F = falso(); await procesa([cbx(12, "mx:b"), cbx(11, "ma:a"), cbx(13, "ma:a"), cbx(14, "mx:c")], F.deps);
  assert.deepEqual(F.lanzadas, ["aprobar:a", "no:b", "no:c"], "en el orden en que se pulsaron, sin repetir");
  assert.equal(Math.max(...F.offsets), 15, "todo marcado como leído");
});

test("v479 · H-14: si GitHub falla al guardar una, se para ahí SIN marcarla como leída (se reintenta en la siguiente vuelta) y no se pierde ninguna", async () => {
  const F = falso(new Set([2])), ups = [cbx(21, "ma:a"), cbx(22, "mx:b"), cbx(23, "mx:c")]; await procesa(ups, F.deps);
  assert.deepEqual(F.lanzadas, ["aprobar:a"]); assert.equal(Math.max(...F.offsets), 22, "solo la primera queda leída: la 22 y la 23 vuelven a llegar");
  const F2 = falso(); await procesa(ups.filter((u) => u.update_id >= 22), F2.deps); assert.deepEqual(F2.lanzadas, ["no:b", "no:c"]);
});

test("v479 · H-15: solo obedece a TU usuario: en un grupo, otro miembro no puede pulsar; con TELEGRAM_USER, solo esa persona", () => {
  assert.equal(parseUpdates([cbx(1, "lb:a", { chat: 7, from: 7 })], "7").items.length, 1, "chat privado: tú");
  assert.equal(parseUpdates([cbx(1, "lb:a", { chat: -100, from: 9 })], "-100").items.length, 0, "grupo sin TELEGRAM_USER: nadie");
  assert.equal(parseUpdates([cbx(1, "lb:a", { chat: -100, from: 9 })], "-100", "7").items.length, 0, "grupo: otro miembro, no");
  assert.equal(parseUpdates([cbx(1, "lb:a", { chat: -100, from: 7 })], "-100", "7").items.length, 1, "grupo: tú, sí");
  assert.equal(autorizado(undefined, "7"), false, "sin remitente, no");
  const msg = (t, from) => ({ update_id: 5, message: { chat: { id: -100 }, from: { id: from }, text: t } });
  assert.equal(parseUpdates([msg("/parar", 9)], "-100", "7").memes, null, "/parar de otro miembro: no"); assert.equal(parseUpdates([msg("/parar", 7)], "-100", "7").memes.accion, "parar");
});

test("v1.0 · TELEGRAM_USER tiene que ser un número: un @alias se detecta (y se avisa en el registro)", () => {
  assert.equal(usuarioRaro("@Carlos"), true); assert.equal(usuarioRaro("carlos"), true); assert.equal(usuarioRaro("123456789"), false); assert.equal(usuarioRaro(""), false);
  assert.equal(autorizado(123456789, 123456789, "@Carlos"), false, "con un @alias no se obedece a nadie (seguro)");
});
