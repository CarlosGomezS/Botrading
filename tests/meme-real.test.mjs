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
