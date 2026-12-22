// #708 · 🌙 el bot real mira TODAS las criptos: la financiación se prepara a menos cuarto y a la hora en punto solo se pide la última vela
//   (Hyperliquid de mentira con su límite de peso por minuto y reloj ficticio; con el código anterior se quedaban fuera decenas)
import test from "node:test"; import assert from "node:assert/strict"; import { gzipSync, gunzipSync } from "node:zlib"; import fs from "node:fs";
process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_TOKEN = "";
const HL = await import("../runner/hl-real.mjs"), CH = await import("../runner/caza-hl.mjs"); const H = 3600e3, N = 152, LARGO = 2640;
const COINS = ["BTC", ...Array.from({ length: N - 1 }, (_, i) => "C" + i)]; const real = Date.now, HB = Math.floor(real() / H) * H; let ahora = 0;
const vela = (t) => [100 + (t / H) % 7, 1, 109, 99, 100], fin0 = (t) => ((t / H) % 5) * 1e-6;
const copia = (s, ini, fin) => { const k = new Map(), f = new Map(); for (let t = ini; t < fin; t += H) { k.set(t, vela(t)); f.set(t, fin0(t)); } return CH.aCache(s, k, f, ini, fin); };
function mundo({ vivo, lab, falla = () => false }) { const W = { vivo, lab, pide: [], peso: 0, log: [] };
  const zip = (j) => { const b = gzipSync(Buffer.from(JSON.stringify(j)), { level: 1 }); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  HL.deps.espera = async (ms) => { ahora += ms; }; HL.deps.guardaVivo = async (c) => { W.vivo = JSON.parse(JSON.stringify(c)); W.guardado = (W.guardado || 0) + 1; return true; };
  HL.deps.fetch = async (url, o) => { url = String(url); ahora += 250;
    if (url.includes("hl-vivo.json.gz")) return zip({ v: 1, c: W.vivo }); if (url.includes("hl-datos.json.gz")) { W.semillas = (W.semillas || 0) + 1; return W.lab ? zip({ v: 1, c: W.lab }) : { ok: false, status: 404 }; }
    if (url.includes("caza-lab.json")) return { ok: true, status: 200, json: async () => ({ criptos: COINS }) };
    const b = JSON.parse(o.body), c = b.coin || b.req.coin; W.pide.push(b); W.peso += CH.pesoDe(b, ahora); if (falla(c, b, W)) throw new Error("red");
    const r = []; if (b.type === "candleSnapshot") for (let t = Math.ceil(b.req.startTime / H) * H; t <= b.req.endTime; t += H) { const v = vela(t); r.push({ t, c: v[0], v: v[1], h: v[2], l: v[3], o: v[4] }); }
    else for (let t = Math.ceil(b.startTime / H) * H; t <= ahora && r.length < 500; t += H) r.push({ time: t + 40, fundingRate: String(fin0(t)) });
    return { ok: true, status: 200, json: async () => r }; }; return W; }
const en = async (t, fn) => { ahora = t; Date.now = () => ahora; const l = console.log; console.log = () => {}; try { return await fn(); } finally { Date.now = real; console.log = l; } };
const llena = (fin, coins = COINS) => Object.fromEntries(coins.map((c) => [c, copia("hl", fin - LARGO * H, fin)]));

test("#708 · con la preparación de menos cuarto, a la hora en punto se miran las 152 en menos de 4 minutos y sin pasar del límite", async () => { const H0 = HB + 10 * H;
  const W = mundo({ vivo: llena(H0) }); const p = await en(H0 + 46 * 60e3, () => HL.prepara(ahora, ahora)); assert.deepEqual(p, { ok: N, de: N });
  assert.ok(!W.pide.some((b) => b.type === "candleSnapshot"), "la preparación solo pide financiación de las que ya tienen copia"); assert.ok(ahora < H0 + 54 * 60e3, "acaba mucho antes de la hora"); assert.equal(W.pide.length, N, "una sola petición por cripto");
  W.pide.length = 0; const n = W.guardado; await en(H0 + 47 * 60e3 + 3e5, () => HL.prepara(ahora, ahora)); assert.equal(W.pide.length, 0, "si ya está hecha, no gasta nada"); assert.equal(W.guardado, n);
  const D = await en(H0 + H + 70e3, () => HL._datosVivos(COINS, LARGO)); assert.equal(D.U.length, N); assert.ok(ahora - (H0 + H + 70e3) < 4 * 60e3, "tarda " + Math.round((ahora - H0 - H - 70e3) / 1000) + " s");
  assert.ok(!W.pide.some((b) => b.type === "fundingHistory"), "a la hora no hace falta pedir financiación");
  const i = D.T.length - 1; assert.equal(D.T[i], H0); for (const c of [COINS[0], COINS[N - 1]]) { assert.ok(D.M[c].ultima); assert.equal(D.M[c].C[i], vela(H0)[0]); assert.equal(D.M[c].F[i], fin0(H0), "la financiación preparada es la de verdad"); } });

test("#708 · si faltan 38 en la copia, la preparación las completa aprovechando la historia del laboratorio (sin mezclar velas de OKX)", async () => { const H0 = HB + 20 * H;
  const lab = Object.fromEntries(COINS.map((c, i) => [c, copia(i % 4 ? "okx" : "hl", H0 - 4000 * H, H0 - 3 * H)])); for (const e of Object.values(lab)) if (e.s === "okx") e.k = e.k.map((x) => x && [999, 1, 999, 999, 999]);
  const W = mundo({ vivo: llena(H0, COINS.slice(0, 114)), lab }); const p = await en(H0 + 46 * 60e3, () => HL.prepara(ahora, ahora)); assert.deepEqual(p, { ok: N, de: N }); assert.equal(W.semillas, 1);
  const D = await en(H0 + H + 70e3, () => HL._datosVivos(COINS, LARGO)); assert.equal(D.U.length, N); assert.equal(W.semillas, 1, "ya no hace falta volver a leerla"); for (const c of COINS) assert.ok(!D.M[c].C.includes(999), "ni un precio de OKX"); });

test("#708 · sin preparación sigue funcionando; la que se quedó fuera va antes la hora siguiente; un fallo de red tiene segunda oportunidad", async () => { const H0 = HB + 30 * H;
  const v = llena(H0); v.C150 = copia("hl", H0 - LARGO * H, H0 - 5 * H); let una = 0; const W = mundo({ vivo: v, falla: (c, b) => c === "C7" && b.type === "candleSnapshot" && una++ < 5 });
  const D = await en(H0 + H + 70e3, () => HL._datosVivos(COINS.slice(0, 60).concat("C150"), LARGO)); assert.equal(D.U.length, 61, "C7 falló 5 veces y entra al final"); assert.equal(W.pide.find((b) => b.req && b.req.coin !== "BTC").req.coin, "C150"); });

test("#708 · la preparación solo trabaja entre los minutos 40 y 55 y nunca manda órdenes", async () => { const H0 = HB + 40 * H;
  mundo({ vivo: {} }); assert.equal(await en(H0 + 16 * 60e3, () => HL.prepara(ahora, ahora)), null); assert.equal(await en(H0 + 58 * 60e3, () => HL.prepara(ahora, ahora)), null);
  const s = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), i = s.indexOf("export async function prepara("), t = s.slice(i, s.indexOf("async function datosVivos", i)); assert.doesNotMatch(t, /exchange\(|mandar\(|HL_AGENT_KEY/);
  const Hh = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"); const f = new Function("hhmm", Hh.match(/const vivasTxt=[^\n]*;/)[0] + "return vivasTxt")(() => "07:01"); assert.match(f({ n: 152, de: 152, t: 1 }), /152 de 152 criptos/); assert.match(f({ n: 100, de: 152, t: 1 }), /--stop/); assert.equal(f(null), ""); });

test("#708 · si una apertura falla, el motivo queda en el diario cifrado y nunca en el registro público; la exportación dice «podio trailing»", () => {
  const s = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(s, /for \(const x of hechos\) if \(\/\^\(⚠️\|🚨\)\/u\.test\(x\)\) privado\(x\);/); assert.ok(/^(⚠️|🚨)/u.test("⚠️ No he podido abrir X: motivo"));
  assert.match(fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), /k\.motor==="trailing"\?"podio trailing":"tendencia lenta"\),""\)/); });

test("#709 · un candidato que suspende el examen oculto lo dice aunque el laboratorio no haya apuntado el motivo", () => {
  const Hh = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), f = new Function(Hh.match(/const examenTxt=[^\n]*;/)[0] + "return examenTxt")();
  assert.match(f({ antes: { listo: true }, o: { ret: -0.0786, t: -2.36 } }), /pierde un 7,9 %/); assert.match(f({ antes: { listo: true }, o: { ret: 0.05, t: 0.8 } }), /fiabilidad 0,80 \(pide 1,5\)/);
  assert.equal(f({ antes: { listo: false }, o: { ret: -1 } }), "", "si aún no llega al examen, no se dice"); assert.equal(f({ antes: { listo: true } }), ""); });
