// #646 · candidatos: 30 puestos para los que cierran por reloj y 30 para los de trailing; un lento no pierde puesto por operar poco
import test from "node:test";
import assert from "node:assert/strict";
const L = await import("../runner/caza-lab.mjs");
test("30 + 30 y orden sin castigar a los lentos", async () => {
  assert.equal(L.CASI_CLASICO, 30); assert.equal(L.CASI_TR, 30);
  assert.equal(L.notaCasi({ nota: 1, g: { tr: 3, h: 0 }, is: { opsDia: 0.05 } }), 2); assert.equal(L.notaCasi({ nota: 1, g: { h: 4 }, is: { opsDia: 0.05 } }), 1); assert.equal(L.notaCasi({ nota: 1, g: { tr: 3 }, is: { opsDia: 1 } }), 1);
  const src = (await import("node:fs")).readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(src, /variadas\(U0\.filter\(\(x\) => !esTr\(x\.g\)\), soloTrailing\(\) \? 0 : CASI_CLASICO\), \.\.\.variadas\(U0\.filter\(\(x\) => esTr\(x\.g\)\), soloTrailing\(\) \? CASI_TR \+ CASI_CLASICO : CASI_TR\)/);
});
