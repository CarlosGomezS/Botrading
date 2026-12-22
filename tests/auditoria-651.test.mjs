// #651 · 🔧 auditoría de código:
//   · FILTROS de tendencia (media 200 h BTC y media 100 h cripto) funcionan con Uint8Array (antes boolean === 0/1 daba siempre false)
//   · velasNecesarias pide 2.640 h también para las familias diarias de #650 sin trailing y el filtro BTC 100 días
//   · los cierres por giro de tendencia (giros) se ejecutan también en pausa (sin abrir nada nuevo)
//   · trailing del laboratorio (no Tendencia lenta) cierra al tope de 30 días (maxH = 720 h)
//   · stopProtege / stopCubre reconocen stops de trailing en ganancias (con mid)
//   · formula.mjs sinNiveles cierra la fuga con suma/+/neg/abs sobre log(precio)
//   · opsReales apunta vs/qs al cerrar en un fill que da la vuelta
//   · index.html y caza-lab.mjs: dmin en la píldora de cuarentena, clave1 @v2 y esc en el examen hacia delante
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const H2 = await import("../runner/caza-hl2.mjs");
const F = await import("../runner/formula.mjs");
const { HL, mundo, conecta, silencio, aperturas } = await import("./hl-mundo.mjs");
const { decrypt } = await import("../runner/real-cfg.mjs");
const estadoDe = async (W) => JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));
const H = 3600e3;

test("FILTROS · media 200 h BTC y media 100 h propia funcionan con Uint8Array (0/1)", () => {
  const X = { btcUp: new Uint8Array([1, 0]), up: { ETH: new Uint8Array([1, 0]) }, btcUp100: new Uint8Array([1, 0]) };
  const fBtc = H2.FILTROS["a favor de BTC (media 200 h)"];
  const fProp = H2.FILTROS["a favor de la propia cripto (media 100 h)"];
  assert.equal(fBtc(1, 0, X, "ETH"), true); assert.equal(fBtc(-1, 0, X, "ETH"), false);
  assert.equal(fBtc(-1, 1, X, "ETH"), true); assert.equal(fBtc(1, 1, X, "ETH"), false);
  assert.equal(fProp(1, 0, X, "ETH"), true); assert.equal(fProp(-1, 0, X, "ETH"), false);
  assert.equal(fProp(-1, 1, X, "ETH"), true); assert.equal(fProp(1, 1, X, "ETH"), false);
});

test("velasNecesarias · pide 2.640 h para familias diarias de #650 sin trailing y filtro BTC 100 días", () => {
  const S = H2.senales({});
  const iHor = S.findIndex((x) => x.fam === "RSI rebote");
  const iRsiD = S.findIndex((x) => x.fam === "RSI corto a favor de tendencia (diario)");
  assert.ok(iHor >= 0 && iRsiD >= 0);
  assert.equal(HL.velasNecesarias({ x: { g: { a: iHor, f: "sin filtro", h: 24, sl: 0 } } }), 1200);
  assert.equal(HL.velasNecesarias({ x: { g: { a: iRsiD, f: "sin filtro", h: 72, sl: 0 } } }), 2640, "familia diaria sin trailing");
  assert.equal(HL.velasNecesarias({ x: { g: { a: iHor, f: "a favor de BTC (media de 100 días)", h: 24, sl: 0 } } }), 2640, "filtro BTC 100 días");
  assert.equal(HL.velasNecesarias({ x: { g: { a: iHor, f: "sin filtro", h: 0, sl: 0, tr: 3 } } }), 2640, "con trailing");
});

test("giros · cierra una posición lenta al girar la tendencia aunque el bot esté en PAUSA (sin abrir nada)", async () => {
  const lenta = { h: 0, sl: 0, tr: 3 };
  const W = mundo({ eq: 100, neto: 100, ctl: { estado: "pausa" }, pos: [{ c: "ETH", szi: 2, px: 10, edadH: 50 }], quiere: [{ c: "SOL", dir: 1, g: lenta, k: "m1", atr: 0.05 }] });
  W.estadoIni.pm.ETH = { h: 0, sl: 0, tr: 3, atr: 0.05, ext: 10, px0: 10, lado: 1, k: "m1", t0: Date.now() - 50 * H };
  W.giros = [{ c: "ETH", dir: -1, k: "m1" }];
  conecta(W);
  HL.deps.metodo = async () => ({ x: { g: lenta, n: "Tendencia lenta · trailing 3 ATR", k: "m1" }, IA: [], U: ["BTC", "ETH", "SOL"], autorizado: true, tend: true });
  await silencio(() => HL.ronda());
  assert.ok(W.ordenes.some((o) => o.reduce && !o.stop && o.c === "ETH"), "cierra ETH por giro incluso en pausa");
  assert.equal(aperturas(W).length, 0, "en pausa no abre SOL");
});

test("trailing del laboratorio guarda maxH = 720 y cierra al límite de 30 días; Tendencia lenta no lleva tope", async () => {
  const lenta = { h: 0, sl: 0, tr: 3 };
  const W = mundo({ eq: 100, neto: 100, quiere: [{ c: "ETH", dir: 1, g: lenta, k: "m1", atr: 0.05 }] });
  conecta(W);
  HL.deps.metodo = async () => ({ x: { g: lenta, n: "Lab trailing", k: "m1" }, IA: [], U: ["BTC", "ETH"], autorizado: true });
  await silencio(() => HL.ronda());
  const S = await estadoDe(W);
  assert.equal(S.pm.ETH.maxH, 720, "método trailing del laboratorio guarda tope de 30 días");

  const W2 = mundo({ eq: 100, neto: 100, pos: [{ c: "ETH", szi: 2, px: 10, edadH: 720 }], quiere: [] });
  W2.estadoIni.pm.ETH = { h: 0, sl: 0, tr: 3, atr: 0.05, ext: 10, px0: 10, maxH: 720, lado: 1, k: "m1", t0: Date.now() - 720 * H };
  conecta(W2);
  HL.deps.metodo = async () => ({ x: { g: lenta, n: "Lab trailing", k: "m1" }, IA: [], U: ["BTC", "ETH"], autorizado: true });
  await silencio(() => HL.ronda());
  assert.ok(W2.ordenes.some((o) => o.reduce && !o.stop && o.c === "ETH"), "cierra a las 720 h por maxH");
  assert.ok(W2.avisos.some((t) => /límite de 30 días/.test(t)));

  const Wt = mundo({ eq: 100, neto: 100, quiere: [{ c: "ETH", dir: 1, g: lenta, k: "tendencia-20-100", atr: 0.05 }] });
  conecta(Wt);
  HL.deps.metodo = async () => ({ x: { g: lenta, n: "Tendencia lenta", k: "tendencia-20-100" }, IA: [], U: ["BTC", "ETH"], autorizado: true, tend: true });
  await silencio(() => HL.ronda());
  assert.equal((await estadoDe(Wt)).pm.ETH.maxH, undefined, "Tendencia lenta no lleva tope de 30 días");
});

test("stopProtege / stopCubre · reconocen un stop de trailing en ganancias (largo y corto)", () => {
  const I = { szd: 3 };
  const pL = { szi: "0.1", entryPx: "100" }, oL = { isTrigger: true, orderType: "Stop Market", reduceOnly: true, side: "A", sz: "0.1", triggerPx: "120" };
  assert.equal(HL.stopProtege(oL, pL, 140), true, "largo en ganancia (mid 140, stop 120) protege");
  assert.equal(HL.stopCubre(oL, pL, I, 140), true);
  assert.equal(HL.stopProtege(oL, pL, 115), false, "stop por encima del precio actual no protege");
  const pS = { szi: "-0.1", entryPx: "100" }, oS = { isTrigger: true, orderType: "Stop Market", reduceOnly: true, side: "B", sz: "0.1", triggerPx: "80" };
  assert.equal(HL.stopProtege(oS, pS, 65), true, "corto en ganancia (mid 65, stop 80) protege");
  assert.equal(HL.stopCubre(oS, pS, I, 65), true);
  assert.equal(HL.stopProtege(oS, pS, 85), false, "corto con stop por debajo del precio actual no protege");
});

test("formula.mjs · sinNiveles bloquea suma/+/neg/abs sobre log(precio) y permite diferencias de log válidas", () => {
  const P = ["s", "cierre"], LP = ["log", P];
  assert.equal(F.sinNiveles(["-", ["+", LP, LP], LP]), false, "log(P)+log(P)-log(P) = log(P) tiene nivel");
  assert.equal(F.sinNiveles(["-", ["suma", LP, 24], LP]), false, "suma24(log(P))-log(P) = 23*log(P) tiene nivel");
  assert.equal(F.sinNiveles(["-", ["neg", LP], LP]), false, "-log(P)-log(P) = -2*log(P) tiene nivel");
  assert.equal(F.sinNiveles(["-", ["abs", LP], LP]), false, "|log(P)|-log(P) tiene nivel");
  assert.equal(F.sinNiveles(["-", LP, ["retraso", LP, 24]]), true, "log(P/P_-24) es adimensional");
  assert.equal(F.sinNiveles(["-", LP, ["media", LP, 24]]), true, "log(P) - media(log(P)) es adimensional");
  assert.equal(F.sinNiveles(["log", ["/", P, ["media", P, 24]]]), true, "log(P/media(P)) es adimensional");
});

test("opsReales · en un fill que da la vuelta (vuelta) apunta vs y qs del tramo cerrado", () => {
  const fills = [
    { coin: "ETH", side: "B", startPosition: "0", sz: "2", px: "100", closedPnl: "0", fee: "0.1", time: 1000 },
    { coin: "ETH", side: "A", startPosition: "2", sz: "4", px: "110", closedPnl: "20", fee: "0.2", time: 5000 },
  ];
  const ops = HL.opsReales(fills);
  assert.equal(ops.length, 1);
  assert.equal(ops[0].qs, 2);
  assert.equal(ops[0].vs, 220);
  const an = HL.analizaOp(ops[0], null, null, {});
  assert.equal(an.coinMov, 0.1);
});

test("caza-lab.mjs e index.html · clave1 @v2 para filtros arreglados, esc en examen y dmin en píldora trailing", () => {
  const lab = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  const app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(lab, /filClave\s*=/);
  assert.match(lab, /esc = \+c\.esc > 0 \? \+c\.esc : ap && \+ap\.esc > 0 \? \+ap\.esc : 1/);
  assert.doesNotMatch(app, /aprT\.slice\(0,3\)[\s\S]*?día '\+Math\.floor\(\+x\.cuar\.dias\|\|0\)\+' de 30'/);
});
