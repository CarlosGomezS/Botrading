// #621 · auditoría externa (Gemini, #620): lo importante de dinero real, seguridad y laboratorio.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, H, mundo, conecta, silencio, aperturas } = await import("./hl-mundo.mjs");
const { encrypt } = await import("../runner/real-cfg.mjs");
const F = await import("../runner/formula.mjs");
const leer = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("crítico · una apertura que quizá quedó SIN stop y sin poder cerrarla: esa ronda ya no manda NADA más (tampoco recargas)", async () => {
  const W = mundo({ eq: 200, neto: 200, falloStop: 5, rompeTrasCierre: true, quiere: [{ c: "ETH", dir: 1 }], pos: [{ c: "BTC", szi: 0.2, edadH: 2 }], stops: [{ c: "BTC", side: "A", sz: 0.2, trig: 92 }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.ok(W.avisos.some((t) => /puede estar abierta SIN stop/.test(t)));
  assert.equal(W.ordenes.filter((o) => o.c === "BTC" && !o.stop && !o.reduce).length, 0, "no recarga BTC después del susto");
});

test("alto · financiación: si la página de 500 se corta en medio de una hora no se pierde ninguno; una página sin nada nuevo es un fallo", async () => {
  const t0 = Date.UTC(2026, 11, 1), filas = []; for (let h = 1; h <= 100; h++) for (const c of ["A", "B", "C", "D", "E", "F", "G"]) filas.push({ time: t0 + h * H, hash: "0x0", delta: { type: "funding", coin: c, usdc: "-0.01" } });   /* 700 pagos: 7 monedas cada hora; la página de 500 se corta en medio de una hora */
  const W = mundo({}); conecta(W); const f0 = W.fetch;
  HL.deps.fetch = W.fetch = async (u, i) => { const b = i && i.body ? JSON.parse(i.body) : null; if (b && b.type === "userFunding") { const r = filas.filter((x) => x.time >= b.startTime).slice(0, 500); return { ok: true, status: 200, json: async () => r }; } return f0(u, i); };
  const r = await HL.leeFunding("0x" + "b".repeat(40), [{ time: t0 }]); assert.equal(r && r.length, 700, "los 700 pagos, sin saltarse las monedas de la hora en la que se corta la página");
  const muchas = Array.from({ length: 500 }, (_, i) => ({ time: t0 + H, hash: "0x0", delta: { type: "funding", coin: "X" + i, usdc: "-0.01" } }));
  HL.deps.fetch = W.fetch = async (u, i) => { const b = i && i.body ? JSON.parse(i.body) : null; if (b && b.type === "userFunding") return { ok: true, status: 200, json: async () => muchas }; return f0(u, i); };
  assert.equal(await HL.leeFunding("0x" + "b".repeat(40), [{ time: t0 }]), null, "repite la misma página: no puede asegurar que esté entero");
});

test("alto · en el historial de ingresos no se juntan dos traspasos distintos del mismo instante, y una página repetida corta", async () => {
  const d = (n) => ({ type: "send", user: "0x" + "1".repeat(40), destination: "0x" + "2".repeat(40), token: "USDC", amount: String(n), usdcValue: String(n) });
  const A = [{ time: 5, hash: "0xh", delta: d(1) }, { time: 5, hash: "0xh", delta: d(2) }]; assert.equal((await HL.leeLedger("0x", async () => A)).length, 2);
  const lleno = Array.from({ length: 500 }, (_, i) => ({ time: 7, hash: "0x" + i, delta: d(i) })); assert.equal(await HL.leeLedger("0x", async () => lleno), null);
});

test("alto · financiación: una fila del día se reparte también con la operación que sigue abierta; la de cada hora, a la abierta en ese momento", () => {
  const d0 = Date.UTC(2026, 10, 1), f = (dir, sz, t) => ({ coin: "SOL", dir, side: /Open Short|Close Long/.test(dir) ? "A" : "B", startPosition: /^Close/.test(dir) ? String(/Short/.test(dir) ? -sz : sz) : "0", sz: String(sz), px: "100", time: t, closedPnl: "0", fee: "0" });
  const fills = [f("Open Short", 1, d0 + 2 * H), f("Close Short", 1, d0 + 4 * H - 30e3), f("Open Short", 1, d0 + 4 * H - 15e3)], AB = [], ops = HL.opsReales(fills, AB);
  assert.equal(ops.length, 1); assert.equal(AB.length, 1);
  const FIN = HL.financiacion(ops, [{ time: d0 + 4 * H, delta: { coin: "SOL", usdc: "0.5" } }], AB); assert.equal(FIN.get("SOL@" + (d0 + 2 * H)), 0, "el pago de las 4:00 es de la que estaba abierta a las 4:00");
  const FIN2 = HL.financiacion(ops, [{ time: d0, delta: { coin: "SOL", usdc: "1", nSamples: 24 } }], AB); assert.ok(FIN2.get("SOL@" + (d0 + 2 * H)) < 0.5, "no se carga el día entero a la cerrada");
  const app = leer("index.html"); assert.match(app, /if\(cur\)abiertas\.push\(\{\.\.\.cur,t1:Date\.now\(\),abierta:1\}\)/); assert.match(app, /ops\.find\(o=>t>=o\.t0&&t<=o\.t1\)\|\|ops\.find\(o=>!o\.abierta/);
});

test("alto · tocar Pausa (o cualquier ajuste) ya NO adopta tus posiciones manuales; solo el botón «🤝 Son del bot»", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], sinEstado: true }); W.estadoIni = { pm: {}, misStops: [], ajenasPos: { BTC: new Date(Date.now() - 3 * H).toISOString() } };
  W.ctl = { ...W.ctl, estado: "pausa", t: new Date().toISOString() }; W.lab = { aprobadas: [{ g: { a: 0, f: 0, h: 24, sl: 0 }, n: "m", k: "m1" }], criptos: ["BTC"] }; conecta(W);
  await silencio(() => HL.ronda()); assert.equal(W.stops.filter((s) => s.coin === "BTC").length, 0, "no le pone stop: sigue siendo tuya");
  assert.equal(HL.validaCtl({ adopta: new Date().toISOString() }).adopta != null, true); assert.equal(HL.validaCtl({ adopta: new Date(Date.now() + 864e5).toISOString() }).adopta, undefined, "no futura");
  const app = leer("index.html"); assert.match(app, /data-hlset="adopta:1"/); assert.match(app, /val=key==="rearme"\|\|key==="adopta"\?new Date\(\)\.toISOString\(\)/);
});

test("alto · los métodos apartados se quitan ANTES de elegir los 3 del podio especulativo", () => {
  assert.match(leer("runner/hl-real.mjs"), /eligeEspeculativos\(\[\.\.\.\(L\.casi \|\| \[\]\), \.\.\.cI\]\.filter\(delModo\)\.filter\(\(y\) => \{ const f = fuera\(\{ k: y\.ik \|\| identEsp\(y\) \}\)/);
});

test("seguridad · «Copiar claves» y la hora de «Parar» solo con tu contraseña; la copia no borra marcas que importan; restaurar comprueba antes y no corta rondas de dinero real", async () => {
  assert.match(leer("runner/copiar-claves.mjs"), /abreOrden\(process\.env\.ORDEN, \[process\.env\.REAL_VIEW_PASS, process\.env\.REAL_VIEW_PASS_OLD\], \["copiar-claves"\]\)/);
  assert.doesNotMatch(leer(".github/workflows/copiar-claves.yml"), /inputs\.destino|inputs\.chat/); assert.match(leer("index.html"), /encrypt\(JSON\.stringify\(\{tipo:"copiar-claves",destino:dst/);
  assert.match(leer(".github/workflows/copia.yml"), /hl-veto-\*\|hl-freno-\*\|hl-sigue-\*\|hl-mx\|hl-mx-\*\) continue;;/);
  const r = leer(".github/workflows/restaurar.yml"); assert.ok(r.indexOf("- name: Comprobar la fecha") < r.indexOf("- name: Parar los laboratorios")); assert.doesNotMatch(r, /for w in [^;]*(meme|hl-real|hl-orden)\.yml/);
  assert.match(r, /registro\|aportes\|terminal-\.\*/);
  process.env.CTL_T = "2099-01-01T00:00:00Z"; assert.equal(await silencio(() => HL.ctlTFirmado()), null); delete process.env.CTL_T;
  process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "ronda", ctl_t: "2026-12-16T10:00:00.000Z", t: new Date().toISOString() }), "clave-de-prueba")) });
  assert.equal(await HL.ctlTFirmado(), "2026-12-16T10:00:00.000Z"); delete process.env.ORDEN;
});

test("seguridad · la app ya no entra con cualquier contraseña si GitHub no responde, y pdf.js y los gráficos van desde la propia web", () => {
  const app = leer("index.html"); assert.match(app, /else if\(!\(window\.__CLOUD&&__CLOUD\.hasEnc&&__CLOUD\.hasEnc\(\)\)&&NUEVA\)red=true\}catch\(e\)\{globalThis\.__errC&&__errC\(e,"login"\)\}/);
  assert.doesNotMatch(app, /cdnjs\.cloudflare\.com\/ajax\/libs\/pdf\.js|unpkg\.com\/lightweight/); assert.match(app, /vendor\/pdfjs-3\.11\.174\/pdf\.min\.js/); assert.ok(leer("vendor/pdfjs-3.11.174/pdf.worker.min.js").length > 1e6);
});

test("laboratorio · el vigilante vuelve a funcionar; un método aprobado no cambia solo; la IA no pisa una receta que ya existía", async () => {
  const v = leer("runner/vigia.sh"); assert.match(v, /\n  wf=\$\{par%%:\*\}; lim=\$\{par##\*:\}/); assert.match(v, /"investigador\.yml:420"/);
  assert.match(leer("runner/caza-lab.mjs"), /if \(z\.iab\) \{ const j = iaIdx\.get\(z\.iab\); if \(j == null\) return null; z\.b = j; \}/);
  const { fusiona } = await import("../runner/ia-lab.mjs"); const vieja = { id: "ia_1", nombre: "la de antes", idea: "x" }, nueva = { id: "ia_1", nombre: "otro nombre", idea: "y" };
  assert.equal(fusiona([nueva, { id: "ia_2", nombre: "n" }], [vieja], null).find((r) => r.id === "ia_1").nombre, "la de antes");
});

test("regla B · el VWAP vale (precio / VWAP no tiene unidades) y lo que se descarta por niveles ya no se llama «repetida»", () => {
  const S = (x) => ["s", x], vw = ["/", ["suma", ["*", S("cierre"), S("volumen")], 24], ["suma", S("volumen"), 24]];
  assert.ok(F.sinNiveles(["/", S("cierre"), vw])); assert.ok(F.sinNiveles(["/", ["-", S("cierre"), vw], vw])); assert.ok(!F.sinNiveles(vw)); assert.ok(!F.sinNiveles(["/", S("cierre"), S("btc")]));
  assert.match(leer("runner/investigador.mjs"), /niveles \? "descartada sin probar: compara NIVELES de precio/); assert.match(leer("runner/aporta.mjs"), /REGLA OBLIGATORIA: la fórmula FINAL tiene que ser un número sin unidades/);
});

test("app · el stop de cada posición es un stop de verdad (un take profit no lo tapa ni se hace pasar por él)", () => {
  const app = leer("index.html"); assert.doesNotMatch(app, /if\(o\.isTrigger&&\+o\.triggerPx>0\)L\.stops\[o\.coin\]=\+o\.triggerPx/);
  assert.match(app, /L\.stops=\{\};for\(const p of L\.pos\)\{const z=hlStop\(\{c:p\.c,lado:p\.lado,sz:p\.sz,v:p\.v,pnl:p\.pnl,entrada:p\.ent\},L\.oo,0\);if\(z&&z\.real\)L\.stops\[p\.c\]=z\.tp\}/);
});

test("#624 · la app nueva reenvía los ajustes que GitHub no guardó", () => {
  const h = leer("index.html"), a = h.indexOf('<script id="hl-app">'); assert.match(h.slice(a), /MM\.hlCtl=c;if\(typeof hlPendRevisa==="function"\)await hlPendRevisa\(\)/);
});
