// #608 · 🛑 en cada posición abierta: a cuánto está el stop y cuánto se pierde si salta
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crea, declaracion } from "./etf-lab-carga.mjs";

test("hlStop: usa el stop REAL de Hyperliquid y calcula la pérdida y el % de la cuenta", () => {
  const { hlStop } = crea(["hlStop"]).__X;
  const p = { c: "X", lado: -1, sz: 10, entrada: 2 };   // corto de 20 $
  const oo = [{ coin: "X", reduceOnly: true, orderType: "Stop Market", triggerPx: "2.3" }, { coin: "Y", reduceOnly: true, orderType: "Stop Market", triggerPx: "9" }];
  const z = hlStop(p, oo, 100);
  assert.equal(z.real, true); assert.equal(z.tp, 2.3); assert.ok(Math.abs(z.pct - 0.15) < 1e-9);
  assert.ok(Math.abs(z.perd - (3 + 10 * 2.3 * 0.00045)) < 1e-9, "10 × 0,30 + comisión de salida"); assert.ok(Math.abs(z.cta - z.perd / 100) < 1e-12);
  const y = hlStop({ c: "X", lado: 1, v: 30, pnl: 0, entrada: 3, sl: 0.1 }, [], 0);
  assert.equal(y.real, false, "sin órdenes leídas: el del método"); assert.ok(Math.abs(y.tp - 2.7) < 1e-9); assert.ok(Math.abs(y.perd - (3 + 10 * 2.7 * 0.00045)) < 1e-9); assert.equal(y.cta, null);
  assert.equal(hlStop({ c: "X", lado: 1, sz: 1, entrada: 3 }, [{ coin: "X", reduceOnly: true, orderType: "Take Profit Market", triggerPx: "4" }], 50).sin, 1, "un take profit no es un stop");
});

test("la tabla de abiertas enseña el stop y la pérdida, y se leen las órdenes abiertas", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /hlInfo\(\{type:"frontendOpenOrders",user:w\}\)/); assert.match(h, /si salta pierdes ≈/); assert.match(h, /if\(q\.sl>0\)p\.sl=q\.sl/);
  assert.match(readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), /textoStop\(\{ lado, ent: \+p\.entryPx/);
});

test("#609 · la tarjeta de cada posición (pantalla principal) también enseña el stop y la pérdida", () => {
  const { hxStopTxt } = crea(["hlStop", "hxStopTxt"]).__X, usd = (x) => "$" + x.toFixed(2);
  const t = hxStopTxt({ c: "X", lado: -1, sz: 10, v: 20 }, { sl: 0.2 }, 2, 2.3, { stops: { X: 2.3 } }, 100, usd);
  assert.match(t, /🛑 stop a 15,0 % de la entrada · si salta pierdes ≈ <b[^>]*>\$3\.01<\/b> \(3,0 % de tu cuenta\)/); assert.doesNotMatch(t, /según el método/);
  assert.match(hxStopTxt({ c: "X", lado: -1, sz: 10 }, { sl: 0.2 }, 2, null, null, 100, usd), /20,0 %.*según el método/);
  assert.match(hxStopTxt({ c: "X", lado: -1, sz: 10 }, {}, 2, null, { stops: {} }, 100, usd), /no veo su stop/);
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(h, /'\+bar\+hxStopTxt\(p,q,ent,st,L,eq,usd\)\+/);
});
