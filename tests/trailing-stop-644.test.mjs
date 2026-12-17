// #644 · 🐢 el trailing de 3 ATR como stop REAL en Hyperliquid: solo a favor, solo si mejora ≥ 1,5 % respecto al stop anterior, nunca un disparo
//   ya cruzado, y un repunte del ATR nunca lo echa atrás. Al subirlo: primero el stop nuevo y, confirmado, se cancela el viejo; si falla, NO se cierra.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const HR = await import("../runner/hl-real.mjs");
const o = { lado: 1, ent: 100, dist: 0.25, tr: 3, atr: 0.03, px0: 100 };   // nivel = máximo − 9 $
test("sin trailing: el stop de siempre (método o −25 %)", () => { const w = HR.stopObjetivo({ lado: 1, ent: 100, dist: 0.25 }); assert.equal(w.want, 75); assert.equal(w.nuevo, false); assert.equal(HR.stopObjetivo({ lado: -1, ent: 100, dist: 0.25 }).want, 125); });
test("largo: hasta que el trailing supera el −25 % (+1,5 %), se queda el de emergencia; luego lo sigue", () => {
  assert.equal(HR.stopObjetivo({ ...o, ext: 80, mid: 80 }).want, 75); assert.equal(HR.stopObjetivo({ ...o, ext: 86, mid: 86 }).nuevo, true);
  const w = HR.stopObjetivo({ ...o, ext: 130, mid: 129 }); assert.equal(w.want, 121); assert.equal(w.nuevo, true); });
test("solo si mejora ≥ 1,5 % respecto al stop ANTERIOR, y nunca hacia atrás", () => {
  assert.equal(HR.stopObjetivo({ ...o, ext: 131, mid: 130, sp: 121 }).want, 121, "122 es < 1,5 % mejor que 121");
  assert.equal(HR.stopObjetivo({ ...o, ext: 133, mid: 132, sp: 121 }).want, 124);
  assert.equal(HR.stopObjetivo({ ...o, ext: 125, mid: 110, sp: 121 }).want, 121, "si el precio baja, el stop no baja");
  assert.equal(HR.stopObjetivo({ ...o, atr: 0.2, ext: 133, mid: 132, sp: 121 }).want, 121, "un ATR mayor nunca lo echa atrás"); });
test("si el precio de ahora ya cruzó el nivel nuevo, no se pone un disparo imposible", () => { const w = HR.stopObjetivo({ ...o, ext: 140, mid: 120, sp: 110 }); assert.equal(w.want, 110); assert.equal(w.cruzado, true); assert.equal(w.nuevo, false); });
test("corto: al revés", () => { const w = HR.stopObjetivo({ ...o, lado: -1, ext: 70, mid: 71 }); assert.equal(w.want, 79); assert.equal(HR.stopObjetivo({ ...o, lado: -1, ext: 69, mid: 70, sp: 79 }).want, 79); assert.equal(HR.stopObjetivo({ ...o, lado: -1, ext: 66, mid: 67, sp: 79 }).want, 75); });
test("al subirlo: primero el nuevo, luego cancela el viejo; si falla, se queda el anterior, NO cierra y avisa una vez al día", () => {
  const s = readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), i = s.indexOf("const anterior = W.nuevo"), b = s.slice(i, s.indexOf("let okS = false;", i));
  assert.ok(i > 0); assert.ok(b.indexOf("ponStop(") < b.indexOf('type: "cancel"'), "nuevo antes de cancelar"); assert.match(b, /if \(okT\)/); assert.doesNotMatch(b, /cierraUna/);
  assert.match(b, /prev\.trFallo\[p\.coin\] === hoyT/); assert.match(s, /\[W\.want, W\.cur, W\.base\]\.some/, "reconoce su stop viejo y el nuevo");
});
