// #584 · 💬 SÚPER CHAT: notas de voz que se pasan a texto, selector de modelo, previsualización de documentos y estilo WhatsApp
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const KEYS = ["GEMINI_KEY", "GROQ_KEY", "OPENROUTER_KEY", "NVIDIA_KEY", "ZAI_KEY", "CF_ACCOUNT_ID", "CF_AI_TOKEN"];
async function entorno(fn) { const A = await import("../runner/aporta.mjs"); const vf = A.deps.fetch, ve = A.deps.espera, vg = globalThis.fetch, keep = {}; for (const k of KEYS) { keep[k] = process.env[k]; delete process.env[k]; }
  A.deps.espera = async () => {}; try { return await fn(A); } finally { A.deps.fetch = vf; A.deps.espera = ve; globalThis.fetch = vg; for (const k in keep) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } } }
const J = (o) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) });
const resp = (quien) => ({ tipo: "pregunta", valido: false, resumen: quien, respuesta: quien + " contesta", ideas: [], aprendido: [], descartado: [] });

test("🎙️ la nota de voz se pasa a texto con Whisper (Groq) y la IA analiza lo que dijiste", () => entorno(async (A) => {
  process.env.GROQ_KEY = "g"; let enviado = null, prompt = "";
  A.deps.fetch = async (url, o = {}) => { url = String(url); if (url.includes("/audio/transcriptions")) { enviado = o.body; return J({ text: "corto en financiación alta de noche" }); } throw new Error("no esperada " + url); };
  globalThis.fetch = async (url, o = {}) => { url = String(url); if (url.endsWith("/models")) return J({ data: [{ id: "openai/gpt-oss-120b" }] }); prompt = JSON.parse(o.body).messages.map((m) => m.content).join(" "); return J({ choices: [{ message: { content: JSON.stringify(resp("groq")) } }] }); };
  const r = await A.analiza({ txt: "", adj: [{ nombre: "nota.webm", tipo: "audio/webm;codecs=opus", b64: Buffer.from("audio falso").toString("base64") }] }, "", { sinEspera: true });
  assert.ok(enviado instanceof FormData && enviado.get("model") === "whisper-large-v3-turbo" && enviado.get("language") === "es");
  assert.equal(r.transcripciones[0].texto, "corto en financiación alta de noche"); assert.match(prompt, /TRANSCRIPCIÓN DE LA NOTA DE VOZ DEL DUEÑO[^"]*corto en financiación alta de noche/);
}));

test("🎙️ si Groq no puede, transcribe Gemini (oye audio); si nadie puede, lo dice en vez de inventar", () => entorno(async (A) => {
  process.env.GROQ_KEY = "g"; process.env.GEMINI_KEY = "k";
  A.deps.fetch = async (url, o = {}) => { url = String(url); if (url.includes("/audio/transcriptions")) return { ok: false, status: 429, json: async () => ({}) };
    if (url.includes("/models?")) return J({ models: [{ name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] }] });
    const b = JSON.parse(o.body), audio = b.contents[0].parts.some((p) => p.inline_data && /^audio\//.test(p.inline_data.mime_type)); return J({ candidates: [{ content: { parts: [{ text: JSON.stringify(audio ? { texto: "hola desde gemini" } : resp("gemini")) }] } }] }); };
  assert.deepEqual(await A.transcribe("QUFB", "audio/webm", "n.webm"), { texto: "hola desde gemini", modelo: "gemini-3.8-flash" });
  delete process.env.GEMINI_KEY; assert.equal(await A.transcribe("QUFB", "audio/webm"), null);
  const r = await A.analiza({ txt: "", adj: [{ nombre: "n.webm", tipo: "audio/webm", b64: "QUFB" }] }, "", { sinEspera: true, transcribe: async () => null });
  assert.ok((r.leido || []).some((x) => !x.ok && /nota de voz a texto/.test(x.nota)));
}));

test("🧠 selector de modelo: si eliges uno, contesta SOLO ese; si no está libre, contesta el consejo y se te avisa", () => entorno(async (A) => {
  process.env.GEMINI_KEY = "k"; process.env.ZAI_KEY = "z"; process.env.GROQ_KEY = "g"; let gem = 0, zai = 0, groq = 0, groqVa = true, ultimoGem = "";
  A.deps.fetch = async (url, o = {}) => { url = String(url); if (url.includes("/models?")) return J({ models: [{ name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemini-3.8-pro", supportedGenerationMethods: ["generateContent"] }] });
    gem++; ultimoGem = ultimoGem || url; return J({ candidates: [{ content: { parts: [{ text: JSON.stringify(resp("gemini")) }] } }] }); };
  globalThis.fetch = async (url, o = {}) => { url = String(url); if (url.endsWith("/models")) return J({ data: [{ id: "openai/gpt-oss-120b" }] });
    if (url.includes("z.ai")) { zai++; return J({ choices: [{ message: { content: JSON.stringify(resp("zai")) } }] }); } groq++; return groqVa ? J({ choices: [{ message: { content: JSON.stringify(resp("groq")) } }] }) : { ok: false, status: 429, json: async () => ({}) }; };
  let r = await A.analiza({ txt: "hola", modelo: "groq" }, "", { sinEspera: true }); assert.equal(gem, 0); assert.equal(zai, 0); assert.ok(groq > 0); assert.equal(r.pedido, "groq"); assert.ok(!r.aviso);
  gem = 0; r = await A.analiza({ txt: "hola", modelo: "gemini-pro" }, "", { sinEspera: true }); assert.match(ultimoGem, /gemini-3\.8-pro/, "el Pro primero"); assert.equal(zai, 0);
  groqVa = false; zai = 0; r = await A.analiza({ txt: "hola", modelo: "groq" }, "", { sinEspera: true }); assert.match(r.aviso, /no estaba libre/); assert.ok(zai > 0, "ha contestado el consejo");
  assert.equal(A.modeloPedido({ modelo: "rm -rf" }), "consejo", "solo valen los de la lista");
}));

test("💬 la app: nota de voz, dictado, selector de modelo ordenado por potencia, visor de documentos y marcas de estado", () => {
  assert.match(H, /new MediaRecorder\(/); assert.match(H, /webkitSpeechRecognition/); assert.match(H, /id="hc-mic"/);
  assert.match(H, /const CHAT_MODELOS=\[\["consejo"/); assert.match(H, /modelo:apModelo\(\)/, "el modelo elegido viaja (cifrado) con el mensaje");
  assert.match(H, /function apVer\(/); assert.match(H, /vendor\/pdfjs-3\.11\.174\/pdf\.min\.js/);   /* #622 · desde la propia web */ assert.match(H, /indexedDB\.open\("hxChat"/);
  assert.match(H, /class="hc-ticks/);
});
