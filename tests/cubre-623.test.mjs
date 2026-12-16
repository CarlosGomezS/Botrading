// #623 · 🛡️ prueba rápida de coberturas: la simulación hace lo que dice (y nunca toca dinero)
import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
const { simula } = await import("../runner/cubre.mjs");
const serie = (n, f) => Float64Array.from({ length: n }, (_, i) => f(i));
test("cerrar cortos si BTC rebota: el corto sale en cuanto BTC sube un 5 % en 24 h; sin la regla, aguanta hasta su hora", () => {
  const n = 200, B = serie(n, (i) => (i < 100 ? 100 : 100 + (i - 100) * 0.5)), A = serie(n, (i) => (i < 100 ? 10 : 10 + (i - 100) * 0.1));
  const M = { BTC: { C: B, Hi: B, Lo: B }, A: { C: A, Hi: A, Lo: A } }, ops = [[90, "A", -1, 190, 0]];
  const sin = simula(M, B, ops, n, 50, {}), con = simula(M, B, ops, n, 50, { rebote: 0.05 });
  assert.ok(con.ret > sin.ret, "sale antes y pierde menos"); assert.equal(con.cer.length, 1);
});
test("tope de cortos: nunca más de N a la vez", () => {
  const n = 50, X = serie(n, () => 10), M = { BTC: { C: X, Hi: X, Lo: X } }, ops = [];
  for (const c of ["A", "B", "C", "D", "E"]) { M[c] = { C: X, Hi: X, Lo: X }; ops.push([10, c, -1, 40, 0]); }
  assert.equal(simula(M, X, ops, n, 5, { maxLado: 2 }).cer.length, 2); assert.equal(simula(M, X, ops, n, 5, {}).cer.length, 5);
});
test("solo informe: no carga el bot real ni usa claves de Hyperliquid", () => {
  const s = readFileSync(new URL("../runner/cubre.mjs", import.meta.url), "utf8"), y = readFileSync(new URL("../.github/workflows/cubre.yml", import.meta.url), "utf8");
  assert.doesNotMatch(s, /hl-real|HL_AGENT_KEY|exchange/); assert.doesNotMatch(y, /HL_AGENT_KEY|HL_WALLET|REAL_VIEW_PASS/);
});
test("semáforo como el bot: sin cortos nuevos si BTC sube >10 % en 30 días o >8 % en 7 días; «solo bajista»: solo si BTC baja en 30 días", async () => {
  const { sinCortosEn } = await import("../runner/cubre.mjs"), B = Float64Array.from({ length: 1000 }, (_, i) => 100 + i * 0.005);
  assert.equal(sinCortosEn(B, 900, "bot"), false, "+4 % en 30 días: aún se permiten"); assert.equal(sinCortosEn(B, 900, "bajista"), true, "sube: con «solo bajista» no");
  const C = Float64Array.from({ length: 1000 }, (_, i) => 100 + i * 0.1); assert.equal(sinCortosEn(C, 900, "bot"), true, "+20 % en 30 días: no");
});
