// v1.0 · R7 · decisión del usuario: mientras ningún método pase la cuarentena, Hyperliquid sigue al n.º 1 del podio (provisional dinámico)
import test from "node:test";
import assert from "node:assert/strict";
import { eligeProvisional } from "../runner/caza-lab.mjs";
import { listaReal } from "../runner/hl-real.mjs";
const ap = (k, ok = false, idea = k) => ({ k, n: k, idea, g: { h: 24 }, cuar: { ok, dias: 3 } });

test("R7 · sin ninguno fuera de cuarentena, el provisional es el n.º 1 del podio y el bot real lo sigue", () => {
  const A = [ap("a"), ap("b"), ap("c")];
  assert.equal(eligeProvisional(A, null), "a");
  assert.deepEqual(listaReal(A).map((x) => x.k), ["a"], "#565 · Hyperliquid opera con el n.º 1");
});
test("#565 · el provisional es el MEJOR DEL MOMENTO: si el n.º 1 cambia, cambia con él (antes se quedaba con el anterior)", () => {
  const A = [ap("a"), ap("b")]; assert.equal(eligeProvisional(A, "b"), "a"); assert.deepEqual(listaReal(A).map((x) => x.k), ["a"]);
});
test("R7 · si el provisional deja de aprobar, pasa a serlo el n.º 1 actual (antes se quedaba sin método)", () => {
  const A = [ap("c"), ap("d")]; assert.equal(eligeProvisional(A, "xlxypc"), "c"); assert.deepEqual(listaReal(A).map((x) => x.k), ["c"]);
});
test("R7 · en cuanto uno pasa la cuarentena, se deja el provisional y se sigue a ese", () => {
  const A = [ap("a"), ap("b", true)]; assert.equal(eligeProvisional(A, "a"), null);
  assert.deepEqual(listaReal(A).map((x) => x.k), ["b"]); assert.ok(!A[0].cuar.exento && !A[0].cuar.provisional);
});
test("R7 · sin aprobados no hay provisional (no se opera)", () => {
  assert.equal(eligeProvisional([], "a"), null); assert.deepEqual(listaReal([]), []);
});
test("R7 · un exento antiguo sigue exento", () => {
  const A = [ap("a"), ap("q411nb")]; A[1].cuar.exento = true; eligeProvisional(A, null, ["q411nb"]); assert.equal(A[1].cuar.exento, true);
});

test("#562 · el provisional PIERDE el permiso si suspende su cuarentena (30 días desde #632 y operaciones mínimas) o llega a 60 días sin pasarla, y no lo recupera", async () => {
  const { provFalla } = await import("../runner/caza-lab.mjs");
  const mk = (k, cuar) => ({ k, n: k, g: { a: 1 }, nota: 1, cuar });
  // a: 32 días, 20 operaciones (mínimo 15) y no pasa → falla · b: en cuarentena normal
  const A = [mk("a", { dias: 32, n: 20, min: 15, ok: false }), mk("b", { dias: 3, n: 2, min: 15, ok: false })], F = [];
  assert.equal(provFalla(A[0]), true); assert.equal(provFalla(A[1]), false);
  assert.equal(eligeProvisional(A, "a", [], F), "b", "deja el que suspendió y elige otro"); assert.deepEqual(F, ["a"]);
  assert.ok(!A[0].cuar.exento && !A[0].cuar.provisional); assert.equal(listaReal(A)[0].k, "b", "el bot real ya no lo sigue");
  // vuelve a «aprobar» días después: no recupera el permiso
  A[0].cuar = { dias: 1, n: 0, min: 15, ok: false }; assert.equal(eligeProvisional(A, "a", [], F), "b"); assert.ok(!A[0].cuar.exento);
  // 60 días sin pasarla, aunque no llegue al mínimo de operaciones → falla
  assert.equal(provFalla(mk("c", { dias: 61, n: 3, min: 30, ok: false })), true);
  // si ninguno puede ser provisional, no hay provisional (el bot no opera con ellos)
  const B = [mk("x", { dias: 30, n: 40, min: 20, ok: false })]; assert.equal(eligeProvisional(B, "x", [], []), null); assert.equal(listaReal(B).length, 0);
  // el que pasa la cuarentena de verdad nunca «falla»
  assert.equal(provFalla(mk("ok", { dias: 30, n: 40, min: 20, ok: true })), false);
});

test("#562 · el freno valora las criptos en Spot a precio ACTUAL (antes a precio de compra, que podía inflar la cuenta)", async () => {
  const { valorSpotOtros, preciosSpot } = await import("../runner/hl-real.mjs");
  const meta = [{ universe: [{ name: "PURR/USDC", tokens: [1, 0], index: 0 }, { name: "@1", tokens: [2, 0], index: 1 }, { name: "X/Y", tokens: [3, 2], index: 2 }] }, [{ markPx: "0.2" }, { markPx: "10" }, { markPx: "5" }]];
  const px = preciosSpot(meta); assert.deepEqual(px, { 1: 0.2, 2: 10 });
  const bal = [{ coin: "USDC", token: 0, total: "50", entryNtl: "0" }, { coin: "PURR", token: 1, total: "500", entryNtl: "500" }, { coin: "HYPE", token: 2, total: "3", entryNtl: "120" }, { coin: "RARA", token: 9, total: "1", entryNtl: "7" }];
  assert.equal(valorSpotOtros(bal, px), 500 * 0.2 + 3 * 10 + 7, "PURR vale 100 (no 500), HYPE 30 y la que no tiene precio, su precio de compra");
  assert.equal(valorSpotOtros(bal), 500 + 120 + 7, "sin precios, como antes");
});

test("#568 · provisional ESTABLE: un n.º 1 nuevo tiene que aguantar 2 rondas seguidas para quitarle el puesto al anterior", () => {
  const A = () => [ap("b"), ap("a")], i1 = {};
  assert.equal(eligeProvisional(A(), "a", [], [], "a", i1), "a", "b acaba de adelantar a «a»: se sigue con «a»"); assert.equal(i1.top, "b");
  assert.equal(eligeProvisional(A(), "a", [], [], "b"), "b", "b lleva 2 rondas arriba: ahora sí");
  assert.equal(eligeProvisional(A(), null, [], [], null), null, "sin provisional anterior, el nuevo n.º 1 también espera una ronda");
  assert.equal(eligeProvisional(A(), null, [], [], "b"), "b");
  assert.equal(eligeProvisional([ap("b")], "a", [], [], "x"), null, "el anterior ya no vale y el nuevo aún no ha aguantado: ninguno esta ronda");
  assert.equal(eligeProvisional(A(), "a"), "b", "sin dato de la ronda anterior (pruebas antiguas): como antes");
});
