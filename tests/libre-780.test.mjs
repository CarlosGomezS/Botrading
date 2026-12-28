// #780 · «Libre» sin apalancar, fuera el modo especulativo de Ajustes (no hacía nada) y copia reciente de las aprobaciones si GitHub falla
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
Object.assign(process.env, { GITHUB_TOKEN: "tok", GITHUB_REPOSITORY: "prueba/repo", GITHUB_SHA: "a".repeat(40), REAL_VIEW_PASS: "clave-de-prueba", HL_AGENT_KEY: "1".repeat(64), HL_WALLET: "0x" + "b".repeat(40) });
const { HL, mundo, conecta, silencio } = await import("./hl-mundo.mjs"), { PROTOCOLO } = await import("../runner/examen.mjs"), { openAny } = await import("../runner/real-cfg.mjs");
const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), hora = 3600e3;
const met = { k: "m1", n: "método m1", g: { a: 0, b: null, f: "sin filtro", h: 0, sl: 0.08, tr: 3 }, o: { n: 40, t: 3.2, pf: 1.5, ret: 0.12, dd: 0.12 }, c2: { ret: 0.05 }, is: { dd: 0.12 }, cuar: { ok: true } };
const doc = { protocolo: PROTOCOLO, aprobadas: [] };
const con = async (aprob, copia) => { const F0 = HL.deps.fetch, E0 = HL.deps.espera; HL.deps.espera = async () => {}; HL.deps.fetch = async (u) => { u = String(u); if (u.includes("/aprobaciones/")) return aprob(); return { ok: false, status: 404, json: async () => ({}) }; }; try { return await silencio(() => HL.metodo(1, false, [], null, null, null, null, "trailing", null, false, copia)).catch((e) => ({ sigue: String(e.message) })); } finally { HL.deps.fetch = F0; HL.deps.espera = E0; } };
const f503 = () => ({ ok: false, status: 503, json: async () => ({}) }), red = () => { throw new Error("fetch failed"); }, roto = () => ({ ok: true, status: 200, json: async () => ({ roto: 1 }) }), medio = () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError("Unexpected end of JSON input"); } });
const cerrado = (m) => !!(m && m.sinAprobacion);
test("si GitHub falla, vale la última copia buena de menos de 6 horas (y solo esa)", async () => {
  const c = (h, j = doc) => ({ t: Date.now() - h * hora, j });
  for (const f of [f503, red]) { assert.ok(!cerrado(await con(f, c(1)))); assert.ok(!cerrado(await con(f, c(5.9)))); for (const x of [null, undefined, c(6.1), c(-1), { j: doc }, { t: "x", j: doc }, c(1, { roto: 1 }), c(1, { protocolo: "otro", aprobadas: [] })]) assert.ok(cerrado(await con(f, x)), JSON.stringify(x)); }
});
test("un archivo que SÍ llega pero está roto o manipulado nunca se tapa con la copia", async () => { for (const f of [roto, medio]) assert.ok(cerrado(await con(f, { t: Date.now() - hora, j: doc }))); });
test("ronda completa: guarda la copia, la usa en el fallo sin rejuvenecerla, y a las 6 horas vuelve a cerrar", async () => {
  const W = mundo({ ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1, motor: "trailing" }, lab: { aprobadas: [], podioTr: [], criptos: ["BTC", "ETH", "SOL"] }, aprob: doc }); conecta(W); HL.deps.metodo = null;
  const est = async () => (await openAny(W.guardado, ["clave-de-prueba"])).j;
  W.lab = { aprobadas: [met], criptos: ["BTC", "ETH", "SOL"] };
  /* cada ronda, como si fuera la hora siguiente: sin el candado de la hora y con el estado guardado hace 2 h */
  const { encrypt } = await import("../runner/real-cfg.mjs"), otra = async (toca) => { const S = await est(); if (toca) toca(S); W.refs.clear(); const t = new Date(Date.now() - 2 * hora).toISOString(); S.t = t; W.guardado = { enc: 1, t, ...(await encrypt(JSON.stringify(S), "clave-de-prueba")) }; await silencio(() => HL.ronda()); assert.notEqual(W.guardado.t, t, "la ronda se ha hecho de verdad"); return est(); };
  await silencio(() => HL.ronda()); const a = await est(); assert.ok(a.aprobCopia && a.aprobCopia.t > 0 && a.aprobCopia.j.protocolo === PROTOCOLO, "guarda la copia");
  W.aprobFallo = 503; const b = await otra(); assert.equal(b.aprobCopia.t, a.aprobCopia.t, "la hora de la copia no cambia al usarla"); assert.ok(!b.aprobErr && b.metodo, "sigue con su método"); assert.ok(!W.avisos.some((t) => /aprobaciones del examen/.test(t)));
  const c = await otra((S) => { S.aprobCopia.t -= 7 * hora; }); assert.equal(c.aprobErr, 1); assert.ok(W.avisos.some((t) => /aprobaciones del examen/.test(t)), "copia vieja: cierra y avisa");
  W.aprobFallo = null; W.aprob = { roto: 1 }; const d = await otra((S) => { S.aprobCopia.t = Date.now(); delete S.aprobErr; }); assert.equal(d.aprobErr, 1, "archivo manipulado: no se tapa con la copia");
});
test("Real · «Libre» es lo que queda sin apalancar, y dice si está todo ocupado", () => {
  const m = H.match(/const hlLibre=(\([^)]*\)=>[^;]+);/); assert.ok(m); const f = eval(m[1]);
  assert.equal(+f(1000, 100, 900, 800).toFixed(2), 100); assert.equal(f(1000, 50, 900, 800), 0); assert.equal(f(600, 100, 0, 550), 550); assert.equal(f(null, 100, 0, 5), null); assert.equal(f(600, 100, 100, null), 500);
  assert.match(H, /Libre<b>'\+usd\(hlLibre\(eq,k\.uso,inv,L&&L\.libre\)\)/); assert.match(H, /"todo ocupado"/); assert.doesNotMatch(H, /usd\(L&&L\.libre!=null\?L\.libre:null\)/);
});
test("Ajustes ya no enseña el modo especulativo (con trailing no hacía nada)", () => { assert.doesNotMatch(H, /ch\("esp",/); assert.doesNotMatch(H, /modo especulativo: "\+\(k\.esp/); });
