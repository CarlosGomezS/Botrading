// #580 · ✋ «Cerrar todo» al momento y botón «Cerrar» por posición; 🗓️ días en el podio; podio sin dos variantes de la misma receta.
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba";
process.env.GITHUB_REPOSITORY = "prueba/repo";
process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba";
process.env.HL_AGENT_KEY = "1".repeat(64);
process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, abiertas, silencio } = await import("./hl-mundo.mjs");
const { encrypt } = await import("../runner/real-cfg.mjs");
const firmada = async (ctl_t, pw = process.env.REAL_VIEW_PASS) => JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "ronda", ctl_t, t: new Date().toISOString() }), pw)) });

// GitHub que tarda en enseñar lo recién guardado por raw (lo que pasó el 11/12): raw devuelve el ajuste VIEJO; la API, el nuevo (tras «n» lecturas)
function ctlConRetraso(W, viejo, nuevo, apiTardaN = 0) { const f0 = W.fetch; let api = 0; W.lecturasApi = 0;
  W.fetch = async (url, init) => { const u = String(url), j = (x) => ({ ok: true, status: 200, json: async () => x, text: async () => JSON.stringify(x) });
    if (u.includes("raw.githubusercontent.com") && u.includes("/hl-ctl/")) return j(viejo);
    if (u.includes("api.github.com") && u.includes("/contents/ctl.json")) { W.lecturasApi++; return j(api++ < apiTardaN ? viejo : nuevo); }
    return f0(url, init); }; HL.deps.fetch = W.fetch; }

test("«Cerrar todo»: la ronda que lanza el botón lee el «parado» recién guardado aunque raw siga enseñando «activo» (antes no cerraba hasta la hora siguiente)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }, { c: "ETH", szi: 1 }] }); conecta(W);
  const viejo = { ...W.ctl, t: new Date(Date.now() - 3600e3).toISOString() }, nuevo = { ...W.ctl, estado: "parado", t: new Date().toISOString() };
  ctlConRetraso(W, viejo, nuevo, 2); process.env.FORZAR = "1"; process.env.ORDEN = await firmada(nuevo.t);   /* #621 · la hora va firmada */
  try { await silencio(() => HL.ronda()); } finally { delete process.env.FORZAR; delete process.env.ORDEN; }
  assert.deepEqual(abiertas(W), [], "lo ha cerrado todo en ESTA ronda"); assert.ok(W.lecturasApi >= 3, "ha esperado a ver el guardado nuevo");
  assert.ok(W.ordenes.filter((o) => !o.stop).every((o) => o.reduce), "solo órdenes de reducir");
});

test("guardar un ajuste parte de lo último guardado (API), no de una copia vieja de raw: no se pierde el cambio anterior", async () => {
  const W = mundo({}); conecta(W); const viejo = { ...W.ctl, uso: 100, t: new Date(Date.now() - 60e3).toISOString() }, nuevo = { ...W.ctl, uso: 50, t: new Date().toISOString() };
  ctlConRetraso(W, viejo, nuevo); const lc = await HL.leeCtl(); assert.equal(lc.ok, true); assert.equal(lc.ctl.uso, 50);
});

const orden = async (o, pw = process.env.REAL_VIEW_PASS) => JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify(o), pw)) });

test("✋ botón «Cerrar» de UNA posición: cierra solo esa (solo reducir, tamaño exacto), quita SU stop del bot y deja las demás", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }, { c: "ETH", szi: -1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }, { c: "ETH", sz: 1, trig: 10.8, side: "B" }] }); conecta(W);
  process.env.ORDEN = await orden({ tipo: "cerrar", cs: ["BTC"], t: new Date().toISOString() });
  try { const r = await silencio(() => HL.cierraManual()); assert.equal(r.cerradas, 1); assert.equal(r.quedan, 0); } finally { delete process.env.ORDEN; }
  assert.deepEqual(abiertas(W).map((x) => x.c), ["ETH"], "la otra sigue abierta");
  const o = W.ordenes.filter((x) => !x.stop); assert.equal(o.length, 1); assert.equal(o[0].reduce, true); assert.equal(o[0].sz, 0.1); assert.equal(o[0].compra, false);
  assert.deepEqual(W.stops.map((s) => s.coin), ["ETH"], "el stop de BTC (del bot) se ha quitado; el de ETH sigue");
  assert.ok(W.avisos.some((t) => /cierre manual hecho/.test(t)));
});

test("✋ una orden en CLARO, vieja (más de 15 min) o con otra contraseña NO cierra nada", async () => {
  for (const mala of [JSON.stringify({ tipo: "cerrar", cs: ["BTC"], t: new Date().toISOString() }), await orden({ tipo: "cerrar", cs: ["BTC"], t: new Date(Date.now() - 20 * 60e3).toISOString() }), await orden({ tipo: "cerrar", cs: ["BTC"], t: new Date().toISOString() }, "otra-clave")]) {
    const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }] }); conecta(W); process.env.ORDEN = mala;
    try { await assert.rejects(() => silencio(() => HL.cierraManual())); } finally { delete process.env.ORDEN; }
    assert.equal(W.ordenes.length, 0); assert.deepEqual(abiertas(W).map((x) => x.c), ["BTC"]); }
});

test("✋ si la posición ya no estaba, no manda nada y lo dice", async () => {
  const W = mundo({ pos: [{ c: "ETH", szi: 1 }] }); conecta(W); process.env.ORDEN = await orden({ tipo: "cerrar", cs: ["BTC"], t: new Date().toISOString() });
  try { const r = await silencio(() => HL.cierraManual()); assert.equal(r.noEstaba, 1); } finally { delete process.env.ORDEN; }
  assert.equal(W.ordenes.length, 0); assert.ok(W.avisos.some((t) => /ya no estaba/.test(t)));
});

test("tras «Cerrar y no volver a entrar en 24 h», la ronda siguiente no vuelve a entrar (#600: con «Cerrar y seguir» sí, ver espera-600)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1, edadH: 2 }], quiere: [] }); conecta(W); await silencio(() => HL.ronda());
  process.env.ORDEN = await orden({ tipo: "cerrar", cs: ["BTC"], t: new Date().toISOString(), veto: true }); try { await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  for (const r of [...W.refs]) if (r.includes("hl-lock-")) W.refs.delete(r); W.guardado.t = new Date(Date.now() - 2 * 3600e3).toISOString(); W.quiere = [{ c: "BTC", dir: 1 }];
  await silencio(() => HL.ronda()); assert.deepEqual(abiertas(W), [], "BTC espera hasta su hora");
});

test("🗓️ días en el podio: la fecha de entrada se conserva entre rondas y un método nuevo empieza hoy", async () => {
  const W = mundo({ quiere: [] }); conecta(W); await silencio(() => HL.ronda());
  const { decrypt } = await import("../runner/real-cfg.mjs"), lee = async () => JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));
  const S1 = await lee(); assert.ok(S1.podioDesde && S1.podioDesde.m1, "apunta desde cuándo sigue al método");
  const viejo = new Date(Date.now() - 5 * 864e5).toISOString(); S1.podioDesde.m1 = viejo; W.guardado = { enc: 1, t: new Date(Date.now() - 2 * 3600e3).toISOString(), ...(await encrypt(JSON.stringify(S1), process.env.REAL_VIEW_PASS)) };
  for (const r of [...W.refs]) if (r.includes("hl-lock-")) W.refs.delete(r); await silencio(() => HL.ronda()); assert.equal((await lee()).podioDesde.m1, viejo, "no se reinicia mientras siga");
});

test("🏆 podio especulativo: dos variantes de la misma receta («X» y «X + Carry Cross») ya no ocupan dos puestos", () => {
  const b = (r) => ({ ret: r, n: 59, pf: 2, dd: 0.07 }), o = (r) => ({ ret: r / 2, n: 30, pf: 1.5 }), tb = new Date().toISOString();
  const L = [{ v: 470, tb, n: "🤖 «Ruptura NY» + 🤖 «Spectral»", g: { a: 1, ia: "x" }, a: { ret: 2 }, b: b(0.41), o: o(0.41) }, { v: 470, tb, n: "🤖 «Ruptura NY + Carry Cross» + 🤖 «Spectral Volatil", g: { a: 2, ia: "y" }, a: { ret: 2 }, b: b(0.405), o: o(0.405) },
    { v: 470, tb, n: "🧠 Corto tras tirón", g: { a: 3 }, a: { ret: 2 }, b: b(0.37), o: o(0.37) }, { v: 470, tb, n: "RSI rebote 14", g: { a: 4 }, a: { ret: 1 }, b: b(0.2), o: o(0.2) }];
  assert.equal(HL.ideaEsp(L[0]), HL.ideaEsp(L[1]));
  assert.deepEqual(HL.eligeEspeculativos(L, 3).map((x) => x.g.a), [1, 3, 4]);
  assert.deepEqual(HL.eligeEspeculativos(L, 3, () => true, ["esp:" + JSON.stringify(L[1].g)]).map((x) => x.g.a).length, 3);
});

test("la app: botón «Cerrar esta» en cada posición con orden cifrada a hl-orden.yml; «Cerrar todo» va por hl-orden.yml con la hora del guardado", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), ctl = readFileSync(new URL("../.github/workflows/hl-ctl.yml", import.meta.url), "utf8"), yo = readFileSync(new URL("../.github/workflows/hl-orden.yml", import.meta.url), "utf8");
  assert.match(h, /data-hlcierra="'\+esc\(p\.c\)/); assert.match(h, /async function hlCierra\(cs,veto\)\{[\s\S]{0,400}await encrypt\(JSON\.stringify\(\{tipo:"cerrar",cs,veto:veto===true,t:/); assert.match(h, /globalThis\.encrypt=encrypt;/);
  assert.match(h, /idea=x=>String\(x\.n\)\.replace\(\/\[«»\]\/g,""\)/, "la app elige el podio igual que el bot");
  assert.match(ctl, /workflows\/hl-orden\.yml\/dispatches"[^\n]*inputs\[orden\]=\$ORDEN/); assert.match(ctl, /ORDEN: \$\{\{ steps\.guardar\.outputs\.orden \}\}/);   /* #621 · firmada */ assert.doesNotMatch(yo, /concurrency:/, "no hace cola detrás de la ronda programada");
  assert.match(yo, /ronda\|cierra\|levanta\|revisa\|stop\) ;;/);   /* #598 · + quitar bloqueos */ assert.match(yo, /ORDEN: \$\{\{ inputs\.orden \}\}/);
});

// ---------- #581 ----------
test("#583 · 🎯 podio por CONFIANZA: tiene que ganar en las DOS mitades (antes del examen y en el examen); cuenta la peor y menos con pocas operaciones", () => {
  const tb = new Date().toISOString(), m = (n, b6, oc, on = 30) => ({ v: 470, tb, n, g: { a: n }, a: { ret: 1 }, b: { ret: b6, n: 60, pf: 2, dd: 0.1 }, o: { ret: oc, n: on, pf: oc > 0 ? 1.5 : 0.8 } });
  // datos reales del 13/12: «Corto tras tirón» va genial en el examen (+32 %) pero PERDÍA los 3 meses de antes → fuera
  const L = [m("Separación", 0.404, 0.172, 34), m("Aceleración", 0.6, 0.122, 34), m("CortoEma", 0.236, 0.171, 89), m("CortoTirón", 0.155, 0.322, 52), m("Ruptura", 0.41, -0.11), m("Pocas", 0.5, 0.3, 12)];
  assert.deepEqual(HL.eligeEspeculativos(L, 3).map((x) => x.n), ["Separación", "Aceleración", "CortoEma"]);
  assert.equal(HL.ocultoOk(L[3]), false, "pierde antes del examen: no entra aunque gane mucho en él");
  const a = HL.confianza(m("X", 0.3, 0.14, 90)), b = HL.confianza(m("X", 0.3, 0.14, 20)); assert.ok(a > b * 1.5, "las mismas cifras con más operaciones dan más confianza");
  const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(H, /function conf0\(x\)\{const m=mitades\(x\),n=\+\(\(x&&x\.o&&x\.o\.n\)\|\|0\);return m\?Math\.min\(m\.antes,m\.examen\)\*\(n\/\(n\+30\)\)/);
});
test("#581 · la tarjeta de cada posición cierra bien sus cajas (antes cada una quedaba dentro de la anterior)", () => {
  const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"), i = H.indexOf("h+='<div class=\"hx-card\"><div class=\"hx-row\">"), j = H.indexOf("/* #581 · antes faltaba cerrar esta caja", i), t = H.slice(i, j);
  assert.ok(i > 0 && j > i); assert.equal((t.match(/<div/g) || []).length, (t.match(/<\/div>/g) || []).length);
});

test("#621 · una hora de guardado SIN firmar (o firmada con otra contraseña) se ignora: no deja al bot sin abrir esa hora", async () => {
  for (const pon of [() => { process.env.CTL_T = new Date(Date.now() + 864e5 * 365).toISOString(); }, async () => { process.env.ORDEN = await firmada(new Date(Date.now() + 864e5 * 365).toISOString(), "del-atacante"); }]) {
    const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await pon();
    try { await silencio(() => HL.ronda()); } finally { delete process.env.CTL_T; delete process.env.ORDEN; }
    assert.ok(W.ordenes.some((o) => o.c === "BTC" && !o.reduce && !o.stop), "abre con normalidad"); }
});
