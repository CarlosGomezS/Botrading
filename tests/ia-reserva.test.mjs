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

test("#545 el chat (reserva) usa Cloudflare y SambaNova", async () => {
  const { r, llamadas } = await conFetch({ CF_ACCOUNT_ID: CA, CF_AI_TOKEN: "t", SAMBANOVA_KEY: "s" }, () => consultaIA("pregunta", { reserva: true }));
  const cf = llamadas.find((x) => x.url === `https://api.cloudflare.com/client/v4/accounts/${CA}/ai/v1/chat/completions`);
  const sn = llamadas.find((x) => x.url === "https://api.sambanova.ai/v1/chat/completions");
  assert.ok(cf && sn, "llama a las dos");
  assert.match(cf.body.model, /^@cf\//); assert.equal(cf.h.Authorization, "Bearer t");
  assert.equal(r.length, 2); assert.ok(r.every((x) => x.json.respuesta === "hola"));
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
  for (const k of ["CF_ACCOUNT_ID", "CF_AI_TOKEN", "SAMBANOVA_KEY"]) { assert.ok(h.includes(`secField(["${k}"`), k); assert.ok(y.includes(`${k}: \${{ secrets.${k} }}`), k); }
  assert.match(h, /ZAI_KEY\|CF_ACCOUNT_ID\|CF_AI_TOKEN\|SAMBANOVA_KEY/);
  const a = readFileSync(new URL("../runner/aporta.mjs", import.meta.url), "utf8");
  assert.equal((a.match(/consultaIA\([^)]*\)?[^;]*\{ reserva: true \}/g) || []).length, 3);
});
