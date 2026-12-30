// #594 · 💵 lo que he aprendido del dinero real: cada operación con su contexto de mercado y su lección (en el estado cifrado)
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta } = await import("./hl-mundo.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const H = 3600e3, T0 = Date.UTC(2026, 11, 1, 10), vela = (t, o, h, l, c) => ({ t, o: String(o), h: String(h), l: String(l), c: String(c) });

test("un corto que gana porque la cripto cae más que Bitcoin: movimientos (con tus precios reales), peor y mejor momento SOLO dentro de la operación, mercado al entrar y lección", () => {
  const K = [vela(T0, 100, 130, 60, 100), vela(T0 + H, 100, 104, 97, 98), vela(T0 + 2 * H, 98, 140, 50, 95)];   // #596 · la 1.ª y la 3.ª velas tienen extremos FUERA de la operación: no cuentan
  const B = [vela(T0 - 722 * H, 0, 0, 0, 80), vela(T0 - H, 100, 100, 100, 100), vela(T0 + H, 100, 100, 98, 98), vela(T0 + 2 * H, 98, 300, 1, 200)];
  const a = HL.analizaOp({ c: "ETH", lado: -1, t0: T0 + 60e3, t1: T0 + 2 * H + 60e3, neto: 4.5, v: 100, q: 1, vs: 95, qs: 1 }, K, B, { fin: 0.5, k: "esp:x", n: "🧠 CORTO cuando…" });
  assert.equal(a.ret, 0.05); assert.equal(a.coinMov, -0.05, "con tus precios medios de entrada y salida"); assert.equal(a.btcMov, -0.02); assert.equal(a.mae, 0.04); assert.equal(a.mfe, 0.05, "#786 · tu precio de salida también cuenta"); assert.equal(a.reg, "alcista"); assert.equal(a.btc30, 0.25); assert.equal(a.aprox, 1);
  assert.match(a.lec, /Ganó a favor del mercado y aún mejor/); assert.match(a.lec, /4,0 % en contra antes de salir bien/); assert.match(a.lec, /alcista fuerte: justo lo que ahora frena el semáforo/);
});

test("#596 · el análisis tiene un tope de tiempo: si se agota, lo que falte se hace en la siguiente ronda", async () => {
  const t0 = Date.now() - 50 * H, f = [{ coin: "SOL", time: t0, side: "A", sz: "1", px: "100", startPosition: "0", closedPnl: "0", fee: "0" }, { coin: "SOL", time: t0 + 10 * H, side: "B", sz: "1", px: "99", startPosition: "-1", closedPnl: "1", fee: "0" }];
  assert.equal((await HL.aprendeReal(f, {}, [], [], -1)).length, 0); assert.equal(HL.APRENDE_MS, 60000);
});

test("un corto que pierde porque rebota todo el mercado; sin velas, lo dice", () => {
  const a = HL.leccionReal({ l: -1, ret: -0.03, coinMov: 0.04, btcMov: 0.03, mae: 0.05, mfe: 0.025, btc30: -0.2 });
  assert.match(a, /el mercado entero fue en contra: Bitcoin subió 3,0 %/); assert.match(a, /2,5 % a favor y lo devolvió/);
  assert.match(HL.leccionReal({ l: 1, ret: 0.01 }), /sin velas/);
});

test("aprendeReal: analiza solo las nuevas, con su método y su financiación, y resume por método y mercado", async () => {
  const W = mundo({}); conecta(W); const f0 = W.fetch, pedidas = [];
  W.fetch = async (u, i) => { const b = i && i.body ? JSON.parse(i.body) : {}; if (String(u).endsWith("/info") && b.type === "candleSnapshot") { pedidas.push(b.req.coin); const t = b.req.startTime;
      return { ok: true, status: 200, json: async () => Array.from({ length: 800 }, (_, k) => vela(t + k * H, 100, 101, 99, 100 - (b.req.coin === "BTC" ? 0 : k * 0.01))), text: async () => "" }; } return f0(u, i); }; HL.deps.fetch = W.fetch;
  const t0 = Date.now() - 50 * H, f = [{ coin: "SOL", time: t0, side: "A", sz: "1", px: "100", startPosition: "0", closedPnl: "0", fee: "0.05" }, { coin: "SOL", time: t0 + 10 * H, side: "B", sz: "1", px: "99.9", startPosition: "-1", closedPnl: "0.1", fee: "0.05" }];
  const A = await HL.aprendeReal(f, { ["SOL@" + (t0 + 60e3)]: { k: "esp:m", l: -1, n: "🧠 método" } }, [{ time: t0 + 5 * H, delta: { coin: "SOL", usdc: "0.02" } }], []);
  assert.equal(A.length, 1); assert.equal(A[0].k, "esp:m"); assert.equal(A[0].n, "🧠 método"); assert.equal(A[0].fin, 0.02); assert.ok(A[0].lec.length > 10); assert.ok(pedidas.includes("BTC"));
  const A2 = await HL.aprendeReal(f, {}, [], A); assert.equal(A2.length, 1, "no repite las ya analizadas");
  const R = HL.resumenRealReg([...A, { k: "esp:m", reg: "bajista", ret: -0.01 }]); assert.equal(R["esp:m"].bajista.n, 1);
  assert.match(leer("runner/hl-real.mjs"), /estado\.aprende = fT && fu \? await aprendeReal\(/); assert.match(leer("runner/hl-real.mjs"), /n: m\.n \|\| undefined \};   \/\* #594/);
});

test("la app: «Lo que he aprendido del dinero real» ordenado por la fecha de cada operación, con su contexto y lección", () => {
  const Hh = leer("index.html"), i = Hh.indexOf(" function aprendeRealHtml(){"), j = Hh.indexOf(" function guiaLab(tipo){"), a = Hh.indexOf(" const diaHx=t=>"), b = Hh.indexOf(' document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-hxdia]")');
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])), cl = (x) => (x >= 0 ? "hx-up" : "hx-dn");
  const ahora = Date.now(), op = (c, d, ret, lec) => ({ c, l: -1, t0: ahora - d * 864e5, t1: ahora - d * 864e5 + 30 * H, h: 30, ret, neto: ret * 100, reg: "bajista", btc30: -0.2, btcMov: -0.01, coinMov: -0.02, mae: 0.01, mfe: 0.03, lec, n: "🧠 CORTO cuando x" });
  const X = { R: { aprende: [op("SOL", 0, 0.02, "lección de hoy"), op("ETH", 1, -0.01, "lección de ayer"), op("BTC", 9, 0.01, "lección vieja")] }, diasAb: {} };
  const f = new Function("X", "esc", "cl", Hh.slice(Hh.indexOf(" const aMano="), Hh.indexOf("\n const fichaMet=")) + ";" + Hh.slice(Hh.indexOf(" function cortaNom("), Hh.indexOf("\n", Hh.indexOf(" function cortaNom("))) + ";" + Hh.slice(a, b) + Hh.slice(i, j) + "; return aprendeRealHtml;")(X, esc, cl), h = f();
  assert.doesNotMatch(h, /cerraste tú/); X.R.hist = [{ e: "cierra", c: "SOL", l: -1, t: X.R.aprende[0].t1, m: "la cerraste tú a mano", tuyo: 2 }]; assert.match(f(), /✋ 1 la cerraste tú/);   /* #797 */
  assert.match(h, /Lo que he aprendido del dinero real/); assert.match(h, /Resumen/); assert.match(h, /📉 Bitcoin bajando/);
  assert.ok(h.indexOf("lección de hoy") < h.indexOf("lección de ayer"), "lo más nuevo arriba"); assert.doesNotMatch(h, /lección vieja/, "lo antiguo plegado");
  assert.match(h, /peor momento/); assert.match(h, /₿ durante/);
  assert.match(new Function("X", "esc", "cl", Hh.slice(a, b) + Hh.slice(i, j) + "; return aprendeRealHtml;")({ R: null }, esc, cl)(), /Entra con tu clave/);
});
