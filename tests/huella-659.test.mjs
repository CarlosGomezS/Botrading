// #659 · huella: al abrir en frío el almacén cifrado puede tardar; se reintenta y se dice el motivo real (no siempre «la clave ya no está»)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
test("reintenta con más margen, apunta el motivo y pide almacén persistente", () => {
  assert.match(h, /function devDb\(ms\)\{/); assert.match(h, /for\(let n=0;n<3;n\+\+\)\{try\{const k=await devKey\(false,n\?8000:5000\)/);
  assert.match(h, /globalThis\.__remMotivo=mot/); assert.match(h, /mt==="noAbre"\?/); assert.match(h, /localStorage\.setItem\("rlnoguarda","1"\)/); assert.match(h, /navigator\.storage\.persist\(\)/);
});
