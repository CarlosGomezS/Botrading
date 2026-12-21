import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as HL from "../runner/hl-real.mjs";
const o = (t) => ({ n: 90, t, pf: 1.5, ret: 0.025, dd: 0.05 });
const ap = (k, extra = {}) => ({ k, n: "M " + k, g: { a: 0, h: 24 }, o: o(1.56), c2: { ret: 0.01 }, cuar: { ok: false, dias: 0 }, ...extra });
test("#680 · dinero real: fiabilidad mínima 1,5 (antes 3); el resto de criterios sigue igual", () => {
  assert.equal(HL.T_REAL, 1.5); assert.equal(HL.CRITERIOS_REAL.t, 1.5); assert.equal(HL.CRITERIOS_REAL.n, 30);
  assert.equal(HL.cumpleProduccion(ap("a")), true);
  assert.equal(HL.cumpleProduccion(ap("a", { o: o(1.4) })), false);
  assert.equal(HL.cumpleProduccion(ap("a", { o: { ...o(2), ret: -0.01 } })), false, "si pierde en el examen, nunca");
  assert.equal(HL.cumpleProduccion(ap("a", { c2: { ret: -0.01 } })), false, "con costes dobles tiene que ganar");
});
test("#680 · sin esperar a la cuarentena: si nadie la ha pasado, el n.º 1 aprobado (en el orden del PODIO)", () => {
  const a = ap("a"), b = ap("b"), c = ap("c");
  assert.deepEqual(HL.listaReal([a, b]).map((x) => x.k), ["a", "b"]);
  const ok = ap("z", { cuar: { ok: true } }); assert.deepEqual(HL.listaReal([a, ok]).map((x) => x.k), ["z"], "si alguno pasó la cuarentena, ese primero");
  assert.deepEqual(HL.ordenPodio({ aprobadas: [a, b, c], podio: [c, a] }).map((x) => x.k), ["c", "a", "b"]);
  assert.deepEqual(HL.listaInv({ aprobadas: [{ k: "i", r: { f: ["s", "cierre"], lado: 1, q: 1, dir: 1, h: 4, s: 0 }, th: { BTC: 1 }, cuar: { ok: false } }] }).length > 0, true, "investigador también sin cuarentena");
});
test("#680 · modo trailing sin ninguno de trailing → sigue al podio clásico; sin ninguno → no abre", () => {
  const s = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(s, /if \(!xs && !x && modo === "trailing"\) \{ log\([^)]*\); return metodo\(puesto, esp, ant, R, sem, realReg, apart, "podio", fijo, conAbiertas\); \}/);
  assert.match(s, /if \(!xs && !x\) return null;/);
});
test("#681 · sin baile: se queda con el método que seguía mientras siga en el top 3; lo guarda cifrado en el estado", () => {
  const s = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(s, /const sigue = \(L0\) => \(fijo && conAbiertas \? \(L0 \|\| \[\]\)\.find\(\(z\) => z && String\(z\.k \|\| z\.n\) === String\(fijo\)\) \|\| null : null\);/);   /* #686 */
  assert.match(s, /lista\.length \? sigue\(lista\) \|\| activos\(lista\)\[puesto - 1\] \|\| activos\(lista\)\[0\] : sigue\(inv\) \|\| inv\[puesto - 1\] \|\| inv\[0\]/);
  assert.match(s, /apartadosActivos\(AP\.ap\), \(prev && prev\.sigueK\) \|\| null, pos\.some\(\(p\) => !!\(prev && prev\.pm && prev\.pm\[p\.coin\]\)\)\)/);
  assert.match(s, /metodo\(\.\.\.a\.slice\(0, 7\), CTL\.motor, a\[7\], a\[8\]\)/);
  assert.match(s, /estado = \{ sinTpsl: [^}]*sigueK: M0 && !M0\.tend && M0\.sigueK/);
  assert.match(s, /return metodo\(puesto, esp, ant, R, sem, realReg, apart, "podio", fijo(, conAbiertas)?\)/);
});
