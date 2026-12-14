// v2.0 · #568 · 🧠 memoria del chat: reconoce lo ya probado, recupera su resultado, detecta variantes, no revela el examen oculto y no inventa
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import * as MEM from "../runner/memoria-chat.mjs";
import * as F from "../runner/formula.mjs";
import { encrypt, decrypt } from "../runner/real-cfg.mjs";

// una estrategia RECHAZADA (no ganó en entrenamiento), con datos del examen oculto que NUNCA deben salir
const rA = F.valida({ f: ["y", ["mayor", ["z", ["s", "financiacion"], 24], 2.5], ["mayor", ["s", "financiacion"], 0]], lado: 1, q: 6, dir: -1, h: 3, s: 2, u: 0.5 }), kA = F.clave(rA);
const rApr = F.valida({ f: ["rango", ["cambio", ["s", "cierre"], 24]], lado: 1, q: 6, dir: 1, h: 4, s: 2 }), rDesc = F.valida({ f: ["rango", ["z", ["s", "volumen"], 24]], lado: 0, q: 1, dir: 1, h: 4, s: 2 });
const rVal = F.valida({ f: ["-", ["s", "cierre"], ["ema", ["s", "cierre"], 24]], lado: 1, q: 5, dir: 1, h: 2, s: 1 }), kVal = F.clave(rVal);
const SECRETO = /-32[.,]2|aprueba|examen|oculto|"oc"|\boos\b|-0\.322/i;
const apl = { v: 1, ideas: [{ id: "x1", t: "2026-12-08T11:00:00Z", titulo: "Carry contrario de financiación", idea: "corto con financiación extrema", r: rA, k: kA }, { id: "x2", t: "2026-12-08T10:00:00Z", titulo: "Distancia a la media", idea: "i", r: rVal, k: kVal }], saber: [{ txt: "Según el material: la financiación extrema precede giros" }] };
const inv = { apRes: { [kA]: { t: "2026-12-08T12:25:59Z", res: "no gana en entrenamiento (-80.6 %, 4.51 op/día) · pulida: no gana (7.6 %, 0.11 op/día)", gana: false }, [kVal]: { t: "2026-12-08T12:00:00Z", res: "pulida: gana (20 %) · validación 12.5 % · examen oculto -32.2 %", gana: true } },
  apInfo: { [kA]: { ex: { aprueba: false, oc: -32.2, n: 150 } }, [kVal]: { ex: { aprueba: true, oc: 9.9 } } }, aprobadas: [{ k: F.clave(rApr), r: rApr, nom: "aprobada", ex: { oc: -32.2 } }], descartes: [F.clave(rDesc)], casi: [{ o: { ret: -0.322 } }], hipotesis: [] };

test("#568 · reconoce una estrategia ya rechazada y recupera su resultado verificado", () => {
  const cat = MEM.catalogo(apl, inv), M = MEM.compara(rA, cat);
  assert.equal(M[0].tipo, "exacta"); assert.equal(M[0].ref.titulo, "Carry contrario de financiación"); assert.equal(M[0].ref.fase, "cae_entreno");
  assert.match(M[0].ref.res, /no gana en entrenamiento \(-80\.6 %, 4\.51 op\/día\)/, "recupera las cifras tal cual");
  const d = MEM.decide(M[0]); assert.equal(d.accion, "no_repetir"); assert.match(d.txt, /no ganó en entrenamiento/);
});

test("#568 · detecta variantes (mismos parámetros cambiados, otros números, fórmula parecida) y NO las descarta solas", () => {
  const cat = MEM.catalogo(apl, inv);
  const v1 = MEM.compara({ ...rA, h: 5 }, cat)[0]; assert.equal(v1.tipo, "misma_formula"); assert.ok(v1.cambia.some((c) => /duración/.test(c)));
  const v2 = MEM.compara({ ...rA, f: ["y", ["mayor", ["z", ["s", "financiacion"], 24], 2], ["mayor", ["s", "financiacion"], 0]] }, cat)[0]; assert.equal(v2.tipo, "misma_forma"); assert.ok(v2.cambia.some((c) => /2\.5.*→.*2/.test(c)));
  const v3 = MEM.compara({ ...rA, f: ["y", ["y", ["mayor", ["z", ["s", "financiacion"], 24], 2.5], ["mayor", ["s", "financiacion"], 0]], ["mayor", ["s", "hora"], 12.5]] }, cat)[0]; assert.equal(v3.tipo, "parecida"); assert.ok(v3.sim >= MEM.UMBRAL_PARECIDA && v3.sim < 1);
  for (const v of [v1, v2, v3]) { const d = MEM.decide(v); assert.equal(d.accion, "probar", "nunca se descarta una variante"); assert.match(d.txt, /Se prueba igualmente/); }
  assert.equal(MEM.decide(v1).prometedora, false, "solo cambia parámetros de algo que cayó: poco prometedora, con su motivo"); assert.equal(MEM.decide(v3).prometedora, true, "cambia la fórmula: merece experimento");
  assert.equal(MEM.decide(MEM.compara({ ...rVal, h: 4 }, cat)[0]).prometedora, true, "la original pasó la validación: la variante merece experimento");
});

test("#568 · no revela NADA del examen oculto (ni a la IA ni en las comparaciones) y lo examinado por el investigador sale igual sea aprobado o descartado", () => {
  const cat = MEM.catalogo(apl, inv), memo = MEM.bloqueMemoria(cat, apl.saber);
  assert.doesNotMatch(memo.txt, SECRETO, memo.txt); assert.doesNotMatch(memo.txt, /validaci/i, "#569 · la IA tampoco ve la validación"); assert.match(memo.txt, /«Distancia a la media».*ganó en entrenamiento \(lo que viene después es reservado\)/);
  const a = MEM.compara(rApr, cat)[0], b = MEM.compara(rDesc, cat)[0]; assert.equal(a.tipo, "exacta"); assert.equal(b.tipo, "exacta");
  assert.equal(a.ref.txt, b.ref.txt, "aprobado y descartado: el mismo texto"); assert.equal(MEM.decide(a).txt.replace(/«[^»]*»/, ""), MEM.decide(b).txt.replace(/«[^»]*»/, ""));
  const res = { ideas: [{ titulo: "x", r: rApr, k: F.clave(rApr) }, { titulo: "y", r: rDesc, k: F.clave(rDesc) }, { titulo: "z", r: rVal, k: kVal }] }, au = MEM.anota(res, cat, memo);
  assert.doesNotMatch(JSON.stringify([res, au]), SECRETO);
  assert.equal(MEM.limpiaResultado("pulida: gana · validación 3 % · examen oculto -5 % · aprobada"), "pulida: gana · validación 3 %");
});

test("#568 · no inventa: sin coincidencias dice que es nueva, y sin historial lo dice", () => {
  const cat = MEM.catalogo(apl, inv), r = F.valida({ f: ["rango", ["desv", ["s", "volumen"], 168]], lado: 0, q: 0, dir: 1, h: 1, s: 0 });
  assert.deepEqual(MEM.compara(r, cat), []); assert.equal(MEM.decide(undefined).accion, "nueva");
  const res = { ideas: [{ titulo: "nueva", r, k: F.clave(r) }] }, au = MEM.anota(res, cat, null); assert.equal(res.ideas[0].mem.accion, "nueva"); assert.equal(res.ideas[0].mem.ref, null); assert.equal(au.coincidencias[0].contra, null);
  assert.match(MEM.bloqueMemoria(MEM.catalogo(null, null)).txt, /\(vacío\)/); assert.match(MEM.REGLAS_MEMORIA, /no tengo registro de eso/);
  assert.deepEqual(MEM.compara(null, cat), []);
});

test("#568 · de punta a punta: el chat recibe el historial (sin examen), cada idea sale comparada, el duplicado no se repite y queda la auditoría CIFRADA", async () => {
  const A = await import("../runner/aporta.mjs");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aportes-mem-")), bare = path.join(tmp, "r.git"); execSync(`git init -q --bare "${bare}"`);
  const pass = "clave-de-prueba-123", m = { id: "mxmem01-abc123", t: Date.now(), txt: "¿Qué estrategias hemos probado ya? Y prueba esto: financiación extrema → corto" };
  const S = JSON.stringify({ enc: 1, ...(await encrypt(JSON.stringify(m), pass)) }); const viejo = { ...process.env }, cwd = process.cwd(); process.chdir(tmp); let prompt = "";
  Object.assign(process.env, { APORTES_GIT: bare, REAL_VIEW_PASS: pass, GEMINI_KEY: "g", GITHUB_TOKEN: "", GROQ_KEY: "", OPENROUTER_KEY: "", NVIDIA_KEY: "", ZAI_KEY: "", CF_ACCOUNT_ID: "", CF_AI_TOKEN: "" });
  const nueva = { f: ["rango", ["desv", ["s", "volumen"], 168]], lado: 0, q: 0, dir: 1, h: 1, s: 0 };
  A.deps.espera = async () => {};
  A.deps.fetch = async (u, o) => { u = String(u);
    if (u.includes("/aportes/aportes-lab.json")) return new Response(JSON.stringify(apl));
    if (u.includes("/investigador/investigador.json")) return new Response(JSON.stringify(inv));
    if (u.includes("/models?")) return new Response(JSON.stringify({ models: [] }));
    if (u.includes(":generateContent")) { prompt = JSON.parse(o.body).contents[0].parts[0].text;
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ tipo: "metodo", valido: true, resumen: "r", respuesta: "✅ verificado: el carry contrario no ganó en entrenamiento", aprendido: [], ideas: [
        { titulo: "Carry otra vez", idea: "la misma", receta: rA }, { titulo: "Carry 24 h", idea: "más larga", receta: { ...rA, h: 5 } }, { titulo: "Volumen raro", idea: "nueva", receta: nueva }] }) }] } }] })); }
    return new Response("", { status: 404 }); };
  try {
    Object.assign(process.env, { INPUT_ID: m.id, INPUT_K: "0", INPUT_N: "1", INPUT_TROZO: S }); await A.main();
    assert.match(prompt, /HISTORIAL DE EXPERIMENTOS/); assert.match(prompt, /\[VERIFICADO\] «Carry contrario de financiación».*no ganó en entrenamiento/); assert.match(prompt, /\[GUARDADO, sin comprobar\]/);
    const hist = prompt.slice(prompt.indexOf("HISTORIAL DE EXPERIMENTOS"), prompt.indexOf("GRAMÁTICA")); assert.doesNotMatch(hist, SECRETO, "la IA no ve nada del examen oculto");
    const w = path.join(tmp, "w"); execSync(`git clone -q -b aportes "${bare}" "${w}"`);
    const H = JSON.parse(await decrypt(JSON.parse(fs.readFileSync(path.join(w, "aportes.json"), "utf8")), pass)).hilo, I = H[0].ia.ideas;
    assert.equal(I[0].mem.tipo, "exacta"); assert.equal(I[0].mem.accion, "no_repetir"); assert.match(I[0].mem.txt, /no ganó en entrenamiento/);
    assert.equal(I[1].mem.tipo, "misma_formula"); assert.equal(I[1].mem.accion, "probar");
    assert.equal(I[2].mem.accion, "nueva"); assert.equal(I[2].mem.ref, null);
    const L = (await (await import("../runner/privado-pub.mjs")).desprivatiza(JSON.parse(fs.readFileSync(path.join(w, "aportes-lab.json"), "utf8")), pass)).obj;   /* #596 · en la rama pública va cifrado */ assert.deepEqual(L.ideas.map((x) => x.titulo).sort(), ["Carry 24 h", "Volumen raro"], "el duplicado exacto no se vuelve a mandar; la variante sí");
    const au = JSON.parse(fs.readFileSync(path.join(w, A.AUDIT), "utf8")); assert.equal(au.enc, 1); assert.doesNotMatch(JSON.stringify(au), /Carry/, "auditoría cifrada");
    const log = JSON.parse(await decrypt(au, pass)).log; assert.equal(log.length, 1); assert.equal(log[0].id, m.id); assert.equal(log[0].coincidencias.length, 3);
    assert.match(log[0].memoria_dada, /Carry contrario de financiación/); assert.equal(log[0].huella, MEM.huella(log[0].memoria_dada)); assert.doesNotMatch(log[0].memoria_dada, SECRETO);
    assert.deepEqual(log[0].coincidencias.map((c) => c.accion), ["no_repetir", "probar", "nueva"]);
  } finally { process.chdir(cwd); for (const k of Object.keys(process.env)) if (!(k in viejo)) delete process.env[k]; Object.assign(process.env, viejo); fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("#568 · no toca el motor de trading, los pesos ni los criterios de aprobación", () => {
  const s = fs.readFileSync(new URL("../runner/memoria-chat.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(s, /hl-real\.mjs|pesos\s*=|\.apInfo|apInfo\[|writeFile|\.podio|x\.o\b|x\.b\b|x\.a\b|lab\.aprobadas/, "solo lee y compara; del clásico nunca aprobados, podio ni datos de después del corte");
  const app = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(app, /🔍 Memoria que usó el chat/); assert.match(app, /🔁 ya probada antes: no se repite/);
});

// ---------- #569 ----------
const casiCl = (n, h, ret, extra = {}) => ({ n, g: { a: 1, h, sl: 0 }, is: { ret, pf: 1.4, opsDia: 0.5, dd: 0.1 }, a: { ret: 9 }, b: { ret: -0.777 }, o: { ret: -0.321, n: 44, t: 2.7 }, ...extra });
const lab = { pesos: { "RSI rebote": 0.8, "Bollinger ruptura": 1.6, "Cruce de medias": 2.07, "Financiación extrema, contra": 0.5, "Pico de volumen": 1.36, MACD: 0.98 },
  casi: [casiCl("Cruce de medias {\"f\":50,\"s\":200} + confirma Pico de volumen · cada operación dura 120 h", 120, 1.4), casiCl("Bollinger ruptura {\"n\":20,\"k\":3} · solo con poca volatilidad", 48, 0.9)],
  aprobadas: [{ n: "Cruce de medias SECRETO-APROBADO", o: { ret: -0.321 } }], podio: [{ n: "PODIO-SECRETO" }] };

test("#569 · el laboratorio CLÁSICO entra en la comparación (por familias) y en la memoria, sin aprobados, podio ni nada de después del corte", () => {
  const cat = MEM.catalogo(apl, inv, lab), ema = { f: ["-", ["ema", ["s", "cierre"], 24], ["ema", ["s", "cierre"], 168]], lado: 1, q: 5, dir: 1, h: 3, s: 2 };
  const c = MEM.comparaClasico(ema, cat.cl); assert.ok(c.familias.includes("Cruce de medias")); assert.equal(c.casi, 1); assert.equal(c.mejores[0].ret, 1.4, "su resultado ANTES del examen");
  assert.ok(MEM.familiasDe({ f: ["z", ["s", "cierre"], 24] }).includes("Bollinger ruptura")); assert.ok(MEM.familiasDe(rA).includes("Financiación extrema, contra"));
  assert.ok(MEM.familiasDe({ f: ["/", ["suma", ["*", ["s", "cierre"], ["s", "volumen"]], 24], ["suma", ["s", "volumen"], 24]] }).includes("VWAP rebote"));
  const res = { ideas: [{ titulo: "medias", r: F.valida(ema), k: F.clave(F.valida(ema)) }] }, au = MEM.anota(res, cat, null); assert.ok(res.ideas[0].mem.clasico.familias.includes("Cruce de medias")); assert.notEqual(res.ideas[0].mem.accion, "no_repetir", "no se descarta");
  const res2 = { ideas: [{ titulo: "rsi", r: F.valida({ f: ["rango", ["cambio", ["s", "cierre"], 24]], lado: 0, q: 0, dir: 1, h: 2, s: 1 }), k: "rsi" }] }; MEM.anota(res2, MEM.catalogo(null, null, lab), null); assert.match(res2.ideas[0].mem.txt, /laboratorio clásico ya prueba a fondo/); assert.equal(res2.ideas[0].mem.accion, "nueva");
  const memo = MEM.bloqueMemoria(cat, [], "una estrategia de cruce de medias y Bollinger"); assert.match(memo.txt, /familia «Cruce de medias».*140 %/); assert.match(memo.txt, /familia «Bollinger ruptura»/);
  assert.doesNotMatch(JSON.stringify([memo, res, au]), /SECRETO|-32[.,]1|-77[.,]7|-0\.777|-0\.321|\b2\.7\b/);
});

test("#569 · recupera antecedentes ANTIGUOS relacionados con tu mensaje, no solo los últimos", () => {
  const viejo = { id: "v", t: "2026-01-01T00:00:00Z", titulo: "Carry contrario de financiación de enero", idea: "corto cuando el funding está muy alto", r: F.valida({ ...rA, h: 4 }), k: F.clave(F.valida({ ...rA, h: 4 })) };
  const relleno = Array.from({ length: 60 }, (_, i) => { const r = F.valida({ f: ["rango", ["desv", ["s", "volumen"], [24, 48, 72, 168][i % 4]]], lado: i % 2, q: i % 7, dir: i % 3 ? 1 : -1, h: i % 6, s: i % 3 }); return { id: "r" + i, t: `2026-12-0${1 + (i % 8)}T00:00:00Z`, titulo: "Volatilidad del volumen " + i, idea: "volumen raro", r, k: F.clave(r) + i }; });
  const cat = MEM.catalogo({ ideas: [...relleno, viejo] }, { apRes: { [viejo.k]: { res: "no gana en entrenamiento (-40 %, 3 op/día)", gana: false } } }, null);
  assert.doesNotMatch(MEM.bloqueMemoria(cat, [], "").txt, /de enero/, "sin pistas, solo los recientes");
  const memo = MEM.bloqueMemoria(cat, [], "¿Probamos un carry de financiación?"); assert.match(memo.txt, /\[VERIFICADO, antecedente relacionado\] «Carry contrario de financiación de enero».*no ganó en entrenamiento.*-40 %/);
  assert.ok(memo.relacionados.includes(viejo.k));
  const cat2 = MEM.catalogo(apl, { ...inv, archivo: [{ t: "2026-02-01", idea: "Reversión tras liquidaciones masivas en altcoins", res: "no gana en entrenamiento (-30 %, 1 op/día)", ok: false }] }, null);
  assert.match(MEM.bloqueMemoria(cat2, [], "liquidaciones").txt, /cuaderno del investigador\] «Reversión tras liquidaciones masivas/);
});

test("#569 · la memoria NO puede contaminar la validación: la IA no la ve y ninguna decisión depende de ella", () => {
  const mk = (val) => MEM.catalogo(apl, { apRes: { [kA]: { res: `no gana en entrenamiento (-1 %) · pulida: gana (20 %) · validación ${val} %`, gana: true } } }, null);
  const A1 = mk("25.0"), A2 = mk("-25.0"), m1 = MEM.bloqueMemoria(A1, [], "carry financiación"), m2 = MEM.bloqueMemoria(A2, [], "carry financiación");
  assert.equal(m1.txt, m2.txt, "lo que ve la IA es IDÉNTICO pase o no la validación");
  for (const v of [rA, { ...rA, h: 5 }, { ...rA, dir: 1 }]) { const d1 = MEM.decide(MEM.compara(v, A1)[0]), d2 = MEM.decide(MEM.compara(v, A2)[0]); assert.equal(d1.accion, d2.accion); assert.equal(d1.prometedora, d2.prometedora); }
  const r1 = { ideas: [{ titulo: "a", r: rA, k: kA }, { titulo: "b", r: F.valida({ ...rA, h: 5 }), k: "b" }] }, r2 = JSON.parse(JSON.stringify(r1)); MEM.anota(r1, A1, null); MEM.anota(r2, A2, null);
  assert.deepEqual(r1.ideas.map((x) => x.mem.accion), r2.ideas.map((x) => x.mem.accion), "las mismas ideas van al laboratorio");
  assert.match(r1.ideas[0].mem.txt, /pasó la validación/, "la validación sí se te enseña a TI en la app"); assert.match(r2.ideas[0].mem.txt, /falló en la validación/);
});

test("#569 · ni el número de cosas reservadas ni las lecciones con cifras del examen llegan a la IA", () => {
  const base = MEM.bloqueMemoria(MEM.catalogo(apl, inv, null), apl.saber, "financiación"), mas = MEM.bloqueMemoria(MEM.catalogo(apl, { ...inv, aprobadas: [...inv.aprobadas, { r: rDesc, nom: "otra" }], descartes: [] }, null), apl.saber, "financiación");
  assert.equal(base.txt, mas.txt, "más o menos aprobados del investigador: la IA ve exactamente lo mismo");
  const m = MEM.bloqueMemoria(MEM.catalogo(apl, inv, null), [{ txt: "El examen oculto dio -32 % a la idea X" }, { txt: "Las fórmulas solo valen si superan el examen oculto" }], "");
  assert.doesNotMatch(m.txt, /-32 %/); assert.match(m.txt, /solo valen si superan el examen oculto/, "una regla general sin cifras sí se guarda");
});

test("#569 · tu mensaje va ANTES que la memoria en el texto de la IA (si una IA lo recorta, no se pierde tu mensaje)", async () => {
  const A = await import("../runner/aporta.mjs"), p = A.promptAporte("MI-MENSAJE", [], "pesos" + A.MEMSEP + "HISTORIAL DE EXPERIMENTOS: x");
  assert.ok(p.indexOf("MI-MENSAJE") < p.indexOf("HISTORIAL DE EXPERIMENTOS")); assert.ok(!p.includes("@@MEMORIA")); assert.ok(p.indexOf("MI-MENSAJE") < 10000);
});
