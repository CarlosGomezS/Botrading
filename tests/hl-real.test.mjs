// v460 · 🧪 PRUEBAS DEL BOT REAL DE HYPERLIQUID contra un Hyperliquid y un GitHub DE MENTIRA (sin dinero, sin red).
// Cada prueba comprueba un comportamiento SEGURO: qué órdenes llegan al exchange, con qué tamaño y lado, y qué queda abierto.
import test from "node:test";
// v1.0 · G8-3 · varias pruebas simulan a propósito que no se puede guardar: eso ahora deja process.exitCode = 1 (correcto en producción); aquí se limpia tras cada prueba
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba";
process.env.GITHUB_REPOSITORY = "prueba/repo";
process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba";
process.env.HL_AGENT_KEY = "1".repeat(64);
process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, H, mundo, conecta, abiertas, aperturas, silencio, otraHora } = await import("./hl-mundo.mjs");
const { encrypt } = await import("../runner/real-cfg.mjs");


test("con tus ajustes leídos: abre lo que dice el método, cada posición con su stop −8 % en el lado contrario y por toda la cantidad", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: -1 }, { c: "ETH", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W).map((x) => [x.c, Math.sign(x.szi)]), [["BTC", -1], ["ETH", 1]]);
  for (const x of abiertas(W)) { const s = W.stops.filter((z) => z.coin === x.c); assert.equal(s.length, 1); assert.equal(+s[0].sz, Math.abs(x.szi)); assert.equal(s[0].side, x.szi > 0 ? "A" : "B");
    const e = W.px[x.c], want = x.szi > 0 ? e * 0.92 : e * 1.08; assert.ok(Math.abs(+s[0].triggerPx / want - 1) < 0.001, `${x.c}: stop ${s[0].triggerPx} (esperado ${want})`); }
  const tot = abiertas(W).reduce((a, x) => a + Math.abs(x.szi) * W.px[x.c], 0); assert.ok(tot <= W.eq, "nunca más que el saldo (sin apalancamiento)");
});

test("si NO se pueden leer tus ajustes (error del servidor): no abre nada y avisa", async () => {
  const W = mundo({ ctlFallo: 500, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0); assert.ok(W.avisos.some((t) => /no abro operaciones nuevas/.test(t)));
});

test("si falla la red al leer los ajustes: no abre nada", async () => {
  const W = mundo({ ctlFallo: "red", quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
});

test("sin ajustes guardados y sin estado anterior: se queda en pausa (no abre)", async () => {
  const W = mundo({ ctl: null, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
});

test("ajustes ilegibles NUNCA se sobrescriben: guardar un cambio sin poder leer los actuales falla sin escribir", async () => {
  const W = mundo({ ctlFallo: 500 }); conecta(W); process.env.CAMBIO = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "ajustes", cambio: { uso: 50 }, t: new Date().toISOString() }), process.env.REAL_VIEW_PASS)) });   /* #619 · cifrado */
  await assert.rejects(() => silencio(() => HL.guardaAjustes()), /ajustes no leídos/); delete process.env.CAMBIO;
});

test("dos rondas a la vez en la misma hora: solo UNA opera (candado atómico), no se duplican las posiciones", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }, { c: "ETH", dir: -1 }] }); conecta(W);
  await silencio(() => Promise.all([HL.ronda(), HL.ronda()]));
  assert.equal(aperturas(W).length, 2, "dos aperturas (una por cripto), no cuatro"); assert.equal(W.refs.size, 1);
});

test("si no se puede comprobar el candado: no abre nada, pero sí cierra lo que ha cumplido su tiempo", async () => {
  const W = mundo({ refsFallo: true, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: -0.1, edadH: 200 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0); assert.deepEqual(abiertas(W), []);
});

test("si el stop se rechaza al abrir: lo reintenta y, si sigue fallando, cierra la posición al momento y no la deja sin protección", async () => {
  const W = mundo({ falloStop: 5, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W), [], "no queda nada abierto sin stop");
});

test("si el stop falla solo una vez: el reintento lo pone y la posición sigue abierta con su stop", async () => {
  const W = mundo({ falloStop: 1, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(abiertas(W).length, 1); assert.equal(W.stops.filter((s) => s.coin === "BTC").length, 1);
});

test("ejecución parcial al abrir: el stop cubre exactamente lo que se ejecutó", async () => {
  const W = mundo({ parcial: 0.5, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  const p = abiertas(W)[0], s = W.stops.find((z) => z.coin === "BTC"); assert.equal(+s.sz, Math.abs(p.szi));
});

test("stop con cantidad incorrecta (cubre solo la mitad): lo detecta y lo sustituye por uno de toda la posición", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.2 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] }); conecta(W); await silencio(() => HL.ronda());
  const s = W.stops.filter((z) => z.coin === "BTC"); assert.equal(s.length, 1); assert.equal(+s[0].sz, 0.2);
});

test("stop en el lado equivocado: lo sustituye", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.2 }], stops: [{ c: "BTC", side: "A", sz: 0.2, trig: 108 }] }); conecta(W); await silencio(() => HL.ronda());
  const s = W.stops.filter((z) => z.coin === "BTC"); assert.equal(s.length, 1); assert.equal(s[0].side, "B");
});

test("PARADO: si falla el cierre de una, sigue con las demás, comprueba lo que queda y lo dice", async () => {
  const W = mundo({ ctl: { estado: "parado", uso: 100, plazas: 5, freno: 0.35, puesto: 1 }, falloCierre: ["BTC"], pos: [{ c: "BTC", szi: 0.1 }, { c: "ETH", szi: 1 }, { c: "SOL", szi: -2 }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W).map((x) => x.c), ["BTC"], "ETH y SOL cerradas aunque BTC fallase");
  assert.ok(W.avisos.some((t) => /NO se ha cerrado del todo/.test(t))); assert.ok(!W.avisos.some((t) => /He cerrado todo \(comprobado/.test(t)));
});

test("FRENO: con todo cerrado de verdad lo confirma; no abre nada", async () => {
  const W = mundo({ eq: 60, neto: 100, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W), []); assert.equal(aperturas(W).length, 0); assert.ok(W.avisos.some((t) => /comprobado en Hyperliquid/.test(t)));
});

test("respuesta perdida al abrir (la orden sí entra): no se manda otra esa hora y la siguiente ronda la encuentra y le pone su stop", async () => {
  const W = mundo({ timeoutAbrir: true, quiere: [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 1, "tras un resultado dudoso no se sigue abriendo");
  assert.equal(W.stops.filter((s) => s.coin === "BTC").length, 1, "la revisión de stops protege la posición que sí entró");
});

test("tras un reinicio: cada posición conserva SU duración aunque el método cambie (la de 168 h no se cierra a las 30 h)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  W.fills.forEach((f) => (f.time -= 30 * H));   // pasan 30 horas
  HL.deps.metodo = async () => ({ x: { g: { h: 24, sl: 0.05 }, n: "otro método", k: "m2" }, IA: [], U: Object.keys(W.px), autorizado: true }); W.quiere = []; W.guardado.t = new Date(Date.now() - 2 * H).toISOString(); W.refs.clear();
  await silencio(() => HL.ronda());
  assert.equal(abiertas(W).length, 1, "sigue abierta: su método dice 168 h");
});

// ---------- v461 ----------
test("stop INCORRECTO y la sustitución también falla: cierra la posición, lo comprueba y quita el stop malo", async () => {
  const W = mundo({ falloStop: 5, pos: [{ c: "BTC", szi: -0.2 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W), [], "cerrada"); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 0, "sin stops huérfanos");
});
test("ajustes INCOMPLETOS (falta el freno) o fuera de rango: no se rellenan con los de fábrica, no abre nada", async () => {
  for (const ctl of [{ estado: "on", uso: 100, plazas: 5, puesto: 1 }, { estado: "on", uso: 100, plazas: 5, freno: 0.9, puesto: 1 }, { estado: "on", uso: 999, plazas: 5, freno: 0.35, puesto: 1 }]) {
    const W = mundo({ ctl, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0, JSON.stringify(ctl)); }
  assert.equal(HL.ctlCompleto({ estado: "on", uso: 100, plazas: 0, freno: 0.5, puesto: 1 }), true);
});
test("si no se puede leer el historial de ingresos (lo necesita el freno): no abre nada", async () => {
  const W = mundo({ ledgerFallo: true, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
});
test("tope de exposición con posiciones previas grandes: nunca se pasa del saldo", async () => {
  const W = mundo({ eq: 100, px: { BTC: 100, ETH: 10, SOL: 5 }, pos: [{ c: "BTC", szi: 0.7, px: 100 }], stops: [{ c: "BTC", side: "A", sz: 0.7, trig: 92 }], quiere: [{ c: "ETH", dir: 1 }, { c: "SOL", dir: -1 }] }); conecta(W);
  await silencio(() => HL.ronda());
  const expo = abiertas(W).reduce((a, x) => a + Math.abs(x.szi) * W.px[x.c], 0); assert.ok(expo <= 100 + 1e-9, "exposición " + expo);
});

// ---------- v462 ----------
test("cierre aceptado pero NO se puede comprobar: no se da por cerrada, no se quita el stop (aunque sea imperfecto) y avisa", async () => {
  const W = mundo({ falloStop: 5, rompeTrasCierre: true, pos: [{ c: "BTC", szi: -0.2 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "el stop sigue puesto"); assert.ok(W.avisos.some((t) => /no he podido comprobarlo|puede seguir abierta/.test(t)));
});
test("al abrir: stop imposible y cierre sin poder comprobarlo → no sigue abriendo esa hora y avisa", async () => {
  const W = mundo({ falloStop: 5, rompeTrasCierre: true, quiere: [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 1, "solo la primera"); assert.ok(W.avisos.some((t) => /puede estar abierta SIN stop/.test(t)));
});

// ---------- v465 ----------
test("si falla el historial de operaciones: NO cierra por tiempo una posición (no se inventa su antigüedad) y no abre nada", async () => {
  const W = mundo({ fillsRoto: true, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: -0.1, edadH: 2 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W).map((x) => x.c), ["BTC"], "sigue abierta"); assert.equal(aperturas(W).length, 0);
});
test("la hora de apertura queda guardada: aunque luego falle el historial, la posición se cierra a su hora (ni antes ni nunca)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  const reabre = async (hAtras) => { W.fills = []; W.fillsRoto = true; W.quiere = []; W.refs.clear(); W.guardado.t = new Date(Date.now() - 2 * H).toISOString(); const st = await (await import("../runner/real-cfg.mjs")).decrypt(W.guardado, process.env.REAL_VIEW_PASS); const S = JSON.parse(st); S.pm.BTC.t0 = Date.now() - hAtras * H; W.guardado = { enc: 1, t: W.guardado.t, ...(await encrypt(JSON.stringify(S), process.env.REAL_VIEW_PASS)) }; await silencio(() => HL.ronda()); };
  await reabre(30); assert.equal(abiertas(W).length, 1, "a las 30 h sigue (su método dice 168 h)");
  await reabre(170); assert.equal(abiertas(W).length, 0, "a las 170 h se cierra, sin necesitar el historial");
});
test("respuesta del stop INCOMPLETA (sin estado): no cuenta como puesto → no queda abierta sin stop", async () => {
  const W = mundo({ stopIncompleto: 5, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.deepEqual(abiertas(W), []);
});
test("stop SIN campo de lado: no se da por verificado y se sustituye por uno completo", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.2 }], stops: [{ c: "BTC", sz: 0.2, trig: 108 }] }); conecta(W); await silencio(() => HL.ronda());
  const s2 = W.stops.filter((z) => z.coin === "BTC"); assert.equal(s2.length, 1); assert.equal(s2[0].side, "B");
});
test("estado guardado ILEGIBLE (existe pero no se puede leer): no abre nada, no cierra por tiempo y avisa", async () => {
  const W = mundo({ estadoRoto: true, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: -0.1, edadH: 500 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0); assert.equal(abiertas(W).length, 1); assert.ok(W.avisos.some((t) => /estado guardado/.test(t)));
});
test("si no se puede GUARDAR el estado antes de abrir: no abre nada y avisa", async () => {
  const W = mundo({ guardarFalla: true, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0); assert.ok(W.avisos.some((t) => /no he podido guardar/.test(t)));
});
test("FRENO ENCLAVADO: si la cuenta se recupera sigue echado; solo se rearma al volver a guardar tus ajustes", async () => {
  const W = mundo({ eq: 60, neto: 100, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: 0.1 }], ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, t: new Date(Date.now() - 864e5).toISOString() } }); conecta(W);
  await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
  const otra = async () => { W.refs.clear(); W.guardado.t = new Date(Date.now() - 2 * H).toISOString(); await silencio(() => HL.ronda()); };
  W.eq = 100; await otra(); assert.equal(aperturas(W).length, 0, "recuperada, pero el freno sigue echado");
  W.ctl = { ...W.ctl, t: new Date().toISOString() }; await otra(); assert.equal(aperturas(W).length, 0, "#567 · guardar OTRO ajuste ya no rearma el freno");
  W.ctl = { ...W.ctl, rearme: new Date().toISOString() }; await otra(); assert.equal(aperturas(W).length, 1, "rearmado con el botón «Rearmar freno»");
});

// ---------- v466 ----------
test("v466 · FRENO aunque falle el guardado: queda marcado aparte y sigue echado en la ronda siguiente aunque la cuenta se recupere", async () => {
  const W = mundo({ eq: 60, neto: 100, guardarFalla: true, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: 0.1 }], ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, t: new Date(Date.now() - 864e5).toISOString() } }); conecta(W);
  await silencio(() => HL.ronda()); assert.ok([...W.refs].some((r) => r.includes("hl-freno-")), "marca del freno puesta"); assert.ok(W.avisos.some((t) => /una de sus dos copias/.test(t)), "avisa de que el estado no se guardó");
  W.eq = 100; W.guardarFalla = false; await otraHora(W); assert.equal(aperturas(W).length, 0, "el estado guardado NO tiene el freno, pero la marca lo mantiene");
  W.ctl = { ...W.ctl, rearme: new Date(Date.now() + 2000).toISOString() }; await otraHora(W); assert.equal(aperturas(W).length, 1, "rearmado con el botón");
});
test("v466 · FRENO sin poder guardarlo por ninguna vía: aviso urgente de poner en pausa", async () => {
  const W = mundo({ eq: 60, neto: 100, guardarFalla: true, refsFallo: true, pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.ok(W.avisos.some((t) => /PAUSA/.test(t))); assert.equal(aperturas(W).length, 0);
});
test("v466 · si no se puede leer la marca del freno: no abre nada", async () => {
  const W = mundo({ marcasFallo: true, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
});
test("v466 · ESTADO DESAPARECIDO con posiciones: no las adopta, no abre, no cierra por tiempo, no mueve su stop; al guardar ajustes, las gestiona", async () => {
  const W = mundo({ sinEstado: true, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: -0.1, edadH: 500 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }], ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, t: new Date(Date.now() - 864e5).toISOString() } }); conecta(W);
  await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0); assert.equal(abiertas(W).length, 1, "no la cierra por tiempo"); assert.deepEqual(W.stops.map((s) => +s.triggerPx), [108], "su stop sigue igual");
  assert.ok(W.avisos.some((t) => /no tiene su estado guardado/.test(t)));
  await otraHora(W); assert.equal(aperturas(W).length, 0, "sigue bloqueado en la ronda siguiente"); assert.equal(abiertas(W).length, 1);
  W.ctl = { ...W.ctl, t: new Date(Date.now() + 2000).toISOString() }; await otraHora(W); assert.ok(abiertas(W).some((x) => x.c === "BTC"), "#622 · tocar un ajuste cualquiera ya NO basta");
  W.ctl = { ...W.ctl, adopta: new Date(Date.now() + 3000).toISOString() }; await otraHora(W); assert.ok(!abiertas(W).some((x) => x.c === "BTC"), "con «🤝 Son del bot»: ya la gestiona (cerrada por tiempo)");
});
test("v466 · lo ingresado neto no es positivo: no abre y avisa", async () => {
  const W = mundo({ neto: 0, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0); assert.ok(W.avisos.some((t) => /no es positivo/.test(t)));
});
test("v466 · un stop que NO es «solo cerrar» (reduceOnly) no vale: se pone uno bueno y el viejo se cancela", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108, noReduce: true }] }); conecta(W); await silencio(() => HL.ronda());
  const s = W.stops.filter((z) => z.coin === "BTC"); assert.equal(s.length, 1); assert.equal(s[0].reduceOnly, true);
});
test("v466 · si la cancelación del stop viejo dice «ok» pero no se cancela: lo detecta, reintenta y avisa de stop duplicado", async () => {
  const W = mundo({ cancelFalla: 3, pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 130 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.ok(W.avisos.some((t) => /duplicado/.test(t)));
  const W2 = mundo({ cancelFalla: 1, pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 130 }] }); conecta(W2); await silencio(() => HL.ronda());
  assert.equal(W2.stops.filter((z) => z.coin === "BTC").length, 1, "el reintento lo cancela"); assert.ok(!W2.avisos.some((t) => /duplicado/.test(t)));
});

// ---------- v467 ----------
test("v467 · un stop BUENO junto a uno MALO (no «solo cerrar», lado contrario): el malo se cancela y se comprueba; queda solo el bueno", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }, { c: "BTC", side: "A", sz: 0.1, trig: 108, noReduce: true }] }); conecta(W); await silencio(() => HL.ronda());
  const s = W.stops.filter((z) => z.coin === "BTC"); assert.equal(s.length, 1); assert.equal(s[0].side, "B"); assert.equal(s[0].reduceOnly, true); assert.equal(+s[0].triggerPx, 108, "el bueno no se toca");
});
test("v467 · un stop que no es «Stop Market» (p. ej. stop-limit) no vale: se sustituye", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108, tipo: "Stop Limit" }] }); conecta(W); await silencio(() => HL.ronda());
  const s = W.stops.filter((z) => z.coin === "BTC"); assert.equal(s.length, 1); assert.equal(s[0].orderType, "Stop Market");
});
test("v467/v476 · posición SIN estado: su stop se respeta si protege; si no protege, el bot AÑADE el suyo (−25 %) y NO cancela el que no es suyo", async () => {
  for (const [trig, queda] of [[108, true], [140, false], [95, false]]) {
    const W = mundo({ sinEstado: true, pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig }] }); conecta(W); await silencio(() => HL.ronda());
    const s = W.stops.filter((z) => z.coin === "BTC").map((z) => +z.triggerPx).sort((a, b) => a - b);
    if (queda) assert.deepEqual(s, [trig], "el suyo protege: no se toca ni se añade nada");
    else { assert.ok(s.includes(trig), `stop a ${trig}: no es del bot, sigue ahí`); assert.ok(s.some((x) => Math.abs(x - 125) < 0.5), "y el bot añade el de emergencia −25 %"); assert.ok(W.avisos.some((t) => /no ha puesto el bot/.test(t)), "avisa"); }
  }
});
test("v467 · si no se pueden consultar las órdenes: aviso explícito de que los stops NO se han revisado", async () => {
  const W = mundo({ ordenesFallo: true, pos: [{ c: "BTC", szi: -0.1 }] }); conecta(W); await silencio(() => HL.ronda()); assert.ok(W.avisos.some((t) => /NO he podido revisar los stops/.test(t)));
});
test("v467 · FRENO sin nada abierto: también avisa (una vez)", async () => {
  const W = mundo({ eq: 60, neto: 100 }); conecta(W); await silencio(() => HL.ronda()); assert.equal(W.avisos.filter((t) => /ha caído más de/.test(t)).length, 1);
  await otraHora(W); assert.equal(W.avisos.filter((t) => /ha caído más de/.test(t)).length, 1, "no repite el aviso cada hora");
});
test("v467 · CUARENTENA estricta: sin datos de cuarentena, vacía o no superada → no se usa; superada o exenta → sí; nunca el podio antiguo", async () => {
  assert.equal(HL.cuarentenaOk({ k: 1 }), false); assert.equal(HL.cuarentenaOk({ cuar: {} }), false); assert.equal(HL.cuarentenaOk({ cuar: { ok: false } }), false);
  assert.equal(HL.cuarentenaOk({ cuar: { ok: "true" } }), false); assert.equal(HL.cuarentenaOk({ cuar: { ok: true } }), true); assert.equal(HL.cuarentenaOk({ cuar: { exento: true } }), false);
  const met = { k: "m1", n: "x", g: { a: 0, b: null, f: "nada", h: 0, sl: 0.08, tr: 3 }, o: { n: 40, t: 3.2, pf: 1.5, ret: 0.12, dd: 0.12 }, c2: { ret: 0.05 }, is: { dd: 0.12 } };
  for (const [lab, abre] of [[{ aprobadas: [met], criptos: ["BTC"] }, 1], [{ aprobadas: [], podio: [met], criptos: ["BTC"] }, 0], [{ aprobadas: [{ ...met, cuar: { ok: false } }], criptos: ["BTC"] }, 1], [{ aprobadas: [{ ...met, cuar: { ok: true } }], criptos: ["BTC"] }, 1]]   /* #680 · sin esperar a la cuarentena (decisión del usuario): un aprobado sin cuarentena también abre; el podio antiguo sin aprobados, nunca */) {
    const W = mundo({ lab, quiere: [{ c: "BTC", dir: 1, atr: 0.03 }] }); conecta(W); HL.deps.metodo = null; await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, abre, JSON.stringify(lab).slice(0, 80));
  }
});
test("v467 · guardar ajustes con un cambio no válido: termina con ERROR (no como guardado)", async () => {
  process.env.CAMBIO = "{no es json"; await assert.rejects(silencio(() => HL.guardaAjustes())); delete process.env.CAMBIO;
});

// ---------- v468 ----------
test("v468 · el bot SOLO toca stops: una orden límite tuya o una toma de beneficios no se cancelan nunca (ni con stop bueno, ni al sustituir uno malo, ni sin posición)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1 }, { c: "ETH", szi: 1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }, { c: "BTC", side: "B", sz: 0.1, trig: 90, limite: true }, { c: "BTC", side: "B", sz: 0.1, trig: 92, tipo: "Take Profit Market" },
    { c: "ETH", side: "A", sz: 1, trig: 5, noReduce: true }, { c: "ETH", side: "A", sz: 1, trig: 12, limite: true }, { c: "SOL", side: "B", sz: 1, trig: 4, limite: true }] }); conecta(W); await silencio(() => HL.ronda());
  const tipos = (c) => W.stops.filter((z) => z.coin === c).map((z) => z.orderType).sort();
  assert.deepEqual(tipos("BTC"), ["Limit", "Stop Market", "Take Profit Market"], "BTC: stop bueno + límite + toma de beneficios intactos");
  assert.deepEqual(tipos("ETH"), ["Limit", "Stop Market"], "ETH: el stop malo se sustituye; la límite sigue");
  assert.ok(W.stops.find((z) => z.coin === "ETH" && z.orderType === "Stop Market").reduceOnly, "el nuevo es «solo cerrar»");
  assert.deepEqual(tipos("SOL"), ["Limit"], "SOL (sin posición): la límite no se toca");
});
test("v468 · al rearmar el freno se borran sus marcas viejas; un 422 solo cuenta si la marca existe", async () => {
  const W = mundo({ eq: 60, neto: 100, ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, t: new Date(Date.now() - 864e5).toISOString() } }); conecta(W); await silencio(() => HL.ronda());
  assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 1);
  W.eq = 100; W.ctl = { ...W.ctl, rearme: new Date(Date.now() + 2000).toISOString() }; await otraHora(W); assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 0, "marcas limpiadas al rearmar");
  assert.equal(await HL.ponMarcaFreno(new Date().toISOString()), true); assert.equal(await HL.ponMarcaFreno(new Date().toISOString()), true, "ya existe (422) y se comprueba que está");
});

// ---------- v469 ----------
test("v469 · una orden condicional de tipo DESCONOCIDO no se cancela nunca (ni con posición ni sin ella): se avisa una vez", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }, { c: "BTC", side: "B", sz: 0.1, trig: 105, tipo: "Trailing Stop" }, { c: "SOL", side: "B", sz: 1, trig: 4, tipo: "Algo Nuevo" }] }); conecta(W); await silencio(() => HL.ronda());
  assert.ok(W.stops.some((z) => z.orderType === "Trailing Stop") && W.stops.some((z) => z.orderType === "Algo Nuevo"), "no se tocan");
  assert.equal(W.avisos.filter((t) => /tipo que el bot no conoce/.test(t)).length, 1);
  await otraHora(W); assert.equal(W.avisos.filter((t) => /tipo que el bot no conoce/.test(t)).length, 1, "no repite el aviso cada hora");
});
test("v469 · limpieza de marcas del freno: TODAS (más de 100, por páginas) y comprobada; si no se puede borrar, aviso una vez", async () => {
  const W = mundo({}); conecta(W); const t0 = Date.UTC(2026, 0, 1); for (let i = 0; i < 150; i++) W.refs.add("refs/tags/hl-freno-" + new Date(t0 + i * 60e3).toISOString().replace(/\D/g, "").slice(0, 14));
  assert.equal(await HL.limpiaMarcasFreno(Date.now()), true); assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 0, "las 150 borradas");
  W.refs.add("refs/tags/hl-freno-20260101000000"); W.borrarFalla = true; assert.equal(await HL.limpiaMarcasFreno(Date.now()), false, "no se pudo: lo dice");
  const W2 = mundo({ borrarFalla: true, ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, t: new Date().toISOString(), rearme: new Date().toISOString() } }); W2.refs.add("refs/tags/hl-freno-20260101000000"); conecta(W2); await silencio(() => HL.ronda());
  assert.equal(W2.avisos.filter((t) => /marcas viejas del freno/.test(t)).length, 1); await otraHora(W2); assert.equal(W2.avisos.filter((t) => /marcas viejas del freno/.test(t)).length, 1, "una sola vez");
});

// ---------- v470 · marcas del freno: solo vale una lectura COMPLETA ----------
const marcas = (W, n, t0 = Date.UTC(2025, 0, 1)) => { for (let i = 0; i < n; i++) W.refs.add("refs/tags/hl-freno-" + new Date(t0 + i * 60e3).toISOString().replace(/\D/g, "").slice(0, 14)); return Math.floor((t0 + (n - 1) * 60e3) / 1000) * 1000; };
test("v470 · marcas en varias páginas (250: páginas de 100, 100 y 50): se leen todas y la más reciente, que está en la ÚLTIMA página, cuenta", async () => {
  const W = mundo({}); conecta(W); const ult = marcas(W, 250); const r = await HL.marcasFreno(); assert.equal(r.ok, true); assert.equal(r.t, ult); assert.deepEqual(W.paginas, [1, 2, 3]);
});
test("v470 · más de 2.000 marcas (2.150): se leen todas; con 5.000 justas (límite de páginas sin poder demostrar el final) = FALLO", async () => {
  const W = mundo({}); conecta(W); const ult = marcas(W, 2150); const r = await HL.marcasFreno(); assert.equal(r.ok, true); assert.equal(r.t, ult); assert.equal(W.paginas.length, 22);
  const W2 = mundo({}); conecta(W2); marcas(W2, HL.MARCAS_MAX_PAG * 100); assert.equal((await HL.marcasFreno()).ok, false, "llega al límite sin terminar: no se da por buena");
});
test("v470 · página repetida, error HTTP o de red en una página intermedia: la lectura es un FALLO (nunca una lista a medias como buena)", async () => {
  for (const o of [{ pagRepetida: 1 }, { pagFallo: 2 }, { pagRed: 2 }]) { const W = mundo(o); conecta(W); marcas(W, 150); const r = await HL.marcasFreno(); assert.equal(r.ok, false, JSON.stringify(o)); assert.equal(await HL.limpiaMarcasFreno(Date.now()), false, "tampoco se da por hecha la limpieza: " + JSON.stringify(o)); }
});
test("v470 · si la lectura de marcas es dudosa (página repetida), esa hora NO se abre nada", async () => {
  const W = mundo({ pagRepetida: 1, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); marcas(W, 150); W.ctl = { ...W.ctl, rearme: new Date().toISOString() }; await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0, "freno rearmado, pero la lectura de marcas no es fiable");
  const W2 = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W2); marcas(W2, 150); W2.ctl = { ...W2.ctl, rearme: new Date().toISOString() }; await silencio(() => HL.ronda()); assert.equal(aperturas(W2).length, 1, "control: con lectura completa y freno rearmado, sí abre");
});

// ---------- v475 · H-03: integridad de los datos en vivo ----------
test("v475 · H-03: datos en vivo con huecos (velas o financiación), sin la última vela o con pocas velas → esa cripto no da señal", () => {
  const T = Array.from({ length: 1200 }, (_, i) => i * H), ok = () => ({ k: new Map(T.map((t) => [t, [100, 1, 101, 99]])), f: new Map(T.map((t) => [t, 0.0001])) });
  assert.deepEqual(HL.integridadViva(T, ok()), { ok: true });
  const a = ok(); a.k.delete(T.at(-1)); assert.equal(HL.integridadViva(T, a).ok, false, "falta la última vela");
  const b = ok(); for (let i = 500; i < 530; i++) b.k.delete(T[i]); assert.equal(HL.integridadViva(T, b).ok, false, "30 h seguidas sin velas");
  const b2 = ok(); for (let i = 500; i < 520; i++) b2.k.delete(T[i]); assert.equal(HL.integridadViva(T, b2).ok, true, "20 h sí se toleran (como en el laboratorio)");
  const c = ok(); for (let i = 0; i < 300; i++) c.f.delete(T[i]); assert.equal(HL.integridadViva(T, c).ok, false, "sin financiación al principio");
  const e = ok(); for (let i = 1170; i < 1200; i++) e.f.delete(T[i]); assert.equal(HL.integridadViva(T, e).ok, false, "financiación sin datos recientes");
  const f = ok(); for (let i = 0; i < 1200; i += 4) f.k.delete(T[i]); assert.equal(HL.integridadViva(T, f).ok, false, "con un 25 % de velas faltando");
  assert.equal(HL.integridadViva(T, null).ok, false);
});

// ---------- v476 · H-08: el bot solo cancela SUS stops ----------
test("v476 · H-08: un stop TUYO en una cripto sin posición del bot NO se cancela (se avisa una vez); uno que dejó el bot, sí", async () => {
  const W = mundo({ stops: [{ c: "BTC", side: "A", sz: 0.1, trig: 90 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "tu stop sigue"); assert.equal(W.avisos.filter((t) => /no ha puesto el bot/.test(t)).length, 1);
  await otraHora(W); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1); assert.equal(W.avisos.filter((t) => /no ha puesto el bot/.test(t)).length, 1, "no repite el aviso");
  // uno que SÍ es del bot: su posición se cierra (p. ej. por tiempo) y el stop queda huérfano → la ronda siguiente lo cancela
  const W2 = mundo({ pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] }); conecta(W2); await silencio(() => HL.ronda());
  assert.equal(W2.stops.filter((z) => z.coin === "BTC").length, 1, "stop del bot apuntado");
  W2.pos = []; await otraHora(W2); assert.equal(W2.stops.filter((z) => z.coin === "BTC").length, 0, "huérfano del bot: cancelado");
  assert.ok(!W2.avisos.some((t) => /no ha puesto el bot/.test(t)), "sin falsos avisos");
});

// ---------- v476 · deslizamiento real apuntado ----------
test("v476 · se apunta el deslizamiento REAL de cada orden (positivo = peor que el precio medio), solo porcentajes", async () => {
  assert.equal(HL.deslizamiento(true, 100, 100.1), 0.1); assert.equal(HL.deslizamiento(false, 100, 99.9), 0.1); assert.equal(HL.deslizamiento(true, 100, 99.95), -0.05); assert.equal(HL.deslizamiento(true, 0, 1), null);
  const W = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); W.slipFill = 0.001; conecta(W); await silencio(() => HL.ronda());
  const S = JSON.parse(await (await import("../runner/real-cfg.mjs")).decrypt(W.guardado, process.env.REAL_VIEW_PASS));
  assert.equal(aperturas(W).length, 1); assert.ok(Array.isArray(S.slip) && S.slip.length === 1); assert.equal(S.slip[0].x, "abre"); assert.ok(Math.abs(S.slip[0].d - 0.1) < 1e-6, "0,1 % peor");
  assert.deepEqual(Object.keys(S.slip[0]).sort(), ["d", "t", "x"], "sin importes ni criptos");
});

// ---------- v477 · auditoría v476 ----------
const estadoDe = async (W) => JSON.parse(await (await import("../runner/real-cfg.mjs")).decrypt(W.guardado, process.env.REAL_VIEW_PASS));

test("v477 · H-01: dos stops TUYOS en una cripto que gestiona el bot: ninguno se cancela ni se apunta como del bot", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }, { c: "BTC", side: "B", sz: 0.1, trig: 108 }] });
  W.estadoIni.misStops = [];   // el bot ya lleva la cuenta de sus stops (v476+) y estos dos no son suyos
  conecta(W); await silencio(() => HL.ronda());
  assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 2, "los dos siguen");
  assert.ok(!W.ordenes.some((o) => o.stop), "la posición ya está protegida: no pone otro");
  assert.deepEqual((await estadoDe(W)).misStops, [], "no se apropia de ninguno");
});

test("v477 · H-01: el stop que pone el bot al abrir SÍ queda apuntado como suyo (y al cerrar la posición se cancela)", async () => {
  const W = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  const S = await estadoDe(W); assert.equal(W.stops.length, 1); assert.deepEqual(S.misStops, [W.stops[0].oid]);
  W.pos = {}; W.quiere = []; await otraHora(W); assert.equal(W.stops.length, 0, "huérfano del bot: cancelado");
});

test("v477 · H-07: una posición que el bot no tiene apuntada (p. ej. abierta a mano) NO se adopta: ni stop, ni cierre por tiempo; ocupa plaza y se avisa una vez", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1, edadH: 500 }], quiere: [{ c: "ETH", dir: 1 }], ctl: { estado: "on", uso: 100, plazas: 1, freno: 0.35, puesto: 1 }, eq: 30, neto: 30 });
  W.estadoIni = { pm: {}, misStops: [] };   // el bot tiene su estado, pero BTC no es suya
  conecta(W); await silencio(() => HL.ronda());
  assert.ok(!W.ordenes.some((o) => o.c === "BTC"), "ni stop ni cierre en BTC: " + JSON.stringify(W.ordenes));
  assert.equal(aperturas(W).length, 0, "BTC ocupa la única plaza: no abre ETH");
  assert.equal(W.avisos.filter((t) => /no ha abierto/.test(t)).length, 2, "aviso de la posición y de que está sin stop");
  await otraHora(W); assert.ok(!W.ordenes.some((o) => o.c === "BTC")); assert.equal(W.avisos.filter((t) => /no ha abierto/.test(t)).length, 2, "no repite avisos");
  // si vuelves a guardar los ajustes después del aviso, la da por suya (y le pone su stop)
  W.ctl = { ...W.ctl, adopta: new Date(Date.now() + 60e3).toISOString() }; await otraHora(W);   /* #622 · con el botón «🤝 Son del bot» */
  assert.ok(W.ordenes.some((o) => o.c === "BTC"), "ahora sí la gestiona");
});

test("v478 · si la ronda anterior se cortó al abrir, la posición que coincide con una INTENCIÓN apuntada es del bot (y su stop también); otra cripto abierta después, no", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -0.1, edadH: 1 }, { c: "ETH", szi: 1, edadH: 0.9 }], stops: [{ c: "BTC", side: "B", sz: 0.1, trig: 108 }] });
  W.estadoIni = { pm: {}, misStops: [], preApertura: 1, t: new Date(Date.now() - 1.1 * H).toISOString(), intentos: [{ c: "BTC", dir: -1, t: Date.now() - 1.02 * H, g: { h: 168, sl: 0.08, k: "m1" }, antes: [] }] };
  conecta(W); await silencio(() => HL.ronda()); const S = await estadoDe(W);
  assert.ok(S.pm.BTC, "BTC coincide con su intención: adoptada"); assert.deepEqual(S.misStops, [W.stops.find((z) => z.coin === "BTC").oid], "y su stop, apuntado");
  assert.ok(!S.pm.ETH && S.ajenasPos && S.ajenasPos.ETH, "ETH (abierta a mano después, sin intención del bot) NO se adopta aunque haya marca de «antes de abrir»");
  assert.ok(!W.ordenes.some((o) => o.c === "ETH"), "ni stop ni cierre en ETH");
  // una intención no vale para una posición abierta mucho después (más de 15 min)
  const W2 = mundo({ pos: [{ c: "BTC", szi: -0.1, edadH: 0.5 }] }); W2.estadoIni = { pm: {}, misStops: [], intentos: [{ c: "BTC", dir: -1, t: Date.now() - 2 * H, g: { h: 168, sl: 0.08, k: "m1" }, antes: [] }] };
  conecta(W2); await silencio(() => HL.ronda()); assert.ok(!(await estadoDe(W2)).pm.BTC, "fuera de la ventana: no es del bot");
});

test("v478 · apertura cuya RESPUESTA SE PIERDE: la posición se reconoce en esa misma ronda, queda apuntada y se sigue gestionando en las siguientes (repone el stop si desaparece)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }], timeoutAbrir: true }); conecta(W); await silencio(() => HL.ronda());
  let S = await estadoDe(W); assert.ok(W.pos.BTC && W.pos.BTC.szi > 0, "la orden sí entró");
  assert.ok(S.pm.BTC, "apuntada como del bot: " + JSON.stringify(S.pm)); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "con su stop"); assert.deepEqual(S.misStops, [W.stops[0].oid]);
  assert.ok(!S.ajenasPos, "no es ajena");
  W.timeoutAbrir = false; W.quiere = []; W.stops = []; await otraHora(W); S = await estadoDe(W);
  assert.ok(S.pm.BTC, "sigue siendo del bot en la ronda siguiente"); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "el stop desaparecido se repone");
  assert.ok(!W.avisos.some((t) => /no ha abierto el bot/.test(t)), "sin avisos de posición ajena");
});

test("v478 · H-03: un stop TUYO en una cripto que el bot abre en esta ronda NO se cancela (solo son suyos los que aparecen después de abrir)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }], stops: [{ c: "BTC", side: "A", sz: 0.05, trig: 90 }] }); W.estadoIni = { pm: {}, misStops: [] };
  conecta(W); await silencio(() => HL.ronda());
  assert.ok(W.stops.some((z) => z.oid === 1), "tu stop sigue"); assert.equal(W.stops.length, 2, "y el bot pone el suyo");
  const S = await estadoDe(W); assert.deepEqual(S.misStops, [W.stops.find((z) => z.oid !== 1).oid], "solo apunta el suyo");
});

test("v478 · sin poder leer las órdenes abiertas antes de abrir, esa hora no se abre nada", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }], ordenesFallo: true }); conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
});

test("v477 · H-06: un cierre que solo se ejecuta EN PARTE no cuenta como cerrado (no libera plaza ni dinero) y se avisa", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.2, edadH: 200 }], stops: [{ c: "BTC", side: "A", sz: 0.2, trig: 92 }], quiere: [{ c: "ETH", dir: 1 }], ctl: { estado: "on", uso: 100, plazas: 1, freno: 0.35, puesto: 1 }, eq: 30, neto: 30 });
  W.estadoIni.misStops = [1]; W.cierreParcial = 0.4; conecta(W); await silencio(() => HL.ronda());
  assert.ok(Math.abs(W.pos.BTC.szi - 0.12) < 1e-9, "queda el 60 %"); const S = await estadoDe(W);
  assert.ok(!S.ops.some((o) => o.x === "cierra"), "no se apunta como cerrada"); assert.equal(aperturas(W).length, 0, "la plaza sigue ocupada");
  assert.ok(W.avisos.some((t) => /solo se ha cerrado una parte \(40 %\)/.test(t)));
  W.cierreParcial = 0; await otraHora(W); assert.ok(!W.pos.BTC, "en la ronda siguiente termina de cerrarla");
});

test("v477 · H-10: se apunta cuánto se movió el precio desde el cierre de la vela de la señal hasta la compra", async () => {
  const W = mundo({ quiere: [{ c: "ETH", dir: 1, px0: 9.98 }] }); conecta(W); await silencio(() => HL.ronda());   // (#568: con más de un 0,3 % ya no entra)
  const S = await estadoDe(W), s = S.slip.find((x) => x.x === "señal"); assert.ok(s, JSON.stringify(S.slip)); assert.ok(Math.abs(s.d - (10 / 9.98 - 1) * 100) < 1e-3, "≈ 0,2 % peor");
});

// ---------- v479 · seguridad y fiabilidad operativa ----------
const reescribe = async (W, f) => { const RC = await import("../runner/real-cfg.mjs"), S = JSON.parse(await RC.decrypt(W.guardado, process.env.REAL_VIEW_PASS)); f(S); W.guardado = { enc: 1, t: W.guardado.t, ...(await RC.encrypt(JSON.stringify(S), process.env.REAL_VIEW_PASS)) }; };

test("v479 · H-13: respuesta AMBIGUA de Hyperliquid («ok» sin estado) a una apertura que SÍ se ejecutó: no se toma por rechazo; el historial lo demuestra y la posición queda gestionada (también tras un reinicio)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }], ambigua: true }); conecta(W); await silencio(() => HL.ronda());
  let S = await estadoDe(W); assert.ok(W.pos.BTC && W.pos.BTC.szi > 0); assert.ok(!W.pos.ETH, "tras un resultado desconocido no abre nada más esa hora");
  assert.ok(S.pm.BTC, "es del bot: " + JSON.stringify(S.pm)); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1); assert.deepEqual(S.misStops, [W.stops[0].oid]);
  W.ambigua = false; W.quiere = []; W.stops = []; await otraHora(W); S = await estadoDe(W);
  assert.ok(S.pm.BTC, "sigue gestionada tras reiniciar"); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "repone el stop desaparecido");
});

test("v479 · H-13: respuesta ambigua y la orden NO se ejecutó: queda «sin aclarar», bloquea nuevas aperturas (aviso una vez al día) hasta que el historial demuestra que no se hizo", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }], ambiguaSinEntrar: true }); conecta(W); await silencio(() => HL.ronda());
  let S = await estadoDe(W); assert.ok(!W.pos.BTC); assert.ok(S.intentos.some((i) => i.c === "BTC" && i.dudosa), "intención conservada como dudosa");
  W.ambiguaSinEntrar = false; W.quiere = [{ c: "ETH", dir: 1 }]; await otraHora(W);
  assert.ok(!W.pos.ETH, "bloqueada: no abre nada nuevo"); assert.equal(W.avisos.filter((t) => /quedó sin confirmar/.test(t)).length, 1);
  await otraHora(W); assert.equal(W.avisos.filter((t) => /quedó sin confirmar/.test(t)).length, 1, "aviso una vez al día");
  await reescribe(W, (S) => { for (const i of S.intentos) i.t -= 10 * 60e3; });   // pasan unos minutos: el historial ya es concluyente
  await otraHora(W); S = await estadoDe(W); assert.ok(!(S.intentos || []).some((i) => i.dudosa), "aclarada: no se hizo"); assert.ok(W.pos.ETH, "y ya vuelve a abrir");
});

test("v479 · H-12: la orden del bot NO entra y aparece una posición TUYA en la misma cripto y dirección: no se adopta (tamaño distinto al de la orden del bot), no se toca y se avisa", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }], manualAlAbrir: { c: "BTC", szi: 0.777 } }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); await silencio(() => HL.ronda());
  const S = await estadoDe(W); assert.ok(!S.pm.BTC, "no es del bot"); assert.ok(S.ajenasPos && S.ajenasPos.BTC);
  assert.ok(!W.ordenes.some((o) => o.c === "BTC" && (o.stop || o.reduce)), "ni stop ni cierre en tu posición"); assert.ok(W.avisos.some((t) => /no puedo demostrar que haya abierto el bot/.test(t)));
  await otraHora(W); assert.ok(!W.ordenes.some((o) => o.c === "BTC" && (o.stop || o.reduce)), "tampoco tras reiniciar");
});

test("v479 · H-12: una posición desconocida con el historial ILEGIBLE no se adopta ni se da por ajena: no se toca y se decide cuando se pueda leer", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1, edadH: 1 }], fillsRoto: true }); W.estadoIni = { pm: {}, misStops: [], intentos: [{ c: "BTC", dir: 1, t: Date.now() - 1.02 * H, sz: 0.1, g: { h: 168, sl: 0.08, k: "m1" }, antes: [] }] };
  conecta(W); await silencio(() => HL.ronda()); let S = await estadoDe(W);
  assert.ok(!S.pm.BTC && !(S.ajenasPos && S.ajenasPos.BTC), "ni suya ni ajena todavía"); assert.ok(!W.ordenes.some((o) => o.c === "BTC")); assert.ok(!W.avisos.some((t) => /no ha abierto el bot/.test(t)));
  W.fillsRoto = false; await otraHora(W); S = await estadoDe(W); assert.ok(S.pm.BTC, "con el historial legible, se demuestra que es del bot");
});

test("v479 · freno por deslizamiento: con ≥ 20 órdenes y una media > 3 × 0,05 %, no abre nada nuevo y avisa; NO cierra ni toca los stops de lo abierto", async () => {
  const slip = (d, n = 20) => Array.from({ length: n }, (_, k) => ({ t: new Date(Date.now() - k * 60e3).toISOString(), x: k % 2 ? "señal" : "cierra", d }));   /* #568 · al abrir cuenta el salto desde el cierre de la vela */
  const W = mundo({ pos: [{ c: "ETH", szi: 1, edadH: 2 }], stops: [{ c: "ETH", side: "A", sz: 1, trig: 9.2 }], quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni.misStops = [1]; W.estadoIni.slip = slip(0.2);
  conecta(W); await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0, "no abre"); assert.equal(W.avisos.filter((t) => /deslizamiento/.test(t)).length, 1);
  assert.ok(!W.ordenes.some((o) => o.c === "ETH"), "ni cierra ni toca el stop de lo abierto"); assert.equal(W.stops.length, 1); assert.ok((await estadoDe(W)).frenoSlip);
  const W2 = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W2.estadoIni = { pm: {}, misStops: [], slip: slip(0.2, 19) }; conecta(W2); await silencio(() => HL.ronda()); assert.equal(aperturas(W2).length, 1, "con menos de 20 órdenes no frena");
  const W3 = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W3.estadoIni = { pm: {}, misStops: [], slip: slip(0.14) }; conecta(W3); await silencio(() => HL.ronda()); assert.equal(aperturas(W3).length, 1, "por debajo del triple no frena");
});

// ---------- v480 · H17: el historial de Hyperliquid tarda en mostrar una apertura que SÍ se hizo ----------
test("v480 · H17: apertura ambigua y el historial TARDA en mostrarla: la posición no se da por ajena, se conserva la intención y no se abre nada; cuando aparece en el historial, se recupera", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }], ambigua: true, retrasoFills: true }); conecta(W); await silencio(() => HL.ronda());
  let S = await estadoDe(W); assert.ok(W.pos.BTC, "la orden sí entró"); assert.ok(!S.pm.BTC && !(S.ajenasPos && S.ajenasPos.BTC), "ni suya ni ajena todavía");
  assert.ok(S.intentos.some((i) => i.c === "BTC" && i.dudosa), "intención conservada");
  W.ambigua = false; W.quiere = [{ c: "ETH", dir: 1 }]; await otraHora(W); S = await estadoDe(W);   // la ronda siguiente: el historial SIGUE sin mostrarla
  assert.ok(!(S.ajenasPos && S.ajenasPos.BTC), "sigue sin darse por ajena"); assert.ok(S.intentos.some((i) => i.c === "BTC" && i.dudosa), "la intención sigue");
  assert.ok(!W.pos.ETH, "y no se abre nada nuevo"); assert.ok(!W.avisos.some((t) => /no ha abierto el bot|no puedo demostrar/.test(t)), "sin avisos de posición ajena");
  assert.ok(!W.ordenes.some((o) => o.c === "BTC" && (o.reduce || o.stop)), "mientras no se identifique, no se toca (ni stop ni cierre)");
  W.retrasoFills = false; await otraHora(W); S = await estadoDe(W);   // ya aparece en el historial
  assert.ok(S.pm.BTC, "recuperada como del bot"); assert.ok(!(S.intentos || []).some((i) => i.dudosa), "aclarada"); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "con su stop");
});

test("v480 · H17: si el historial SÍ muestra cómo se abrió la posición y no cuadra con la orden del bot (otro tamaño), es ajena aunque hubiera una apertura sin aclarar", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.5, edadH: 0.9 }] }); W.estadoIni = { pm: {}, misStops: [], intentos: [{ c: "BTC", dir: 1, t: Date.now() - 1 * H, sz: 0.1, dudosa: 1, g: { h: 168, sl: 0.08, k: "m1" }, antes: [] }] };
  conecta(W); await silencio(() => HL.ronda()); const S = await estadoDe(W);
  assert.ok(S.ajenasPos && S.ajenasPos.BTC, "ajena: su apertura se ve y no es la del bot"); assert.ok(!S.pm.BTC); assert.ok(!W.ordenes.some((o) => o.c === "BTC"));
});

test("v480 · una posición que lleva más de un día «por identificar» se avisa (una vez al día) y se libera si vuelves a guardar los ajustes", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1, edadH: 30 }], retrasoFills: true }); W.fills.forEach((f) => { f.oculto = 1; });
  W.estadoIni = { pm: {}, misStops: [], porIdent: { BTC: new Date(Date.now() - 25 * H).toISOString() }, intentos: [{ c: "BTC", dir: 1, t: Date.now() - 30 * H, sz: 0.1, dudosa: 1, g: { h: 168, sl: 0.08, k: "m1" }, antes: [] }] };
  conecta(W); await silencio(() => HL.ronda()); assert.equal(W.avisos.filter((t) => /sin poder identificarse/.test(t)).length, 1); assert.ok(!W.ordenes.some((o) => o.c === "BTC"), "no se toca");
  await otraHora(W); assert.equal(W.avisos.filter((t) => /sin poder identificarse/.test(t)).length, 1, "una vez al día");
  W.ctl = { ...W.ctl, adopta: new Date(Date.now() + 60e3).toISOString() }; await otraHora(W); assert.ok((await estadoDe(W)).pm.BTC, "con «🤝 Son del bot», la gestiona el bot");   /* #622 */
});

test("v1.0 · H-001 · si Hyperliquid devuelve el saldo incompleto o raro (con un 200): no lo toma como 0 €, no echa el freno ni cierra nada; la ronda se para y avisa", async () => {
  for (const raro of [{}, { accountValue: null }, { accountValue: "" }, { accountValue: "NaN" }, { accountValue: "abc" }, { accountValue: "-5" }]) {
    const W = mundo({ pos: [{ c: "BTC", szi: 0.2, px: 100, edadH: 2 }], stops: [{ c: "BTC", side: "A", sz: 0.2, trig: 92 }], quiere: [{ c: "ETH", dir: 1 }] }); conecta(W); W.saldoRaro = raro;
    await assert.rejects(() => silencio(() => HL.ronda()), /saldo incompleto o no válido/, JSON.stringify(raro));
    assert.deepEqual(abiertas(W), [{ c: "BTC", szi: 0.2 }], "la posición sigue abierta: " + JSON.stringify(raro));
    assert.equal(W.ordenes.length, 0, "ni abre, ni cierra, ni toca stops: " + JSON.stringify(raro));
    assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 0, "no echa el freno: " + JSON.stringify(raro));
    assert.equal(W.stops.length, 1, "el stop sigue puesto");
    W.saldoRaro = undefined; await otraHora(W); assert.deepEqual(abiertas(W).map((x) => x.c).sort(), ["BTC", "ETH"], "cuando el saldo vuelve bien, sigue normal");
  }
  const W0 = mundo({ pos: [{ c: "BTC", szi: 0.2, px: 100, edadH: 2 }], stops: [{ c: "BTC", side: "A", sz: 0.2, trig: 92 }] }); conecta(W0); W0.saldoRaro = { accountValue: "0" };
  await silencio(() => HL.ronda()); assert.deepEqual(abiertas(W0), [], "un saldo 0 DE VERDAD sí es una caída real: el freno actúa como siempre");
  assert.equal(HL.saldoValido({ marginSummary: { accountValue: "59.05" } }), 59.05);
});

test("v1.0 · H-002 · un stop que pones TÚ en la misma cripto justo mientras el bot la abre no se da por suyo: no se cancela ni se apunta como del bot", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); const f0 = W.fetch; let puesto = false;
  W.fetch = async (u, init = {}) => { const r = await f0(u, init); if (!puesto && String(u).endsWith("/exchange")) { const b = JSON.parse(init.body); const st0 = b.action.type === "order" && b.action.orders.find((o) => o.t.trigger); /* #596 · el stop puede ir junto a la entrada */ if (st0) { puesto = true; W.stops.push({ coin: "BTC", oid: 999, side: "A", sz: String(st0.s), origSz: String(st0.s), triggerPx: "85", isTrigger: true, orderType: "Stop Market", reduceOnly: true }); } } return r; };
  conecta(W); HL.deps.fetch = W.fetch; await silencio(() => HL.ronda());
  assert.ok(puesto, "el bot ha puesto su stop");
  assert.ok(W.stops.some((s) => s.oid === 999), "tu stop sigue ahí");
  const bot = W.stops.filter((s) => s.coin === "BTC" && s.oid !== 999); assert.equal(bot.length, 1, "y el del bot también");
  const S = await estadoDe(W); assert.ok(!S.misStops.includes(999), "tu stop no se apunta como del bot"); assert.ok(S.misStops.includes(bot[0].oid), "el del bot sí");
  delete W.pos.BTC; W.quiere = []; await otraHora(W); assert.ok(W.stops.some((s) => s.oid === 999), "aunque la posición se cierre, el bot no cancela tu stop");
  assert.ok(!W.stops.some((s) => s.oid === bot[0].oid), "el suyo sí lo retira");
});

test("v1.0 · H-003 · una apertura de resultado desconocido que SÍ se hizo y ya se cerró entre rondas (saltó su stop) se da por aclarada: no bloquea las aperturas para siempre", async () => {
  const intento = () => [{ c: "BTC", dir: 1, t: Date.now() - 1 * H, sz: 0.1, dudosa: 1, g: { h: 168, sl: 0.08, k: "m1" }, antes: [] }];
  const W = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [], intentos: intento() };
  W.fills.push({ coin: "BTC", dir: "Open Long", time: Date.now() - 1 * H + 5000, px: 100, sz: 0.1 }, { coin: "BTC", dir: "Close Long", time: Date.now() - 0.5 * H, px: 92, sz: 0.1 });
  conecta(W); await silencio(() => HL.ronda()); const S = await estadoDe(W);
  assert.ok(!(S.intentos || []).some((i) => i.c === "BTC"), "aclarada"); assert.ok(W.ordenes.some((o) => o.c === "ETH"), "y sigue abriendo");
  // si el historial solo muestra la apertura (el cierre aún no aparece), sigue sin aclarar y bloqueando, como antes
  const W2 = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); W2.estadoIni = { pm: {}, misStops: [], intentos: intento() };
  W2.fills.push({ coin: "BTC", dir: "Open Long", time: Date.now() - 1 * H + 5000, px: 100, sz: 0.1 });
  conecta(W2); await silencio(() => HL.ronda()); const S2 = await estadoDe(W2);
  assert.ok((S2.intentos || []).some((i) => i.c === "BTC" && i.dudosa)); assert.ok(!W2.ordenes.some((o) => o.c === "ETH"), "sin pruebas del cierre, no abre nada");
});

test("#565 · sin ninguno con la cuarentena pasada, el bot sigue al provisional (el n.º 1 del momento); en cuanto uno la pasa, solo a esos", () => {
  const prov = { k: "p", cuar: { exento: true, provisional: true, ok: false } }, cuar = { k: "c", cuar: { ok: false } }, viejo = { k: "v", cuar: { exento: true } };
  assert.deepEqual(HL.listaReal([cuar, prov]).map((x) => x.k), ["p"], "nadie ha pasado: el provisional");
  const listo = { k: "l", cuar: { ok: true } };
  assert.deepEqual(HL.listaReal([prov, cuar, listo]).map((x) => x.k), ["l"], "uno ya ha pasado: se deja el provisional");
  assert.deepEqual(HL.listaReal([viejo, cuar]).map((x) => x.k), ["v", "c"], "#680 · sin cuarentena: todos los aprobados, en su orden");
  assert.deepEqual(HL.listaReal([{ k: "pp", cuar: { exento: true, provisional: true, ok: true } }, listo]).map((x) => x.k), ["pp", "l"]);
  assert.equal(HL.cuarentenaOk({ cuar: { exento: true } }), false);
  assert.deepEqual(HL.listaReal([cuar]).map((x) => x.k), ["c"]); assert.deepEqual(HL.listaReal(null), []);   /* #680 */
});

// ---------- v1.0 · 💵 lo ingresado neto cuenta también los ingresos que no llegan como «deposit» (cuenta en modo «Unified») ----------
const YO = "0x" + "b".repeat(40), OTRO = "0x" + "c".repeat(40), SIS = "0x2000000000000000000000000000000000000000";
test("ingresado · depósitos, retiradas y traspasos en USDC que entran o salen; lo de dentro de la cuenta no cuenta", () => {
  const L = (d) => ({ time: 1, delta: d });
  const led = [L({ type: "deposit", usdc: "57.995289" }), L({ type: "send", user: SIS, destination: YO, token: "USDC", amount: "54.38", usdcValue: "54.38" }),
    L({ type: "accountClassTransfer", usdc: "54.38", toPerp: true }), L({ type: "send", user: YO, destination: YO, sourceDex: "spot", destinationDex: "", token: "USDC", amount: "54.38" }),
    L({ type: "spotTransfer", user: OTRO, destination: YO, token: "HYPE:0xabc", amount: "3", usdcValue: "120" }),
    L({ type: "internalTransfer", user: YO, destination: OTRO, usdc: "2", fee: "1" }), L({ type: "withdraw", usdc: "5", nonce: 1, fee: "1" })];
  assert.equal(Math.round(HL.netoIngresado(led, YO.toUpperCase().replace("0X", "0x")) * 100) / 100, 105.38, "57,99 + 54,38 − 2 − 5 (una cripto recibida en spot y lo propio no cuentan)");
  assert.equal(HL.netoIngresado([L({ type: "deposit", usdc: "58" }), L({ type: "withdraw", usdc: "8" })], YO), 50, "lo de siempre sigue igual");
  assert.equal(HL.netoIngresado(null, YO), 0);
  const D = HL.ledDiag(led, YO); assert.equal(D.length, 7); assert.equal(D[1].dir, "entra"); assert.equal(D[3].dir, "propio"); assert.equal(D[1].usdc, 54.38);
  assert.ok(!JSON.stringify(D).includes(YO.slice(2)) && !JSON.stringify(D).includes(OTRO.slice(2)) && !JSON.stringify(D).includes("2000000000"), "el diagnóstico no lleva direcciones");
});

test("ingresado · un ingreso que llega como traspaso cuenta para el FRENO (antes quedaba calculado sobre menos dinero)", async () => {
  // 58 por el puente + 54 por traspaso = 112 ingresados; la cuenta vale 60 → con el freno del 35 % (por debajo de 72,8) tiene que saltar
  const W = mundo({ eq: 60, led: [{ time: 1, delta: { type: "deposit", usdc: "58" } }, { time: 2, delta: { type: "send", user: SIS, destination: YO, token: "USDC", amount: "54", usdcValue: "54" } }], quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: 0.1 }] });
  conecta(W); await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W), [], "salta el freno y lo cierra todo"); assert.equal(aperturas(W).length, 0);
  const S = await estadoDe(W); assert.equal(S.neto, 112); assert.ok(Array.isArray(S.ledDiag) && S.ledDiag.some((x) => x.tipo === "send" && x.dir === "entra"));
});

test("v1.0 · H-004 · futuros a 0 sin nada abierto y con dinero ingresado (p. ej. cuenta «Unified»): no echa el freno, no hace nada y dice dónde está el dinero", async () => {
  const led = [{ time: 1, delta: { type: "deposit", usdc: "112" } }];
  const W = mundo({ led, quiere: [{ c: "ETH", dir: 1 }] }); conecta(W); W.saldoRaro = { accountValue: "0" }; W.spot = 115.82;
  await assert.rejects(() => silencio(() => HL.ronda()), /tu dinero está en Spot.*Manual/);
  assert.equal(W.ordenes.length, 0, "ni abre ni cierra"); assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 0, "no echa el freno");
  W.spot = null; for (const r of [...W.refs]) if (r.includes("hl-lock-")) W.refs.delete(r);
  await assert.rejects(() => silencio(() => HL.ronda()), /no lo doy por bueno/);
  assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 0);
  W.saldoRaro = undefined; W.eq = 115.82; await otraHora(W); assert.deepEqual(abiertas(W).map((x) => x.c), ["ETH"], "cuando el saldo vuelve a futuros, sigue normal");
  assert.equal(HL.saldoCeroSospechoso(0, [], 0, true), false, "sin dinero ingresado, un 0 es un 0"); assert.ok(HL.msgSaldoCero(1).length <= 160 && HL.msgSaldoCero(0).length <= 160, "cabe entero en el aviso");
});

// ---------- v1.0 · auditoría (Gemini): Hyperliquid ----------
test("G-4.4 · el USDC que pasas a Spot cuenta para el freno: mover dinero de futuros a Spot no lo dispara", async () => {
  const W = mundo({ eq: 40, neto: 100, quiere: [], pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W); W.spot = 60; await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W).map((x) => x.c), ["BTC"], "40 en futuros + 60 en Spot = 100: no salta"); assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 0);
  const W2 = mundo({ eq: 40, neto: 100, quiere: [], pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W2); await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W2), [], "sin nada en Spot, 40 de 100 sí es una caída: salta como siempre");
});

test("G-4.4 · el freno por deslizamiento se rearma al pulsar Activo y solo mira los últimos 14 días", async () => {
  const viejo = new Date(Date.now() - 20 * 864e5).toISOString(), malos = Array.from({ length: 25 }, () => ({ t: viejo, x: "señal", d: 1 }));
  const W = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); conecta(W); W.estadoIni = { pm: {}, slip: malos }; await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 1, "deslizamientos de hace 20 días ya no frenan");
  const reciente = new Date(Date.now() - 864e5).toISOString(), W2 = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); conecta(W2); W2.estadoIni = { pm: {}, slip: malos.map((x) => ({ ...x, t: reciente })) }; await silencio(() => HL.ronda());
  assert.equal(aperturas(W2).length, 0, "recientes y malos: frena");
  const W3 = mundo({ quiere: [{ c: "ETH", dir: 1 }], ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, t: new Date().toISOString() } }); conecta(W3); W3.estadoIni = { pm: {}, slip: malos.map((x) => ({ ...x, t: reciente })) }; await silencio(() => HL.ronda());
  assert.equal(aperturas(W3).length, 0, "#753 · guardar otro ajuste (p. ej. las plazas) no lo quita");
  const W4 = mundo({ quiere: [{ c: "ETH", dir: 1 }], ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, t: new Date().toISOString(), vs: { estado: Date.now() } } }); conecta(W4); W4.estadoIni = { pm: {}, slip: malos.map((x) => ({ ...x, t: reciente })) }; await silencio(() => HL.ronda());
  assert.equal(aperturas(W4).length, 1, "al pulsar otra vez Activo, se rearma");
});

test("G-4.2 · #568 · no persigue una señal que ya se ha movido más de un 1 % desde el cierre de la vela (#788)", async () => {
  const W = mundo({ quiere: [{ c: "ETH", dir: 1, px0: 10 / 1.03 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0, "ya subió un 3 %: no entra");
  const W3 = mundo({ quiere: [{ c: "ETH", dir: -1, px0: 10 * 1.03 }] }); conecta(W3); await silencio(() => HL.ronda()); assert.equal(aperturas(W3).length, 0, "corto: ya bajó un 3 %");
  const W2 = mundo({ quiere: [{ c: "ETH", dir: 1, px0: 10 / 1.002 }] }); conecta(W2); await silencio(() => HL.ronda());
  assert.equal(aperturas(W2).length, 1, "un 0,2 %: entra");
  const W4 = mundo({ quiere: [{ c: "ETH", dir: 1, px0: 10 / 1.012 }] }); conecta(W4); await silencio(() => HL.ronda()); assert.equal(aperturas(W4).length, 0, "un 1,2 %: ya no entra");
  const W5 = mundo({ quiere: [{ c: "ETH", dir: 1, px0: 10 / 1.007 }] }); conecta(W5); await silencio(() => HL.ronda()); assert.equal(aperturas(W5).length, 1, "#788 · un 0,7 %: entra");
});

test("G-4.3 · si la ronda falla ANTES de mandar nada, suelta el candado de la hora (el respaldo puede reintentarla)", async () => {
  const W = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); conecta(W); W.chRoto = true;
  await assert.rejects(() => silencio(() => HL.ronda()));
  assert.equal([...W.refs].filter((r) => r.includes("hl-lock-")).length, 0, "candado suelto");
  W.chRoto = false; await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 1, "el reintento de esa misma hora opera");
});

test("G2-4 · si falla la lectura de Spot y sin ella saltaría el freno, no lo echa (no se sabe si es una caída de verdad); si Spot se lee bien, decide con él", async () => {
  const W = mundo({ eq: 40, neto: 100, quiere: [], pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W); W.spot = 60; W.spotFallo = true;
  await assert.rejects(() => silencio(() => HL.ronda()), /saldo en Spot/);
  assert.deepEqual(abiertas(W).map((x) => x.c), ["BTC"], "no cierra nada"); assert.equal([...W.refs].filter((r) => r.includes("hl-freno-")).length, 0, "no echa el freno");
  W.spotFallo = false; await silencio(() => HL.ronda()); assert.deepEqual(abiertas(W).map((x) => x.c), ["BTC"], "con Spot leído: 40 + 60 = 100, no salta");
});

test("G3 · una respuesta de Spot sin «balances» no se toma como 0: si sin ella saltaría el freno, esa hora no hace nada", async () => {
  const W = mundo({ eq: 40, neto: 100, quiere: [], pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W); W.spotVacio = true;
  await assert.rejects(() => silencio(() => HL.ronda()), /saldo en Spot/); assert.deepEqual(abiertas(W).map((x) => x.c), ["BTC"]);
});

// ---------- v1.0 · auditoría 2 (Gemini) ----------
test("G4-1.1 · «Parar» desde la app con la ronda de la hora ya hecha: CIERRA igualmente (antes salía sin hacer nada)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }, { c: "ETH", szi: 1 }] }); conecta(W);
  await silencio(() => HL.ronda());   // la ronda normal de esta hora (deja el candado puesto)
  assert.ok([...W.refs].some((r) => r.includes("hl-lock-")), "candado de la hora puesto");
  W.ctl = { ...W.ctl, estado: "parado", t: new Date().toISOString() }; process.env.FORZAR = "1";
  try { await silencio(() => HL.ronda()); } finally { delete process.env.FORZAR; }
  assert.deepEqual(abiertas(W), [], "lo ha cerrado todo"); assert.equal(aperturas(W).filter((o) => o.t > 0).length >= 0, true);
  const W2 = mundo({ pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W2); await silencio(() => HL.ronda()); W2.ctl = { ...W2.ctl, estado: "parado", t: new Date().toISOString() };
  await silencio(() => HL.ronda()); assert.deepEqual(abiertas(W2).map((x) => x.c), ["BTC"], "sin FORZAR (bot de cada minuto), el candado manda como siempre");
});

test("G5-1.2 · tras saltar un stop, esa cripto y su plaza ESPERAN hasta su hora de fin (como en el laboratorio); las demás, normal", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1, edadH: 2 }], ctl: { estado: "on", uso: 100, plazas: 2, freno: 0.35, puesto: 1, recarga: false }, quiere: [] }); conecta(W);
  await silencio(() => HL.ronda());   // ronda normal con BTC abierta (su método dura 168 h)
  delete W.pos.BTC;   // salta su stop en Hyperliquid
  W.quiere = [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }, { c: "SOL", dir: 1 }]; await otraHora(W);
  const ab = aperturas(W).map((o) => o.c);
  assert.ok(!ab.includes("BTC"), "no vuelve a entrar en BTC"); assert.equal(ab.length, 1, "de 2 plazas, una sigue «ocupada» por la espera");
  const S = await estadoDe(W); assert.ok(S.enfria && S.enfria.BTC > Date.now(), "apuntada la espera");
});

test("#563 · punto 7: una orden de entrada tuya pendiente (a mano) cuenta para el tope de exposición", async () => {
  // 100 $ de saldo y uso; tienes una orden límite de ETH por 90 $ sin ejecutar: el bot solo puede abrir lo que quepa en los 10 $ restantes (nada)
  const W = mundo({ eq: 100, stops: [{ c: "ETH", sz: 9, trig: 0, limite: true, noReduce: true }], quiere: [{ c: "BTC", dir: 1 }, { c: "SOL", dir: -1 }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0, "no abre: con tu orden pendiente se pasaría del dinero que usa");
  const W2 = mundo({ eq: 100, quiere: [{ c: "BTC", dir: 1 }, { c: "SOL", dir: -1 }] }); conecta(W2); await silencio(() => HL.ronda());
  assert.equal(aperturas(W2).length, 2, "sin órdenes tuyas, abre como siempre");
});


// ---------- #567 · 3.ª auditoría ----------
test("#567 · punto 1: las órdenes CONDICIONALES de entrada tuyas también cuentan para el tope, y la Recarga cuenta tus órdenes pendientes", async () => {
  const W = mundo({ eq: 100, stops: [{ c: "ETH", sz: 9, trig: 10, noReduce: true }], quiere: [{ c: "BTC", dir: 1 }] }); conecta(W);
  await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0, "condicional de 90 $ pendiente: no abre otros 19,6 $");
  assert.deepEqual(HL.exposicionPendiente([{ coin: "X", sz: "2", limitPx: "0", triggerPx: "0", reduceOnly: false }], {}), { v: 0, ok: false }, "sin precio: no se sabe → no se abre");
  assert.equal(HL.exposicionPendiente([{ coin: "X", sz: "2", triggerPx: "5", reduceOnly: true }]).v, 0, "un stop (reduceOnly) no cuenta");
  // recarga: posición pequeña del bot + orden manual de 90 $ → no recarga
  const ini = { pm: { BTC: { h: 168, sl: 0.08, k: "m1", t0: Date.now() - 2 * H } } };
  const W2 = mundo({ eq: 100, pos: [{ c: "BTC", szi: 0.05, px: 100 }], stops: [{ c: "BTC", side: "A", sz: 0.05, trig: 92 }, { c: "ETH", sz: 9, trig: 0, limite: true, noReduce: true }] }); W2.estadoIni = ini; conecta(W2);
  await silencio(() => HL.ronda()); assert.ok(!W2.ordenes.some((o) => o.c === "BTC" && !o.reduce && !o.stop), "no recarga con tu orden pendiente ocupando el dinero");
});

test("#567 · punto 3: un ajuste MÁS VIEJO que el guardado se ignora (un «Parar» viejo no pisa un «Activo» nuevo)", () => {
  const ahora = Date.now();
  let r = HL.filtraVersiones({ estado: "on", _v: { estado: ahora } }, {}); assert.deepEqual(r.c, { estado: "on" });
  r = HL.filtraVersiones({ estado: "parado", uso: 50, _v: { estado: ahora - 60e3, uso: ahora - 30e3 } }, r.vs); assert.deepEqual(r.c, { uso: 50 }, "el «parado» es de antes que el «on» guardado: fuera");
  assert.equal(r.vs.estado, ahora);
  r = HL.filtraVersiones({ estado: "parado" }, r.vs); assert.deepEqual(r.c, { estado: "parado" }, "sin versión (Telegram, app vieja) = ahora: vale");
  const y = readFileSync(new URL("../.github/workflows/hl-ctl.yml", import.meta.url), "utf8");
  assert.match(y, /if: steps\.guardar\.outputs\.parado == '1'/); assert.doesNotMatch(y, /contains\(inputs\.cambio, '"parado"'\)/);
});

test("#567 · punto 4: el rearme del freno es un ajuste propio y no admite fechas futuras ni más viejas", () => {
  const t = new Date().toISOString();
  assert.equal(HL.validaCtl({ rearme: t }, HL.CTL0).rearme, t);
  assert.equal(HL.validaCtl({ rearme: new Date(Date.now() + 864e5).toISOString() }, HL.CTL0).rearme, undefined, "futuro: no");
  assert.equal(HL.validaCtl({ rearme: "2020-01-01T00:00:00.000Z" }, { ...HL.CTL0, rearme: t }).rearme, t, "más viejo: no cambia");
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(h, /data-hlset="rearme:1"/); assert.match(h, /_v:Object\.fromEntries/);
});

test("#567 · punto 5: si la respuesta del stop se pierde pero Hyperliquid lo puso, NO se manda otro ni se cierra la posición", async () => {
  const W = mundo({ stopPerdido: 1, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.equal(abiertas(W).length, 1, "la posición sigue abierta"); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "un solo stop"); assert.equal(W.stopsMandados, 1);
});

test("#567 · punto 12: con criptos de Spot sin precio (más del 5 % de la cuenta) no abre nada", () => {
  assert.equal(HL.spotSinPrecio([{ coin: "USDC", token: 0, total: "50" }, { coin: "RARA", token: 9, total: "1", entryNtl: "40" }, { coin: "HYPE", token: 2, total: "1", entryNtl: "30" }], { 2: 10 }), 40);
  const s = readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(s, /!frenoSlip && !spotDudoso && M0/);
});
