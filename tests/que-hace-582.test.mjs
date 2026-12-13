// #582 · «¿Qué hace este método?» enseña las reglas EXACTAS (recetas de IA en castellano, fórmula del investigador con su glosario)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const i = H.indexOf(" const FAM={"), j = H.indexOf("</div></details>'}", H.indexOf(" function queHace(x)")) + "</div></details>'}".length;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), pc = (v, d = 1) => (v >= 0 ? "+" : "") + v.toFixed(d).replace(".", ",") + " %";
const R = [{ id: "ia_a", nombre: "Ruptura NY", idea: "rompe máximos", largo: [{ a: { ind: "hora" }, op: ">", b: 11 }, { a: { ind: "hora" }, op: "<", b: 15 }, { a: { ind: "precio" }, op: "cruza_arriba", b: { ind: "maximo", n: 36 } }, { a: { ind: "rel_btc", n: 48 }, op: ">", b: 0.004 }], corto: [], salida_h: 24, stop: 0 },
  { id: "ia_b", nombre: "Squeeze", largo: [{ a: { ind: "vol_rel", n: 24 }, op: ">", b: 2 }], corto: [{ a: { ind: "precio" }, op: "cruza_abajo", b: { ind: "bb_inf", n: 20, k: 2.5 } }], salida_h: 24, stop: 0.03 }];
const qh = (X) => new Function("X", "esc", "pc", H.slice(i, j) + "; return queHace;")(X, esc, pc), txt = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
test("receta de IA: sus reglas en castellano, la confirmación con las suyas, el filtro y por qué dura lo que dura", () => {
  const t = txt(qh({ iaRec: new Map(R.map((r) => [r.id, r])) })({ n: "🤖 IA «Ruptura NY» + confirma 🤖 IA «Squeeze»", g: { a: 1, b: 2, ia: "ia_a", iab: "ia_b", f: "solo con poca volatilidad", h: 168, sl: 0 }, a: { ret: 1.8 }, b: { ret: 0.4, n: 73, pf: 1.8, dd: 0.13, opsDia: 0.4 }, o: { ret: 0.157, n: 34 } }));
  assert.match(t, /solo entre las 12:00 y las 14:59 UTC/); assert.match(t, /el precio cruza hacia arriba el máximo de las 36 h anteriores/); assert.match(t, /lo que ha ido mejor que el Bitcoin en 48 h es mayor que 0,4 %/);
  assert.match(t, /Confirmación · «Squeeze»/); assert.match(t, /banda baja de Bollinger \(20 h, 2,5 desviaciones\)/); assert.match(t, /Filtro : solo entra cuando la cripto está tranquila/); assert.match(t, /cerraba a las 24 h/);
});
test("método del investigador: fórmula exacta y cómo leerla", () => {
  const t = txt(qh({})({ n: "🧠 Corto tras tirón", g: { h: 72 }, inv: 1, txt: "CORTO cuando ((cambio1h(Bitcoin) mayor 0.0025) y (rango(z24h(precio)) mayor 0.9)) ≥ 0.5 · 72 h · stop no", b: { n: 89, pf: 1.4, dd: 0.2 }, o: { ret: 0.17, n: 52 } }));
  assert.match(t, /Fórmula exacta/); assert.match(t, /cambio1h\(…\) = cuánto ha subido o bajado en 1 h/); assert.match(t, /rango\(…\) = el puesto de esa cripto frente a TODAS las demás/); assert.match(t, /z24h\(…\) = lo lejos que está de su media de 24 h/);
});
