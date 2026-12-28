// #710 · los números de la pantalla cuadran entre sí (pedido del usuario con sus capturas del 22/12)
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
const { textoStop } = await import("../runner/hl-real.mjs"); const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), fn = (n) => H.match(new RegExp("const " + n + "=[^\\n]*;"))[0];
test("#710 · el diario cuenta el stop puesto de verdad en Hyperliquid, no siempre el −25 %", () => {
  assert.equal(textoStop({ lado: -1, ent: 1.249, sz: 100, sp: 1.45, dist: 0.25 }), "stop a 16,1 % de la entrada (si salta, ≈ −20,10 $)");
  assert.equal(textoStop({ lado: -1, ent: 1, sz: 100, sp: NaN, dist: 0.25 }), "stop a 25,0 % de la entrada (si salta, ≈ −25,00 $)", "sin trailing puesto: el de emergencia");
  assert.match(textoStop({ lado: 1, ent: 100, sz: 1, sp: 110, dist: 0.25 }), /ya en ganancia, a 10,0 % .*\+10,00/); });
test("#710 · el trailing y el stop son el mismo: no se enseñan dos números casi iguales; y dos métodos con el mismo nombre se distinguen", () => {
  const t = new Function(fn("manVivo") + fn("trailTxt") + "return trailTxt")(), px = String; assert.match(t({ lado: -1 }, { tr: 2, trPx: 0.0014497 }, 0.00145, px), /ese stop es su trailing de 2 ATR: baja si el precio baja/); assert.match(t({ lado: 1 }, { tr: 3, trPx: 90 }, 75, px), /sale si cruza <b>90/);
  const v = new Function(fn("variante") + "return variante")(); assert.equal(v({ g: { h: 0, tr: 2, sl: 0 } }), "trailing 2 ATR"); assert.equal(v({ g: { h: 720, sl: 0.03 } }), "30 días · stop −3 %"); assert.equal(v({ g: { h: 16 } }), "16 h"); });
test("#710 · los candidatos con trailing tienen su lista, con el mismo orden que su podio (Calmar), y no se quedan sin sitio", () => {
  assert.match(H, /listaCand\('🐢 Candidatos con trailing',sig\.filter\(esTr\)/); assert.match(H, /sort\(\(p,q\)=>calD\(q\)-calD\(p\)\)\.slice\(0,10\)/); const i = H.indexOf("sig=[...casi,...casiI]"); assert.doesNotMatch(H.slice(i, H.indexOf("\n", i)), /slice\(0,10\)/); });
