import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoEntradaPodio } from "../runner/caza-lab.mjs";
import { textoSalidaPodioInv } from "../runner/investigador.mjs";
const m = (k, n) => ({ k, n, g: { a: 0 }, b: { ret: 0.1, opsDia: 1, dd: 0.05 } });
test("#678 · laboratorio: avisa cuando un método SALE del podio (clásico o trailing) y también cuando entra", () => {
  const a = m("a", "Método A"), b = m("b", "Método B");
  const sale = avisoEntradaPodio({ podio: [a], podioTr: [] }, { podio: [], podioTr: [] });
  assert.match(sale, /❌ sale del podio/); assert.match(sale, /Método A/); assert.doesNotMatch(sale, /Empieza en cuarentena/);
  const ambos = avisoEntradaPodio({ podio: [a], podioTr: [] }, { podio: [b], podioTr: [] });
  assert.match(ambos, /sale del podio\nMétodo A/); assert.match(ambos, /nuevo método en el puesto 1\.º\nMétodo B/);
  assert.equal(avisoEntradaPodio({ podio: [a], podioTr: [] }, { podio: [a], podioTr: [] }), null, "sin cambios, sin aviso");
});
test("#678 · investigador: avisa de las salidas", () => {
  assert.equal(textoSalidaPodioInv([]), null);
  const t = textoSalidaPodioInv([{ k: "x", nom: "LARGO cuando algo", r: { tr: 3 } }, { k: "y", nom: "CORTO cuando otra", r: { h: 4 } }]);
  assert.match(t, /Sale del podio/); assert.match(t, /🐢 Podio trailing\] LARGO cuando algo/); assert.match(t, /🏆 Podio clásico\] CORTO cuando otra/);
});
