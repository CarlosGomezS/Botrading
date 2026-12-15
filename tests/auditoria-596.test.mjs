// #596 · arreglos de la 5.ª auditoría externa (de #594): ALTO-01, ALTO-02, MEDIO-01…09, BAJO-10
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, abiertas, silencio, otraHora } = await import("./hl-mundo.mjs");
const { encrypt, decrypt } = await import("../runner/real-cfg.mjs");
const PV = await import("../runner/privado-pub.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const estadoDe = async (W) => JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));
const cs = (W) => abiertas(W).map((x) => x.c).sort();

test("ALTO-01 · la entrada y su stop van JUNTOS (normalTpsl): un solo stop, del tamaño exacto, sin mandar otro aparte", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); await silencio(() => HL.ronda());
  assert.deepEqual(cs(W), ["BTC"]); assert.equal(W.conjuntas, 1); assert.ok(!W.stopsMandados, "no hace falta el stop aparte");
  const st = W.stops.filter((z) => z.coin === "BTC"); assert.equal(st.length, 1); assert.equal(+st[0].sz, W.pos.BTC.szi); assert.equal(st[0].reduceOnly, true);
  const S = await estadoDe(W); assert.ok(S.misStops.includes(st[0].oid), "y queda apuntado como stop del bot");
});

test("ALTO-01 · si Hyperliquid rechaza el envío conjunto, se apunta y se vuelve al sistema de siempre (stop aparte)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); W.tpslNo = true; await silencio(() => HL.ronda());
  assert.deepEqual(cs(W), [], "esa orden no entró"); const S = await estadoDe(W); assert.ok(S.sinTpsl);
  W.conjuntas = 0; await otraHora(W); assert.equal(W.conjuntas, 0, "ya no lo intenta junto"); assert.deepEqual(cs(W), ["BTC"]); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1);
});

test("ALTO-02 · si el veto no se puede COMPROBAR (422 sin etiqueta real), «Cerrar» cierra igual pero te avisa de que podría reabrirse", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W); await silencio(() => HL.ronda());
  const f0 = W.fetch; W.fetch = async (u, i) => { const s = String(u); if (s.endsWith("/git/refs") && i && i.method === "POST" && JSON.parse(i.body).ref.includes("hl-veto-")) return { ok: false, status: 422, json: async () => ({}), text: async () => "" }; return f0(u, i); }; HL.deps.fetch = W.fetch;
  process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "cerrar", cs: ["BTC"], t: new Date().toISOString(), veto: true }), process.env.REAL_VIEW_PASS)) });
  try { await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  assert.ok(!W.pos.BTC, "cerrada"); assert.ok(W.avisos.some((a) => /No he podido apuntar que NO la vuelva a abrir en 24 h/.test(a)), "y te lo dice");
  assert.match(leer("runner/hl-real.mjs"), /const mx = await cerrojo\(6 \* 60e3\)/);
});

test("BAJO-10 · el cerrojo colgado solo se quita si JUSTO antes sigue siendo el mismo", () => {
  assert.match(leer("runner/hl-real.mjs"), /if \(o2 && o2\.sha === o\.sha\) \{ log\("Cerrojo colgado/);
});

test("MEDIO-07 · el semáforo exige velas de verdad: sin la de hace 30 días (rellenada) → «sin datos» y esa hora no abre cortos", async () => {
  const n = 800, C = Float64Array.from({ length: n }, (_, i) => (i <= 79 ? 100 : 111)), R = new Uint8Array(n).fill(1); for (let i = 77; i <= 81; i++) R[i] = 0;
  assert.equal(HL.semaforo({ M: { BTC: { C, R } } }).r, "sindatos"); R[79] = 1; assert.equal(HL.semaforo({ M: { BTC: { C, R } } }).r, "alcista");
  const W = mundo({ quiere: [{ c: "BTC", dir: -1 }, { c: "ETH", dir: 1 }] }); conecta(W); W.sem = { c30: null, r: "sindatos" }; await silencio(() => HL.ronda()); assert.deepEqual(cs(W), ["ETH"]);
});

test("MEDIO-05 · la financiación del investigador es EXACTAMENTE la de la cartera (mismo resultado por operación)", async () => {
  const INV = await import("../runner/investigador.mjs"), { cartera } = await import("../runner/caza-hl.mjs"), F = await import("../runner/formula.mjs");
  const n = 400, C = new Float64Array(n).fill(100), Hi = new Float64Array(n).fill(100.1), Lo = new Float64Array(n).fill(99.9), O = new Float64Array(n).fill(100), V = new Float64Array(n).fill(1), Fd = Float64Array.from({ length: n }, (_, i) => ((i * 7) % 11) * 0.0001 - 0.0004);
  C[230] = 103; const M = { X: { C, Hi, Lo, O, V, F: Fd } }, A = INV.futuros(M, ["X"], n)[0], NS = F.SLS.length;
  for (const [di, dir] of [[0, 1], [1, -1]]) { const hi = F.HS.indexOf(24), i = 206, fut = A[((di * F.HS.length + hi) * NS + 0) * n + i], z = cartera([[i, "X", dir, i + 24, 0]], M, 200, n - 1, 1, 0);
    assert.ok(Math.abs(fut - z.ret) < 1e-9, `dir ${dir}: ${fut} vs ${z.ret}`); }
});

test("MEDIO-02/03/04 · el estudio: todos los candidatos (el examen oculto aparte), «analizadas» y el periodo anterior con su nombre honesto", () => {
  const e = leer("runner/estudio.mjs"); assert.match(e, /return \(v\.casi \|\| \[\]\)\.filter\(\(c\) => c && c\.r\)\.map/); assert.doesNotMatch(e, /c\.o && \+c\.o\.ret > 0\)\.map/);
  assert.match(e, /anteriorConUmbralReciente:/); assert.doesNotMatch(e, /nuncaVisto:/); assert.match(e, /analizadas: D\.U\.length/);
});

test("MEDIO-01 · el texto libre (y lo que sale de tu chat) va CIFRADO en las ramas públicas; con la clave se recupera entero", async () => {
  const mem = { pesos: {}, saber: "Vivo en Calle Ejemplo 14. Mi clave es caballo-azul.", lecT: [{ t: "x", txt: "lección privada" }], hipotesis: [{ idea: "📥 Mi idea: Calle Ejemplo", r: { f: 1 } }, { idea: "idea de la IA", r: { f: 2 } }], casi: [{ k: "a", ap: 1, titulo: "Idea de Carlos", idea: "texto", r: {} }] };
  const pub = await PV.privatiza(mem, "clave-de-prueba", { campos: PV.PRIV_INVESTIGADOR }), txt = JSON.stringify(pub);
  assert.doesNotMatch(txt, /Calle Ejemplo|caballo|lección privada|Carlos/); assert.equal(pub.hipotesis[1].idea, "idea de la IA", "lo que no es del chat sigue igual"); assert.deepEqual(pub.hipotesis[0].r, { f: 1 }, "las fórmulas siguen en abierto");
  const d = await PV.desprivatiza(pub, ["otra", "clave-de-prueba"]); assert.ok(d.ok); assert.deepEqual(d.obj, mem);
  assert.equal((await PV.desprivatiza(pub, ["mala"])).ok, false); await assert.rejects(PV.privatiza(mem, ""), /sin contraseña/);
  const inv = leer("runner/investigador.mjs"); assert.match(inv, /JSON\.stringify\(await privatiza\(mem, env\("REAL_VIEW_PASS"\)/); assert.match(inv, /if \(!d\.ok\) throw new Error\("no puedo abrir su texto cifrado/);
  assert.match(leer("runner/aporta.mjs"), /await privatiza\(mezclaLab\(ant\.obj, id, res\), PASS\(\)\[0\], \{ campos: PRIV_APORTES, todo: true \}\)/);
  assert.match(leer(".github/workflows/investigador.yml"), /REAL_VIEW_PASS: \$\{\{ secrets\.REAL_VIEW_PASS \}\}/); assert.match(leer("index.html"), /async function abrePriv\(v\)/);
});
