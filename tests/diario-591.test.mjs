// #591 · el laboratorio aprende SOLO de Hyperliquid (y del chat) y el investigador se ve ordenado por días
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const FI = await import("../runner/fuentes-ideas.mjs"), INV = await import("../runner/investigador.mjs");

test("internet apagado: ninguno de los tres laboratorios lee blogs ni estudios; el investigador lo sabe", () => {
  assert.equal(FI.LEE_INTERNET, false);
  assert.match(leer("runner/caza-lab.mjs"), /if \(!LEE_INTERNET\) return \[\];/);
  assert.match(leer("runner/ia-lab.mjs"), /if \(!LEE_INTERNET\) \{ log\(/);
  assert.match(leer("runner/investigador.mjs"), /const sinWeb = fuentesFn === leeFuentes && !LEE_INTERNET; if \(sinWeb\) mem\.fuentes = \[\];/);
  const m = INV.nuevaMemoria(), p = INV.promptIA(m, [{ titulo: "blog", resumen: "x" }], "mercado", null, true);
  assert.match(p, /NO LEES INTERNET/); assert.doesNotMatch(p, /LO QUE HAS LEÍDO/);
});

test("📅 el diario del investigador: todo por días, lo más nuevo arriba, y las lecciones antiguas sin fecha aparte", () => {
  const H = leer("index.html"), i = H.indexOf(" function investigadorHtml(){"), j = H.indexOf(' document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-hxdia]")');
  const D = 864e5, ahora = Date.now(), iso = (ms) => new Date(ms).toISOString();
  const v = { t: iso(ahora), pesos: {}, cuaderno: [{ t: iso(ahora - 10 * 60e3), txt: "ronda de hoy" }, { t: iso(ahora - 3 * D), txt: "ronda vieja" }], hipotesis: [{ t: iso(ahora - D), idea: "hipótesis de ayer", res: "pierde" }],
    lecciones: ["lección con fecha", "lección antigua"], lecT: [{ t: iso(ahora - 2 * 60e3), txt: "lección con fecha" }]   /* #628 · 2 min (con 2 h fallaba de 0 a 2 de la madrugada: era «ayer») */, notasMercado: [{ t: iso(ahora - D - 60e3), txt: "Bitcoin de lado" }], saberHist: [{ t: iso(ahora - 5 * 60e3), txt: "libro nuevo" }] };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const f = new Function("X", "esc", "hace", "cl", "pc", H.slice(i, j) + "; return investigadorHtml;")({ inv: v, diasAb: { "invDia|Hoy": true, "invDia|Ayer": true } }, esc, () => "", () => "", (x) => String(x));
  /* #720 · de primeras sale plegado: cada día se abre al tocarlo */
  { const f0 = new Function("X", "esc", "hace", "cl", "pc", H.slice(i, j) + "; return investigadorHtml;")({ inv: v, diasAb: {} }, esc, () => "", () => "", (x) => String(x)), h0 = f0().slice(f0().indexOf("Su diario")); assert.match(h0, />Hoy</); assert.doesNotMatch(h0, /libro nuevo/); }
  const h = f().slice(f().indexOf("Su diario"));   // (arriba sigue la tarjeta con su última ronda)
  assert.match(h, /Su diario, día a día/); assert.ok(h.indexOf(">Hoy<") < h.indexOf(">Ayer<"), "hoy antes que ayer");
  assert.ok(h.indexOf("libro nuevo") < h.indexOf("ronda de hoy"), "dentro del día, lo más nuevo arriba");
  assert.ok(h.indexOf("lección con fecha") < h.indexOf(">Ayer<")); assert.ok(h.indexOf("hipótesis de ayer") > h.indexOf(">Ayer<"));
  assert.doesNotMatch(h, /ronda vieja/, "los días anteriores salen plegados"); assert.match(h, /Lecciones de antes \(sin fecha\) · 1/); assert.doesNotMatch(h, /Está leyendo/);
});

test("🎙️ el aviso del micrófono dice qué pasa: bloqueado, sin micrófono u ocupado por otra app", () => {
  const H = leer("index.html"), i = H.indexOf(" function apMicError(e){"), j = H.indexOf(" async function apGraba(){");
  const f = new Function(H.slice(i, j) + "; return apMicError;")();
  assert.match(f({ name: "NotAllowedError" }), /BLOQUEADO.*🔒.*Permitir/); assert.match(f({ name: "NotFoundError" }), /no encuentra ningún micrófono/);
  assert.match(f({ name: "NotReadableError" }), /Otra app está usando el micrófono/); assert.match(f({}), /No he podido usar el micrófono/);
  assert.match(H, /catch\(e\)\{REC\.pide=false;return apAviso\(apMicError\(e\)\)\}/);
});
