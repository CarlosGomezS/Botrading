// #599 · número propio (cloid) en cada apertura: se guarda antes de mandarla y desempata las respuestas dudosas
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, H, mundo, conecta, aperturas, silencio, otraHora } = await import("./hl-mundo.mjs");
const RC = await import("../runner/real-cfg.mjs");
const estadoDe = async (W) => JSON.parse(await RC.decrypt(W.guardado, process.env.REAL_VIEW_PASS));
const reescribe = async (W, f) => { const S = await estadoDe(W); f(S); W.guardado = { enc: 1, t: W.guardado.t, ...(await RC.encrypt(JSON.stringify(S), process.env.REAL_VIEW_PASS)) }; };

test("cada apertura lleva su número propio (0x + 32 hex), distinto en cada orden, y va como ÚLTIMA clave de la orden (así se firma)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }, { c: "ETH", dir: -1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W);
  let firmada = null; const fi0 = HL.deps.firma; HL.deps.firma = async (a, n, k) => { if (a.type === "order" && !a.orders[0].t.trigger && !a.orders[0].r) firmada = firmada || a; return fi0(a, n, k); };   // lo que se FIRMA
  await silencio(() => HL.ronda()); const ab = aperturas(W); assert.ok(ab.length >= 1);
  for (const o of ab) assert.match(String(o.cl), /^0x[0-9a-f]{32}$/); assert.equal(new Set(ab.map((o) => o.cl)).size, ab.length);
  assert.ok(firmada); assert.deepEqual(Object.keys(firmada.orders[0]), ["a", "b", "p", "s", "r", "t", "c"]);
  assert.ok(!W.ordenes.some((o) => (o.stop || o.reduce) && o.cl), "stops y cierres sin número");
});

test("el número se GUARDA antes de mandar la orden (si se corta la respuesta, la ronda siguiente sabe qué buscar)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W);
  let guardadoAntes = null; const f0 = W.fetch; W.fetch = async (u, i) => { if (i && i.body && String(i.body).includes('"type":"order"') && !guardadoAntes && W.guardado) guardadoAntes = await estadoDe(W); return f0(u, i); }; conecta(W);
  await silencio(() => HL.ronda()); const cl = aperturas(W)[0].cl;
  assert.ok(guardadoAntes && guardadoAntes.intentos.some((i) => i.c === "BTC" && i.cl === cl));
});

test("respuesta perdida + posición TUYA idéntica (mismo tamaño y minuto): con el número, NO se adopta, no se toca, y la duda se aclara", async () => {
  const W = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); await silencio(() => HL.ronda());   // una apertura normal: el historial ya enseña números
  assert.ok(W.fills.some((z) => z.cloid), "Hyperliquid devuelve el número");
  W.quiere = [{ c: "BTC", dir: 1 }]; W.manualAlAbrir = { c: "BTC", szi: "igual" }; await otraHora(W);
  let S = await estadoDe(W); assert.ok(!S.pm.BTC, "no es del bot"); assert.ok(S.ajenasPos && S.ajenasPos.BTC, "es tuya");
  assert.ok(!W.ordenes.some((o) => o.c === "BTC" && (o.stop || o.reduce)), "ni stop ni cierre en tu posición");
  await reescribe(W, (S) => { for (const i of S.intentos || []) i.t -= 10 * 60e3; }); W.quiere = [{ c: "SOL", dir: 1 }]; await otraHora(W);
  S = await estadoDe(W); assert.ok(!(S.intentos || []).some((i) => i.dudosa), "aclarada: la orden del bot no se hizo"); assert.ok(W.pos.SOL, "y vuelve a abrir");
});

test("respuesta perdida pero la orden SÍ entró: su número la demuestra y se adopta (con stop)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; W.timeoutAbrir = true; conecta(W); await silencio(() => HL.ronda());
  W.timeoutAbrir = false; W.quiere = []; await otraHora(W); const S = await estadoDe(W); assert.ok(S.pm.BTC, "es del bot");
  assert.ok(W.stops.some((s) => s.coin === "BTC"), "con stop");
});

test("si Hyperliquid NO devolviera los números, todo sigue como antes (se adopta la del bot por tamaño y hora)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; W.sinCloid = true; W.timeoutAbrir = true; conecta(W); await silencio(() => HL.ronda());
  W.timeoutAbrir = false; W.quiere = []; await otraHora(W); assert.ok((await estadoDe(W)).pm.BTC);
});

test("deIntento: sin número, vale todo; con números en el historial, solo el suyo; sin números en el historial, nunca el de OTRA orden", () => {
  const cl = "0x" + "a".repeat(32), otro = "0x" + "b".repeat(32);
  assert.equal(HL.deIntento({}, [])({ cloid: otro }), true);
  const est = HL.deIntento({ cl }, [{ cloid: otro }]); assert.equal(est({ cloid: cl }), true); assert.equal(est({}), false); assert.equal(est({ cloid: otro }), false);
  const sin = HL.deIntento({ cl }, [{}]); assert.equal(sin({}), true); assert.equal(sin({ cloid: otro }), false);
});
