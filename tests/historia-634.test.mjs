// #634 · 📜 más historia (LAB_DIAS) y más criptos (LAB_PARCIALES: también las de historia corta, ≥ 240 días, examinadas solo desde su principio)
import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_TOKEN = "";
const CH = await import("../runner/caza-hl.mjs");
const H = 3600e3, fin = Math.floor(Date.now() / H) * H;
const llena = (s, desde, hasta, ini) => { const k = new Map(), f = new Map(); for (let t = desde; t < hasta; t += H) { k.set(t, [100, 1, 101, 99, 100]); f.set(t, 0.00001); } return CH.aCache(s, k, f, ini ?? desde, hasta); };
function mundo(cache, coins) { const pide = [];
  const fetch = async (url, o) => { const u = String(url);
    if (u.includes("raw.githubusercontent.com")) { const b = gzipSync(Buffer.from(JSON.stringify(cache))); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; }
    if (u.includes("okx.com")) { pide.push({ okx: u }); return { ok: true, status: 200, json: async () => ({ data: [] }) }; }
    const b = JSON.parse(o.body); pide.push(b);
    if (b.type === "metaAndAssetCtxs") return { ok: true, status: 200, json: async () => [{ universe: coins.map((c) => ({ name: c })) }, coins.map(() => ({ dayNtlVlm: 1e9 }))] };
    return { ok: true, status: 200, json: async () => [] }; };
  return { pide, fetch }; }
const ini540 = fin - 540 * 864e5;

test("#634/#691 · una cripto con 300 días entra (si LAB_PARCIALES) y se examina desde su principio; con 40 días, no", async () => {
  const cache = { v: 1, c: { BTC: llena("hl", ini540, fin), JOVEN: llena("hl", fin - 300 * 864e5, fin, ini540), BEBE: llena("hl", fin - 40 * 864e5, fin, ini540) } };
  process.env.LAB_PARCIALES = "1"; let W = mundo(cache, ["BTC", "JOVEN", "BEBE"]); CH.deps.fetch = W.fetch; CH.deps.espera = async () => {};
  let D = await CH.datos(() => {}); assert.ok(D.U.includes("JOVEN")); assert.ok(!D.U.includes("BEBE"), "#691 · menos de 60 días: fuera");
  const i0 = D.M.JOVEN.i0; assert.ok(i0 > 0 && Math.abs(D.T[i0] - (fin - 300 * 864e5)) <= H, "su principio"); assert.equal(D.M.BTC.i0, undefined);
  assert.ok(!W.pide.some((b) => b.type === "fundingHistory" && b.coin === "JOVEN" && b.startTime < fin - 300 * 864e5), "no se vuelve a bajar: la copia ya se pidió para esta ventana");
  delete process.env.LAB_PARCIALES; W = mundo(cache, ["BTC", "JOVEN"]); CH.deps.fetch = W.fetch; D = await CH.datos(() => {}); assert.ok(!D.U.includes("JOVEN"), "sin LAB_PARCIALES, como siempre");
});

test("#634 · con LAB_DIAS = 1100 una copia pedida para 540 días se vuelve a bajar entera", async () => {
  process.env.LAB_DIAS = "1100"; const cache = { v: 1, c: { BTC: llena("hl", ini540, fin) } }, W = mundo(cache, ["BTC"]); CH.deps.fetch = W.fetch; CH.deps.espera = async () => {};
  try { await CH.datos(() => {}); } catch (e) {} delete process.env.LAB_DIAS;
  const ini1100 = fin - 1100 * 864e5; assert.ok(W.pide.some((b) => b.type === "fundingHistory" && b.coin === "BTC" && Math.abs(b.startTime - ini1100) < 2 * H), "pide desde hace 1.100 días");
  assert.equal(CH.diasLab(), 540, "sin nada, 540 como siempre");
});

test("#634 · huecos: en la parte vieja (> 540 días) se admiten hasta 72 h; en los últimos 540 días, 6 h", () => {
  const n = 1100 * 24, T = Array.from({ length: n }, (_, i) => fin - (n - i) * H), d = (sin) => { const k = new Map(), f = new Map(); T.forEach((t, i) => { if (!sin(i)) { k.set(t, [1, 1, 1, 1, 1]); f.set(t, 0); } }); return { k, f }; };
  const viejo = CH.huecos(T, d((i) => i >= 1000 && i < 1050)), nuevo = CH.huecos(T, d((i) => i >= n - 500 && i < n - 490)), largo = CH.huecos(T, d((i) => i >= 1000 && i < 1080));
  assert.ok(viejo.velas <= 6, "50 h en lo viejo: vale"); assert.ok(nuevo.velas > 6, "10 h en lo reciente: no"); assert.ok(largo.velas > 6, "80 h en lo viejo: no");
});

test("#634 · el laboratorio pide 3 años y criptos de historia corta; las operaciones empiezan en el principio de cada cripto", () => {
  const y = readFileSync(new URL("../.github/workflows/caza-lab.yml", import.meta.url), "utf8"); assert.match(y, /LAB_DIAS: "1100"/); assert.match(y, /LAB_PARCIALES: "1"/);
  const s = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"); assert.match(s, /for \(let i = 260 \+ \(\(M\[c\] && M\[c\]\.i0\) \|\| 0\); i < fc; i\+\+\)/); assert.match(s, /opsDe = \(g\) => opsCon\(g, \{ U, M, X, sig, tope: \(\) => n - 1 \}\)/);   /* #769 · las vivas, hasta n - 1 */
});
