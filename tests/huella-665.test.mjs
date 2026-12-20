// #665 · 👆 con huella activa (salvo «entrar directo»), SIEMPRE pide huella: al abrir la app y al volver de segundo plano/pantalla apagada
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("#665 · al abrir en frío con huella activa (sin rldirecto), ni viewer-shim ni remLoad0 autodesbloquean", () => {
  const vs = h.slice(h.indexOf('<script id="viewer-shim">'), h.indexOf("</script>", h.indexOf('<script id="viewer-shim">')));
  assert.match(vs, /!localStorage\.getItem\("rlhuella"\)\|\|localStorage\.getItem\("rldirecto"\)==="1"/);
  const r0 = h.slice(h.indexOf("async function remLoad0(){"), h.indexOf("async function remUnlock(){"));
  assert.match(r0, /if\(localStorage\.getItem\("rlhuella"\)&&localStorage\.getItem\("rldirecto"\)!=="1"\)return;/);
  assert.ok(r0.indexOf('if(localStorage.getItem("rlhuella")') < r0.indexOf("const k=await devKey(false)"), "bloquea el autodesbloqueo IndexedDB antes de leer devKey");
});

test("#665 · al pasar a segundo plano tapa la pantalla con #gate (sin recargar al desbloquear) y no choca con el propio diálogo de huella", () => {
  assert.match(h, /if\(g&&g\.dataset\.fondo==="1"\)\{g\.remove\(\);return\}/);
  assert.match(h, /window\.__bioEnCurso=true;[\s\S]*?finally\{window\.__bioEnCurso=false;window\.__bioFin=Date\.now\(\)\}/);
  assert.match(h, /if\(document\.hidden\)\{if\(pideAlVolver\(\)&&!bioReciente\(\)&&!document\.getElementById\("gate"\)\)muestra\(true\);return\}/);
  assert.match(h, /if\(g&&g\.dataset\.fondo==="1"&&typeof g\._lanzaAuto==="function"&&!bioReciente\(\)\)/);
});

test("#665 · activar huella quita rldirecto para que la huella mande siempre", () => {
  const ha = h.slice(h.indexOf("async function huellaActivar(er){"), h.indexOf("async function huellaVerifica(er){"));
  assert.match(ha, /localStorage\.removeItem\("rldirecto"\)/);
});
