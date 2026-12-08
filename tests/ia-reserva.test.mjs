// v1.0 · #545 · IAs de reserva para el chat (Cloudflare y SambaNova) y Groq dentro de su límite por minuto
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { consultaIA } from "../runner/investigador.mjs";

const OK = (txt) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: txt } }], data: [] }), text: async () => txt, clone() { return this; } });
async function conFetch(envs, fn) {
  const viejo = globalThis.fetch, vEnv = {}, llamadas = [];
  for (const k of ["GROQ_KEY", "OPENROUTER_KEY", "NVIDIA_KEY", "ZAI_KEY", "CF_ACCOUNT_ID", "CF_AI_TOKEN", "SAMBANOVA_KEY"]) { vEnv[k] = process.env[k]; delete process.env[k]; }
  Object.assign(process.env, envs);
  globalThis.fetch = async (url, o = {}) => { llamadas.push({ url: String(url), body: o.body ? JSON.parse(o.body) : null, h: o.headers || {} }); return OK('{"respuesta":"hola","recetas":[]}'); };
  try { return { r: await fn(), llamadas }; } finally { globalThis.fetch = viejo; for (const k in vEnv) { if (vEnv[k] === undefined) delete process.env[k]; else process.env[k] = vEnv[k]; } }
}
const CA = "0123456789abcdef0123456789abcdef";

test("#545/#546 el chat (reserva) usa Cloudflare y ya NO SambaNova (dejó de ser gratis)", async () => {
  const { r, llamadas } = await conFetch({ CF_ACCOUNT_ID: CA, CF_AI_TOKEN: "t", SAMBANOVA_KEY: "s" }, () => consultaIA("pregunta", { reserva: true }));
  const cf = llamadas.find((x) => x.url === `https://api.cloudflare.com/client/v4/accounts/${CA}/ai/v1/chat/completions`);
  const sn = llamadas.find((x) => x.url === "https://api.sambanova.ai/v1/chat/completions");
  assert.ok(cf, "llama a Cloudflare"); assert.equal(sn, undefined, "SambaNova ya no");
  assert.match(cf.body.model, /^@cf\//); assert.equal(cf.h.Authorization, "Bearer t");
  assert.equal(r.length, 1); assert.ok(r.every((x) => x.json.respuesta === "hola"));
});

test("#545 el investigador (sin reserva) NO gasta el cupo de Cloudflare ni SambaNova", async () => {
  const { llamadas } = await conFetch({ CF_ACCOUNT_ID: CA, CF_AI_TOKEN: "t", SAMBANOVA_KEY: "s" }, () => consultaIA("pregunta"));
  assert.equal(llamadas.length, 0);
});

test("#545 un número de cuenta de Cloudflare raro no se mete en la dirección", async () => {
  const { llamadas } = await conFetch({ CF_ACCOUNT_ID: "../../x", CF_AI_TOKEN: "t" }, () => consultaIA("p", { reserva: true }));
  assert.equal(llamadas.length, 0);
});

test("#545 Groq: pregunta + respuesta máxima caben en su límite gratis (~8.000 tokens/minuto)", async () => {
  const largo = "palabra ".repeat(10000);
  const { llamadas } = await conFetch({ GROQ_KEY: "g" }, () => consultaIA(largo, { reserva: true }));
  const q = llamadas.find((x) => /groq\.com\/openai\/v1\/chat/.test(x.url));
  assert.ok(q);
  const tokPregunta = Math.ceil(q.body.messages.map((m) => m.content).join(" ").length / 3.3);
  assert.ok(tokPregunta + q.body.max_tokens <= 8000, `${tokPregunta} + ${q.body.max_tokens}`);
});

test("#545 la app tiene sitio para las claves nuevas y el chat las recibe", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), y = readFileSync(new URL("../.github/workflows/aporta.yml", import.meta.url), "utf8");
  for (const k of ["CF_ACCOUNT_ID", "CF_AI_TOKEN"]) { assert.ok(h.includes(`secField(["${k}"`), k); assert.ok(y.includes(`${k}: \${{ secrets.${k} }}`), k); }
  assert.match(h, /ZAI_KEY\|CF_ACCOUNT_ID\|CF_AI_TOKEN\|ALPACA/); assert.ok(!/SAMBANOVA/.test(h) && !/SAMBANOVA/.test(y));
  const a = readFileSync(new URL("../runner/aporta.mjs", import.meta.url), "utf8");
  assert.ok((a.match(/consultaIA\([^;]*reserva: true, vale:/g) || []).length >= 3);
});

test("#546 Gemini: con la misma clave también prueba Flash-Lite y Gemma (cupo aparte) y a Gemma no le pide «modo JSON»", async () => {
  const A = await import("../runner/aporta.mjs"); const viejo = A.deps.fetch, ve = A.deps.espera, pedidos = [];
  const lista = ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.8-flash-lite", "gemini-3.1-pro-preview", "gemma-4-31b-it", "gemma-4-26b-a4b-it", "gemma-3-27b-it"].map((n) => ({ name: "models/" + n, supportedGenerationMethods: ["generateContent"] }));
  A.deps.espera = async () => {};
  A.deps.fetch = async (url, o = {}) => { url = String(url); if (url.includes("/models?")) return { ok: true, status: 200, json: async () => ({ models: lista }) };
    const m = url.match(/models\/([^:]+):/)[1]; pedidos.push({ m, b: JSON.parse(o.body) });
    if (m.startsWith("gemma")) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"respuesta":"hola"}' }] } }] }) };
    return { ok: false, status: 429, json: async () => ({}), text: async () => "" }; };
  try { const r = await A.gemini("k", [{ text: "x" }]); assert.equal(r.modelo, "gemma-4-31b-it"); assert.equal(r.json.respuesta, "hola");
    assert.ok(pedidos.some((p) => p.m === "gemini-3.8-flash-lite"), "prueba Flash-Lite");
    const g = pedidos.find((p) => p.m === "gemma-4-31b-it"); assert.equal(g.b.generationConfig.responseMimeType, undefined);
    assert.equal(pedidos.find((p) => p.m === "gemini-3.8-flash").b.generationConfig.responseMimeType, "application/json");
  } finally { A.deps.fetch = viejo; A.deps.espera = ve; }
});

test("#547 el chat no espera a la IA lenta: en cuanto una responde bien, se corta a las demás", async () => {
  const viejo = globalThis.fetch, vE = { G: process.env.GROQ_KEY, Z: process.env.ZAI_KEY, N: process.env.NVIDIA_KEY, O: process.env.OPENROUTER_KEY, CA: process.env.CF_ACCOUNT_ID, CT: process.env.CF_AI_TOKEN };
  for (const k of ["GROQ_KEY", "OPENROUTER_KEY", "NVIDIA_KEY", "CF_ACCOUNT_ID", "CF_AI_TOKEN"]) delete process.env[k];
  process.env.ZAI_KEY = "z"; process.env.CF_ACCOUNT_ID = CA; process.env.CF_AI_TOKEN = "t"; let cortada = false;
  globalThis.fetch = (url, o = {}) => String(url).includes("z.ai") ? Promise.resolve(OK('{"respuesta":"rápida"}'))
    : new Promise((_, no) => o.signal.addEventListener("abort", () => { cortada = true; no(new Error("aborted")); }));
  try { const t0 = Date.now(); const r = await consultaIA("p", { reserva: true, vale: (x) => !!x.json.respuesta, gracia: 50 });
    assert.ok(Date.now() - t0 < 3000, "no espera a la lenta"); assert.equal(r.length, 1); assert.equal(r[0].json.respuesta, "rápida"); assert.ok(cortada, "la lenta se corta");
  } finally { globalThis.fetch = viejo; const m = { G: "GROQ_KEY", Z: "ZAI_KEY", N: "NVIDIA_KEY", O: "OPENROUTER_KEY", CA: "CF_ACCOUNT_ID", CT: "CF_AI_TOKEN" }; for (const k in m) { if (vE[k] === undefined) delete process.env[m[k]]; else process.env[m[k]] = vE[k]; } }
});


test("#549 el chat es honesto: pesos ≠ probado, signo de la financiación, preguntas sin promesas, no pide lanzar nada", async () => {
  const A = await import("../runner/aporta.mjs"); const P = A.promptAporte("¿ganaré dinero?", [{ archivo: "x.jpg", vista: "algo" }], "");
  assert.match(P, /pesos de las familias NO son pruebas/); assert.match(P, /POSITIVA = los LARGOS pagan a los cortos/); assert.match(P, /gran mayoría de métodos NO aprueba el examen oculto/);
  assert.match(P, /No le pidas al dueño que lance/); assert.match(P, /no digas que está corrupta/); assert.match(P, /cópialo EXACTO/);
  const src = readFileSync(new URL("../runner/aporta.mjs", import.meta.url), "utf8"); assert.match(src, /familias_donde_busca_mas/); assert.doesNotMatch(src, /familias_que_funcionan:/);
});

test("#549 las imágenes se describen primero con la clave de Gemini (Flash-Lite/Gemma) si Gemini no las pudo analizar", async () => {
  const A = await import("../runner/aporta.mjs"); const viejo = A.deps.fetch, ve = A.deps.espera, vk = process.env.GEMINI_KEY, vg = process.env.GROQ_KEY; const vistos = [];
  process.env.GEMINI_KEY = "k"; delete process.env.GROQ_KEY; A.deps.espera = async () => {};
  A.deps.fetch = async (url, o = {}) => { url = String(url); if (url.includes("/models?")) return { ok: true, status: 200, json: async () => ({ models: [{ name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemma-4-31b-it", supportedGenerationMethods: ["generateContent"] }] }) };
    const b = JSON.parse(o.body), m = url.match(/models\/([^:]+):/)[1]; const img = b.contents[0].parts.some((p) => p.inline_data); vistos.push([m, img, !!b.generationConfig.responseMimeType]);
    if (img && m.startsWith("gemma") && !b.generationConfig.responseMimeType) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "un gráfico de velas" }] } }] }) };
    return { ok: false, status: 429, json: async () => ({}) }; };
  try { const r = await A.analiza({ txt: "mira", adj: [{ nombre: "a.jpg", tipo: "image/jpeg", b64: "AAAA" }] }, "", { sinEspera: true });
    assert.ok(vistos.some(([m, img, js]) => m.startsWith("gemma") && img && !js), "describe la imagen con Gemma sin modo JSON: " + JSON.stringify(vistos));
  } finally { A.deps.fetch = viejo; A.deps.espera = ve; if (vk === undefined) delete process.env.GEMINI_KEY; else process.env.GEMINI_KEY = vk; if (vg !== undefined) process.env.GROQ_KEY = vg; }
});

test("#550 el chat revisa TODO el mensaje (no solo las webs), no añade afirmaciones propias y no pone stops pequeños a operaciones de días", async () => {
  const A = await import("../runner/aporta.mjs"); const P = A.promptAporte("1) idea A 2) idea B", [], "");
  assert.match(P, /revísalos TODOS/); assert.match(P, /webs enlazadas son fuentes de apoyo/); assert.match(P, /NO AÑADAS NADA QUE NO ESTÉ/); assert.match(P, /no le pongas un stop pequeño/);
});

test("#551 el botón del chat enseña cuántas respuestas no has leído (aunque cierres la app) y se borra al abrir el chat", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /function apNoLeidas\(\)/); assert.match(h, /localStorage\.setItem\("hxApVisto"/); assert.match(h, /f\.classList\.toggle\("nuevas",nl>0\)/);
  assert.match(h, /n\.hidden=!nl;n\.textContent=nl>9\?"9\+"/); assert.match(h, /apMarcaLeido\(\);fabEstado\(\)\}chatPinta\(\)/, "al abrir el chat se marca como leído");
  assert.match(h, /if\(pw\(\)&&apVisto\(\)\)apCarga\(\)\.then\(fabEstado\)/, "al abrir la app mira si hay respuestas sin leer");
});

test("#552 consejo de IAs: el mensaje lo analizan varias a la vez y un juez escribe la respuesta final", async () => {
  const A = await import("../runner/aporta.mjs"); const vf = A.deps.fetch, ve = A.deps.espera, vg = globalThis.fetch, keep = {};
  for (const k of ["GEMINI_KEY", "GROQ_KEY", "OPENROUTER_KEY", "NVIDIA_KEY", "ZAI_KEY", "CF_ACCOUNT_ID", "CF_AI_TOKEN"]) { keep[k] = process.env[k]; delete process.env[k]; }
  process.env.GEMINI_KEY = "k"; process.env.ZAI_KEY = "z"; A.deps.espera = async () => {}; let llamadasGem = 0;
  const r1 = { f: ["rango", ["cambio", ["s", "cierre"], 168]], lado: 1, q: 6, dir: 1, h: 5, s: 0 }, r2 = { f: ["rango", ["s", "financiacion"]], lado: 1, q: 6, dir: -1, h: 5, s: 0 };
  A.deps.fetch = async (url, o = {}) => { url = String(url); if (url.includes("/models?")) return { ok: true, status: 200, json: async () => ({ models: [{ name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] }] }) };
    llamadasGem++; const juez = JSON.parse(o.body).contents[0].parts[0].text.includes("ERES EL JUEZ");
    const J = juez ? { tipo: "metodo", valido: true, resumen: "combinado", respuesta: "lo mejor de las dos", ideas: [{ titulo: "Momentum", idea: "a", receta: r1 }, { titulo: "Carry", idea: "b", receta: r2 }], aprendido: ["x"], descartado: [] }
      : { tipo: "metodo", valido: true, resumen: "gemini", respuesta: "gemini dice", ideas: [{ titulo: "Momentum", idea: "a", receta: r1 }], aprendido: ["x"], descartado: [] };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(J) }] } }] }) }; };
  globalThis.fetch = async (url) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify({ tipo: "metodo", valido: true, resumen: "zai", respuesta: "zai dice", ideas: [{ titulo: "Carry", idea: "b", receta: r2 }], aprendido: ["y"], descartado: [] }) } }], data: [] }), text: async () => "" });
  try { const res = await A.analiza({ txt: "métodos" }, "", { sinEspera: true });
    assert.match(res.modelo, /consejo de 2 IAs/); assert.match(res.modelo, /juez/); assert.equal(res.respuesta, "lo mejor de las dos"); assert.equal(res.ideas.filter((i) => i.r).length, 2);
    assert.ok(llamadasGem >= 2, "Gemini analiza y además hace de juez");
  } finally { A.deps.fetch = vf; A.deps.espera = ve; globalThis.fetch = vg; for (const k in keep) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } }
});

test("#552 si el juez falla, se juntan los análisis a mano sin repetir ideas", async () => {
  const A = await import("../runner/aporta.mjs"); const r1 = { f: ["rango", ["cambio", ["s", "cierre"], 168]], lado: 1, q: 6, dir: 1, h: 5, s: 0 };
  const m = A.mezclaVotos([{ modelo: "a/x", json: { respuesta: "uno", ideas: [{ titulo: "M", idea: "i", receta: r1 }], aprendido: ["Hola mundo"] } }, { modelo: "b/y:free", json: { respuesta: "dos", ideas: [{ titulo: "M2", idea: "i", receta: r1 }, { titulo: "Otra", idea: "sin receta" }], aprendido: ["hola mundo", "otra cosa"] } }]);
  assert.equal(m.ideas.length, 2, "la misma receta no se repite"); assert.equal(m.aprendido.length, 2); assert.match(m.modelo, /consejo de 2 IAs \(x, y\)/);
});

test("#555 «lleva tu dinero» sale en el método que de verdad usa el bot (#571: el que dice su estado, con aprobación demostrada), no siempre en el n.º 1", async () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /const cuarOk=z=>z&&z\.cuar&&z\.cuar\.ok===true,listaR=\(c\.aprobadas\|\|\[\]\)\.filter\(cuarOk\),listaQ=listaR\.length\?listaR:/);
  /* #571 · 2A: «lleva tu dinero» solo en lo que el bot dice que usa (estado del bot = aprobación demostrada); nunca por ser n.º 1 ni por el modo especulativo */
  assert.match(h, /const sigue=j=>!!\(elegido&&pod\[j\]&&pod\[j\]\.k===elegido\.k\),/); assert.match(h, /elegido=\(X\.R&&X\.R\.metodo\)\?/);
  assert.doesNotMatch(h, /sigue=j=>tipo==="apr"\?j===k\.puesto-1/);
  const { listaReal } = await import("../runner/hl-real.mjs");
  const A = [{ k: "a", cuar: { ok: false } }, { k: "b", cuar: { ok: true } }, { k: "c", cuar: { ok: false, provisional: true, exento: true } }];
  assert.equal(listaReal(A)[0].k, "b", "el bot sigue al que pasó la cuarentena, aunque no sea el n.º 1");
  assert.equal(listaReal(A.filter((x) => x.k !== "b"))[0].k, "c", "#565 · si ninguno la ha pasado, al provisional");
});

test("#556 el chat tiene la pestaña «🏆 Ranking» con tus ideas ordenadas por lo lejos que llegan (entrenamiento → validación → examen → cuarentena)", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /\["rank","🏆 Ranking"/); assert.match(h, /function apRanking\(ideas\)/); assert.match(h, /function apRankCard\(x,j\)/);
  assert.match(h, /X\.inv&&X\.inv\.apInfo/); assert.match(h, /paso\(exOk,"examen oculto"\)/); assert.match(h, /De momento ninguna ha llegado al podio/);
});

test("#556b el ranking enseña los porcentajes aunque la idea se examinara antes de existir apInfo (los saca del texto de resultados)", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), i = h.indexOf(" function apCifras("), f = h.slice(i, h.indexOf("return o}", i) + 9);
  const apCifras = new Function(f + "; return apCifras;")();
  assert.deepEqual(apCifras("no gana en entrenamiento (-87.6 %, 6.60 op/día) · pulida: gana (12.1 %, 0.63 op/día) · validación 5.2 %"), { tr: -87.6, od: 0.63, pu: 12.1, va: 5.2 });
  assert.deepEqual(apCifras("gana en entrenamiento (178.6 %, t 4.10) · validación -17.4 %"), { tr: 178.6, va: -17.4 });
  assert.match(h, /i=\{\.\.\.apCifras\(r&&r\.res\),\.\.\.\(I\[x\.k\]\|\|\{\}\)\}/);
});

test("#559 la versión se llama v2.0 «Brújula» en la cabecera y al pie (y ya no «Ancla»)", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), vb = h.match(/VB="(\d+)"/)[1];
  assert.ok(h.includes(`✦ v2.0 «Brújula» <small>#${vb}</small>`)); assert.ok(h.includes(`v2.0 «Brújula» #${vb}</div>`)); assert.doesNotMatch(h, /Ancla/);
});

test("#561 la pestaña Real tiene «📤 Exportar mis datos reales» con todo (cuenta, ajustes, método, posiciones, operaciones, diario) y oculta direcciones y claves", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /id="hx-exporta">📤 Exportar mis datos reales/); assert.match(h, /function exportaTexto\(\)/); assert.match(h, /async function exportaReal\(\)/);
  for (const t of ["## Cuenta", "## Ajustes", "## Método que lleva el dinero", "## Posiciones abiertas", "## Operaciones cerradas", "## Diario del bot"]) assert.ok(h.includes(t), t);
  assert.ok(h.includes('.replace(/0x[0-9a-fA-F]{40,}/g,"[dirección oculta]")'));
});

test("#562 lo que sale del chat a las ramas públicas va sin direcciones, correos, cuentas, tarjetas, teléfonos ni cantidades de dinero (y sin romper las cifras del método)", async () => {
  const { redactaPublico: R, limpiaAportes } = await import("../runner/investigador.mjs"), A = await import("../runner/aporta.mjs");
  assert.equal(R("la cartera 0x1234567890abcdef1234567890abcdef12345678 ganó 852k $"), "la cartera [dirección] ganó [cantidad]");
  assert.equal(R("saldo 1.250,40 € · IBAN ES91 2100 0418 4502 0005 1332 · a@b.com · +34 600 123 456 · 4111 1111 1111 1111"), "saldo [cantidad] · IBAN [cuenta] · [correo] · [teléfono] · [número]");
  const ok = "Sharpe 1,83, +126 %, 0,19 % por operación, 168 h, RSI 14 cruza 30, 2024-08-15"; assert.equal(R(ok), ok);
  const L = A.mezclaLab(null, "id1", { valido: true, ideas: [{ titulo: "Mi cuenta 0xabcdefabcdef", idea: "tengo 3000 € dentro" }], aprendido: ["mi correo es yo@x.es"] });
  assert.doesNotMatch(JSON.stringify(L), /0xabcdef|3000 €|yo@x\.es/);
  const j = limpiaAportes({ ideas: [{ titulo: "t", idea: "saldo 500 $" }], saber: [{ txt: "IBAN ES9121000418450200051332" }] }); assert.doesNotMatch(JSON.stringify(j), /500 \$|ES9121/);
});

test("#562 la pestaña Real enseña el deslizamiento real (señal, abrir, cerrar) frente al 0,05 % del laboratorio, y va en el exportador", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /function slipResumen\(\)/); assert.match(h, /h\+=slipHtml\(\);/); assert.match(h, /## Deslizamiento real \(el laboratorio supone \+0\.05 % por orden\)/);
  assert.match(h, /x\.x==="señal"|g\("señal"\)/);
});
