// #627 · 🐢 métodos «lentos» (tendencia en velas diarias): el laboratorio los prueba con salida por trailing de k × ATR diario o por giro (nunca por
//   reloj) y el bot real sabe operarlos igual: sin cierre por tiempo, trailing mirado cada hora, cierre por giro, sin recarga y sin abrir sin ATR.
import test from "node:test";
import assert from "node:assert/strict";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio, aperturas } = await import("./hl-mundo.mjs");
const { decrypt } = await import("../runner/real-cfg.mjs");
const C2 = await import("../runner/caza-hl2.mjs");
const estadoDe = async (W) => JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));
const H = 3600e3, n = 24 * 160, T0 = Date.UTC(2026, 0, 1), T = Array.from({ length: n }, (_, i) => T0 + i * H);
const serie = (f) => { const C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), V = new Float64Array(n).fill(1), F = new Float64Array(n); for (let i = 0; i < n; i++) { C[i] = f(i); Hi[i] = C[i] * 1.004; Lo[i] = C[i] * 0.996; } return { C, Hi, Lo, V, F }; };
const forma = (i) => (i < 24 * 110 ? 100 * Math.exp(-0.0002 * i) * (1 + 0.02 * Math.sin(i / 50)) : 100 * Math.exp(-0.0002 * 24 * 110) * Math.exp(0.0015 * (i - 24 * 110)));

test("laboratorio: las familias lentas van al FINAL (no mueven los índices de las demás) y señalan solo al cierre del día", () => {
  const S = C2.senales({}), L = S.map((x, j) => (x.lenta ? j : -1)).filter((j) => j >= 0), D0 = S.findIndex((x) => x.diaria);
  assert.ok(L.length >= 6 && D0 > 0); assert.ok(L.every((j) => j >= D0), "las lentas van tras las horarias (no mueven índices)");
  const d = serie(forma); for (const j of L) { const o = S[j].fn(d, T); for (let i = 0; i < n; i++) if (o[i]) assert.ok(C2.finDia(T, i), "solo a las 23 h UTC (cierre del día)"); }
  const med = S.find((x) => x.lenta && x.p.f === 20 && x.p.s === 50).fn(d, T); assert.ok([...med].some((x) => x === 1), "el giro al alza da un cruce");
});

test("laboratorio: sin mirar el futuro (señales, ATR y salida)", () => {
  const d = serie(forma), i = 24 * 130 + 23, d2 = serie((k) => (k <= i ? forma(k) : forma(k) * 3));
  for (const s of C2.senales({}).filter((x) => x.lenta)) { const a = s.fn(d, T), b = s.fn(d2, T); for (let k = 0; k <= i; k++) assert.equal(a[k], b[k]); }
  assert.equal(C2.atrDiario(d, T, i), C2.atrDiario(d2, T, i));
  const j = C2.salidaTr(d, T, 24 * 115 + 23, 1, 3, null, n - 1), d3 = serie((k) => (k <= j ? forma(k) : 1)); assert.equal(C2.salidaTr(d3, T, 24 * 115 + 23, 1, 3, null, n - 1), j);
});

test("laboratorio: la salida es por trailing (k × ATR desde lo mejor) o por giro, nunca por reloj", () => {
  const sube = (i) => (i < 24 * 30 ? 100 + Math.sin(i / 3) : i < 24 * 120 ? 100 * Math.exp(0.0008 * (i - 24 * 30)) : 100 * Math.exp(0.0008 * 24 * 90) * Math.exp(-0.003 * (i - 24 * 120)));
  const d = serie(sube), i0 = 24 * 40 + 23, j = C2.salidaTr(d, T, i0, 1, 3, null, n - 1);
  assert.ok(j > 24 * 120 && j < 24 * 125, "aguanta toda la subida y sale poco después de girar: " + (j / 24).toFixed(1));
  const atr0 = C2.atrDiario(d, T, i0); let ext = 0; for (let k = i0; k < j; k++) ext = Math.max(ext, d.C[k]); assert.ok(d.C[j] < Math.max(ext, d.C[j]) - 3 * atr0 * d.C[i0] + 1e-9);
  const sig = new Int8Array(n); sig[24 * 60 + 23] = -1; assert.equal(C2.salidaTr(d, T, i0, 1, 3, sig, n - 1), 24 * 60 + 23, "giro: la señal contraria la cierra");
});

const lenta = { h: 0, sl: 0, tr: 3 };
const metodoLento = () => { HL.deps.metodo = async () => ({ x: { g: lenta, n: "Tendencia lenta (medias diarias) {} · sin filtro · sale por trailing de 3 ATR o por giro · stop no", k: "m1" }, IA: [], U: ["BTC", "ETH", "SOL"], autorizado: true }); };

test("real: abre una lenta con su trailing apuntado y NO la cierra por reloj aunque pasen semanas", async () => {
  const W = mundo({ eq: 100, neto: 100, quiere: [{ c: "ETH", dir: 1, g: lenta, k: "m1", atr: 0.05 }] }); conecta(W); metodoLento();
  await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 1); const S = await estadoDe(W); assert.equal(S.pm.ETH.tr, 3); assert.equal(S.pm.ETH.atr, 0.05); assert.ok(S.pm.ETH.ext > 0);
  const W2 = mundo({ eq: 100, neto: 100, pos: [{ c: "ETH", szi: 2, px: 10, edadH: 900 }], quiere: [] }); W2.estadoIni.pm.ETH = { h: 0, sl: 0, tr: 3, atr: 0.05, ext: 10, px0: 10, lado: 1, k: "m1", t0: Date.now() - 900 * H }; conecta(W2); metodoLento();
  await silencio(() => HL.ronda()); assert.ok(!W2.ordenes.some((o) => o.reduce && !o.stop && o.c === "ETH"), "900 h abierta y sin cierre por tiempo");
});

test("real: el trailing sube con el precio y, si el precio lo cruza, cierra", async () => {
  const W = mundo({ eq: 100, neto: 100, px: { ETH: 13 }, pos: [{ c: "ETH", szi: 2, px: 10, edadH: 50 }], quiere: [] }); W.estadoIni.pm.ETH = { h: 0, sl: 0, tr: 3, atr: 0.05, ext: 12, px0: 10, lado: 1, k: "m1", t0: Date.now() - 50 * H }; conecta(W); metodoLento();
  await silencio(() => HL.ronda()); assert.equal((await estadoDe(W)).pm.ETH.ext, 13, "el mejor precio sube a 13");
  const W2 = mundo({ eq: 100, neto: 100, px: { ETH: 11.4 }, pos: [{ c: "ETH", szi: 2, px: 10, edadH: 50 }], quiere: [] }); W2.estadoIni.pm.ETH = { h: 0, sl: 0, tr: 3, atr: 0.05, ext: 13, px0: 10, lado: 1, k: "m1", t0: Date.now() - 50 * H }; conecta(W2); metodoLento();
  await silencio(() => HL.ronda()); assert.ok(W2.ordenes.some((o) => o.reduce && !o.stop && o.c === "ETH"), "13 − 3 × 0,05 × 10 = 11,5 > 11,4: cierra"); assert.ok(W2.avisos.some((t) => /saltó su trailing/.test(t)));
});

test("real: la señal contraria (giro) cierra una lenta; no se recarga; sin ATR no se abre", async () => {
  const W = mundo({ eq: 100, neto: 100, pos: [{ c: "ETH", szi: 2, px: 10, edadH: 50 }], quiere: [] }); W.estadoIni.pm.ETH = { h: 0, sl: 0, tr: 3, atr: 0.05, ext: 10, px0: 10, lado: 1, k: "m1", t0: Date.now() - 50 * H };
  W.giros = [{ c: "ETH", dir: -1, k: "m1" }]; conecta(W); metodoLento(); await silencio(() => HL.ronda());
  assert.ok(W.ordenes.some((o) => o.reduce && !o.stop && o.c === "ETH")); assert.ok(W.avisos.some((t) => /tendencia ha girado/.test(t)));
  const W2 = mundo({ eq: 300, neto: 300, pos: [{ c: "ETH", szi: 1, px: 10, edadH: 5 }], quiere: [] }); W2.estadoIni.pm.ETH = { h: 0, sl: 0, tr: 3, atr: 0.05, ext: 10, px0: 10, lado: 1, k: "m1", t0: Date.now() - 5 * H, sz: 1 }; conecta(W2); metodoLento();
  await silencio(() => HL.ronda()); assert.equal(aperturas(W2).length, 0, "una lenta pequeña no se recarga");
  const W3 = mundo({ eq: 100, neto: 100, quiere: [{ c: "ETH", dir: 1, g: lenta, k: "m1" }] }); conecta(W3); metodoLento(); await silencio(() => HL.ronda()); assert.equal(aperturas(W3).length, 0, "sin ATR no sabría su trailing");
});
