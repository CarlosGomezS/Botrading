// v2.0 · #563 · 2.ª auditoría externa: arreglos del paquete 1
import test from "node:test";
import assert from "node:assert/strict";
import { cartera, caidaHoraria } from "../runner/caza-hl.mjs";
import { readFileSync } from "node:fs";

const mk = (C) => ({ C, O: C.map((c, i) => (i ? C[i - 1] : c)), Hi: C.slice(), Lo: C.slice(), F: C.map(() => 0) });

test("#563 · punto 8: el laboratorio aplica el stop de emergencia del 25 % a los métodos sin stop, igual que el bot real", async () => {
  const { STOP_EMERG } = await import("../runner/hl-real.mjs"), { STOP_EMERG_LAB } = await import("../runner/caza-hl.mjs");
  assert.equal(STOP_EMERG_LAB, STOP_EMERG, "mismo stop en laboratorio y real");
  // largo a 100, cae a 70 (‑30 %) y se recupera a 110: el bot real lo habría cerrado en el 25 %
  const M = { X: mk([100, 100, 100, 70, 90, 110, 110, 110]) }, ops = [[1, "X", 1, 5]];
  const z = cartera(ops, M, 0, 8, 1, 0);
  assert.ok(z.ret < -0.25, "pierde como en real (antes ganaba un 10 %): " + z.ret);
  assert.ok(caidaHoraria(ops, M, 0, 8, 1, 0) >= 0.25);
  // con su propio stop, se respeta el suyo
  assert.ok(cartera(ops, M, 0, 8, 1, 0.1).ret < -0.1 && cartera(ops, M, 0, 8, 1, 0.1).ret > -0.2);
});

test("#563 · punto 8: el investigador también simula el stop del 25 % en sus fórmulas sin stop", async () => {
  const s = (await import("node:fs")).readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8");
  assert.match(s, /sl = stopReal\(F\.SLS\[si\]\)/);
});

test("#563 · punto 5: CAZA_SEMILLA fija también los 16 tramos (antes dependían de la semana)", () => {
  const s = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(s, /const TRAMOS = tramosAlAzar\(CORTE_OCULTO, \+env\("CAZA_SEMILLA"\) \? azarFijo\(/);
});

test("#563 · punto 11: los ajustes de Hyperliquid no se pierden si GitHub cancela un guardado en espera (cada envío lleva todos los pendientes)", async () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const a = h.indexOf('const HLP="hxHlPend"'), b = h.indexOf("\nfunction ", h.indexOf("async function hlPendRevisa"));
  assert.ok(a > 0 && b > a, "existe el gestor de pendientes");
  const mem = {}, envios = [], MM = { hlCtl: null };
  const localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const window = { __CLOUD: { tok: () => "t", ri: () => ({ o: "o", r: "r" }) } };
  const pwGet = () => "clave", encrypt = async (txt, pw) => ({ enc: 1, c: txt, pw });   /* #619 · el cambio va cifrado con la contraseña */
  const fetch = async (u, i) => { const sob = JSON.parse(JSON.parse(i.body).inputs.cambio); assert.equal(sob.enc, 1); assert.equal(sob.pw, "clave"); const o = JSON.parse(sob.c); assert.equal(o.tipo, "ajustes"); const c = o.cambio; assert.ok(c._v && Object.keys(c._v).length, "#567 · lleva la hora de cada ajuste"); delete c._v; envios.push(c); return { status: 204 }; };
  const F = new Function("localStorage", "window", "fetch", "MM", "globalThis", "pwGet", "encrypt", "hxAviso", h.slice(a, b) + "\nreturn { hlPendVivo, hlPendLee, hlPendPon, hlCambio, hlEnvia, hlPendRevisa };");
  const X = F(localStorage, window, fetch, MM, { __errC() {} }, pwGet, encrypt, () => {});
  // dos cambios seguidos: el segundo envío lleva también el primero
  const clic = async (k, v) => { const P = X.hlPendVivo(null); P[k] = { v, t: Date.now() }; await X.hlEnvia(X.hlCambio(P)); X.hlPendPon(P); };
  await clic("freno", 0.25); await clic("estado", "parado");
  assert.deepEqual(envios[1], { freno: 0.25, estado: "parado" }, "si GitHub cancela el primero, el segundo lo incluye");
  assert.ok(/"parado"/.test(JSON.stringify(envios[1])), "y el «Parar» sigue cerrando al momento");
  // cuando la app ve guardado el freno, deja de reenviarlo
  X.hlPendVivo({ freno: 0.25, estado: "on" }); assert.deepEqual(Object.keys(X.hlPendLee()), ["estado"]);
  // atascado más de 4 min: se reenvía sola
  const P = X.hlPendLee(); P.estado.t -= 5 * 60e3; X.hlPendPon(P); MM.hlCtl = { estado: "parado" }; MM.hlCtlR = { estado: "on" };   /* #806 · lo que enseña la app no cuenta: solo lo leído de GitHub */
  await X.hlPendRevisa(); await X.hlPendRevisa();
  assert.equal(envios.length, 3, "no se reenvía dos veces seguidas"); assert.deepEqual(envios[2], { estado: "parado" });
  // a los 30 min se olvida
  const Q = X.hlPendLee(); Q.estado.t -= 40 * 60e3; X.hlPendPon(Q); assert.deepEqual(X.hlPendVivo(null), {});
});

test("#563 · opción B: 10 operaciones que ganan o pierden JUNTAS el mismo día cuentan como un solo día, no como 10 pruebas (t no inflada)", () => {
  // 10 criptos que se mueven igual; cada día se abren las 10 a la vez durante 12 h. Días buenos y malos alternos, algo más buenos.
  const N = 24 * 60, mov = Array.from({ length: 60 }, (_, d) => (d % 3 === 2 ? -0.02 : 0.018)), M = {}, U = Array.from({ length: 10 }, (_, k) => "C" + k);
  const C = new Float64Array(N); C[0] = 100; for (let i = 1; i < N; i++) { const d = Math.floor(i / 24), h = i % 24; C[i] = C[i - 1] * (h >= 1 && h <= 12 ? 1 + mov[d] / 12 : 1); }
  for (const c of U) M[c] = { C, Hi: C, Lo: C, O: C, F: new Float64Array(N) };
  const ops = []; for (let d = 0; d < 59; d++) for (const c of U) ops.push([d * 24, c, 1, d * 24 + 12]);
  const z = cartera(ops, M, 0, N, 10, 0.5);
  assert.ok(z.tOp > 2 * z.tD, `por operación ${z.tOp} · por días ${z.tD}`);
  assert.equal(z.t, Math.min(z.tOp, z.tD), "cuenta la más baja");
});

test("#563 · opción B: el vecino tiene que pasar lo mismo que el original (no basta con ganar algo)", () => {
  const s = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(s, /const vecinoOk = \(r\) => !!\(r\.okA && r\.okB && r\.o\.ret > 0 && r\.o\.pf >= 1 && r\.c2\.ret > 0 && \(\+r\.o\.n \|\| 0\) >= OOS_N && \(\+r\.o\.t \|\| 0\) >= LIS\.oos\)/, "#568 · con t mínima");
  assert.match(s, /ok: vecinoOk\(r\), ret:/);
});


// ---------- #568 · 3.ª auditoría, paquete B ----------
test("#568 · con costes dobles también se dobla el deslizamiento del stop", async () => {
  const { salidaStop } = await import("../runner/caza-hl.mjs"), d = { C: [100, 100, 80], O: [100, 100, 99], Hi: [100, 100, 100], Lo: [100, 100, 80] };
  const r1 = salidaStop(d, 2, 100, 1, 0.1), r2 = salidaStop(d, 2, 100, 1, 0.1, 2); assert.ok(r2 < r1, `${r2} < ${r1}`);
});
test("#568 · la t diaria usa el día REAL de cierre (si salta el stop) y el peso del capital; la del investigador cuenta todos los días", () => {
  const h = readFileSync(new URL("../runner/caza-hl.mjs", import.meta.url), "utf8"); assert.match(h, /FINR\.set\(o, fin\);/); assert.match(h, /FINR\.has\(o\) \? FINR\.get\(o\) : o\[3\]/);   /* #619 · el día real de cierre se apunta aparte, sin tocar la operación */ assert.match(h, /eq0\(o\) \/ Math\.max\(1e-9, eq\)/);
  const iv = readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8"); assert.match(iv, /for \(let d = 0; d < dias; d\+\+\) \{ const v = DS\[d\]; D\+\+;/);
});
test("#568 · el salto entre el cierre de la vela y la entrada cuenta en el freno de deslizamiento, y no se persigue más de un 1 % (#788)", async () => {
  const HL = await import("../runner/hl-real.mjs"); assert.equal(HL.PERSIGUE_MAX, 0.01);   // #788
  assert.match(readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), /x\.x === "señal" \|\| x\.x === "cierra"/);
});
test("#568 · el chat trata el material como información, no como órdenes", async () => {
  const A = await import("../runner/aporta.mjs"); assert.match(A.promptAporte("hola", [], {}), /MATERIAL NO FIABLE/);
});

// ---------- #569 · 3.ª auditoría, seguridad de la app ----------
test("#569 · solo tokens fine-grained (github_pat_), sin plan B débil para la contraseña y con las claves del móvil cifradas", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(h, /\/\^\(github_pat_\|ghp_\)\//, "ya no acepta ghp_"); assert.match(h, /if\(!\/\^github_pat_\/\.test\(tok\)\)/);
  assert.doesNotMatch(h, /localStorage\.setItem\("rlk"/, "la llave ya no se guarda junto al texto cifrado");
  assert.doesNotMatch(h, /localStorage\.setItem\("tgdev"/); assert.doesNotMatch(h, /localStorage\.setItem\(n,t\[n\]\)/);
  assert.match(h, /function secGet\(k\)/); assert.match(h, /const SEC_N=\["gemkey","groqkey","orkey","tgdev"\]/);
});

test("#569 · el almacén cifrado: guarda cifrado, lee en la sesión y migra las claves que estaban en claro", async () => {
  /* #579 · secGet/secSet/secDel y SEC_N van al principio del script principal; el cifrado (secGuarda/secCarga) sigue en su bloque: se juntan los dos trozos */
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), a1 = h.indexOf("const SEC_N="), b1 = h.indexOf("function secDel(k){secSet(k,null)}") + "function secDel(k){secSet(k,null)}".length, a2 = h.indexOf("async function secGuarda(){"), b2 = h.indexOf("if(mig)await secGuarda()}") + "if(mig)await secGuarda()}".length;
  assert.ok(a1 > 0 && b1 > a1 && a2 > b1 && b2 > a2, "los dos trozos, en orden");
  const ls = {}, ss = {}, mk = (m) => ({ getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } });
  ls.gemkey = "AIza-en-claro"; let key = null;
  const devKey = async (crear) => { if (!key && crear) key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); return key; };
  const b64e = (u) => Buffer.from(new Uint8Array(u)).toString("base64"), b64u = (x) => Uint8Array.from(Buffer.from(x, "base64"));
  const F = new Function("localStorage", "sessionStorage", "devKey", "b64e", "b64u", "globalThis", h.slice(a1, b1) + "\n" + h.slice(a2, b2) + "\nreturn { secGet, secSet, secCarga, secGuarda };");
  let X = F(mk(ls), mk(ss), devKey, b64e, b64u, { __errC() {} });
  await X.secCarga(); assert.equal(ls.gemkey, undefined, "ya no está en claro"); assert.ok(ls.secv1 && !ls.secv1.includes("AIza"), "guardada cifrada"); assert.equal(X.secGet("gemkey"), "AIza-en-claro");
  X.secSet("tgdev", '{"tok":"123:abc","chat":"5"}'); await X.secGuarda(); assert.ok(!JSON.stringify(ls).includes("123:abc"));
  for (const k of Object.keys(ss)) delete ss[k]; X = F(mk(ls), mk(ss), devKey, b64e, b64u, { __errC() {} }); assert.equal(X.secGet("gemkey"), null, "nueva sesión sin descifrar: nada");
  await X.secCarga(); assert.equal(X.secGet("gemkey"), "AIza-en-claro"); assert.match(X.secGet("tgdev"), /123:abc/);
});
