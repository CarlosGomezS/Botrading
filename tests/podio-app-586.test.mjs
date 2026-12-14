// #586 · el podio de la app enseña los mismos 3 que sigue el bot (los 🧠 llegan sin su fórmula en «g» y antes se juntaban todos en uno)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"), i = H.indexOf(" function eligeFijo(L,n,ant){"), j = H.indexOf("return out.sort((p,q)=>conf(q)-conf(p))}", i) + "return out.sort((p,q)=>conf(q)-conf(p))}".length;
const HL = await import("../runner/hl-real.mjs");
test("tres inventos 🧠 distintos con la misma duración y stop: la app enseña los tres, igual que el bot", () => {
  const m = (k, n, oc) => ({ n: "🧠 " + n, g: { h: 72, sl: 0 }, ik: "inv:" + k, inv: 1, a: { ret: 2 }, b: { ret: 0.3, n: 100, pf: 1.5, dd: 0.17 }, o: { ret: oc, n: 90, pf: 1.4 } });
  const L = [m("a", "CORTO cuando ema48h(mínimo) / Bitcoin", 0.21), m("b", "CORTO cuando ema48h(min2h(precio)) / Bitcoin", 0.19), m("c", "CORTO cuando cambio6h(precio) / suma12h", 0.1)];
  const ef = new Function("conf", "X", H.slice(i, j) + "; return eligeFijo;")(HL.confianza, {});
  assert.equal(ef(L, 3, []).length, 3); assert.match(H, /varPod\(x,j\)/);
});
