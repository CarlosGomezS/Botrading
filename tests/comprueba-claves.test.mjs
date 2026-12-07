// v1.0 · #545 · 🔎 comprobar de verdad cada clave (bien / falla / aviso) y verlo en Ajustes
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compruebaTodo, NOMBRES } from "../runner/comprueba-claves.mjs";

const resp = (s, j = {}) => ({ status: s, ok: s >= 200 && s < 300, json: async () => j });
const W = "0x" + "a".repeat(40), AG = "0x" + "b".repeat(40), HOY = Date.parse("2026-12-07T10:00:00Z");
const deps = { ahora: () => HOY, direccion: async (pk) => (pk === "0xwallet" ? W : AG), smtp: () => ({ e: "ok", m: "el correo entra bien" }) };

test("#545 cada servicio: funciona, rechaza o saturada, sin enseñar la clave", async () => {
  const llamadas = [];
  const f = async (url, o = {}) => { url = String(url); llamadas.push(url);
    if (url.includes("generativelanguage")) return resp(400);
    if (url.includes("groq.com")) return resp(200);
    if (url.includes("openrouter.ai")) return resp(401);
    if (url.includes("integrate.api.nvidia.com")) return resp(429);
    if (url.includes("api.z.ai")) return resp(200);
    if (url.includes("api.cloudflare.com")) return resp(200);
    if (url.includes("sambanova")) return resp(404);   // modelo que ya no existe → prueba el siguiente
    if (url.includes("api.telegram.org") && url.includes("getMe")) return resp(200, { ok: true });
    if (url.includes("getChat")) return resp(400);
    if (url.includes("hyperliquid")) { const b = JSON.parse(o.body); return b.type === "extraAgents" ? resp(200, [{ address: AG, name: "bot", validUntil: HOY + 5 * 86400000 }]) : resp(200, { marginSummary: {} }); }
    if (url.includes("alphavantage")) return resp(200, { Information: "We have detected your API key as invalid" });
    if (url.includes("twelvedata")) return resp(200, { status: "error", code: 429 });
    throw new Error("sin red");
  };
  const E = { GEMINI_KEY: "g", GROQ_KEY: "q", OPENROUTER_KEY: "o", NVIDIA_KEY: "n", ZAI_KEY: "z", CF_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", CF_AI_TOKEN: "c", SAMBANOVA_KEY: "s",
    TELEGRAM_TOKEN: "123456:ABCDEFGHIJKLMNOPQRSTUVWX", TELEGRAM_CHAT: "99", HL_WALLET: W, HL_AGENT_KEY: "0xagente", ALPHAVANTAGE_KEY: "av", TWELVEDATA_KEY: "td", POLYGON_KEY: "pp", SMTP_USER: "yo@gmail.com", SMTP_PASS: "x y z", EMAIL: "malo" };
  const J = await compruebaTodo(E, f, deps), r = J.r;
  assert.equal(r.GEMINI_KEY.e, "mal"); assert.equal(r.GROQ_KEY.e, "ok"); assert.equal(r.OPENROUTER_KEY.e, "mal");
  assert.equal(r.NVIDIA_KEY.e, "aviso"); assert.equal(r.ZAI_KEY.e, "ok"); assert.equal(r.CF_AI_TOKEN.e, "ok"); assert.equal(r.CF_ACCOUNT_ID.e, "ok");
  assert.equal(r.SAMBANOVA_KEY.e, "aviso"); assert.equal(llamadas.filter((u) => u.includes("sambanova")).length, 3);
  assert.equal(r.TELEGRAM_TOKEN.e, "ok"); assert.equal(r.TELEGRAM_CHAT.e, "mal"); assert.match(r.TELEGRAM_CHAT.m, /start/);
  assert.equal(r.HL_WALLET.e, "ok"); assert.equal(r.HL_AGENT_KEY.e, "aviso"); assert.match(r.HL_AGENT_KEY.m, /caduca en 5/);
  assert.equal(r.ALPHAVANTAGE_KEY.e, "mal"); assert.equal(r.TWELVEDATA_KEY.e, "aviso"); assert.equal(r.POLYGON_KEY.e, "mal"); assert.match(r.POLYGON_KEY.m, /conexión/);
  assert.equal(r.SMTP_PASS.e, "ok"); assert.equal(r.EMAIL.e, "mal");
  assert.ok(!("FMP_KEY" in r), "las que no están puestas no se prueban");
  const txt = JSON.stringify(J); for (const v of [W, AG, "123456:ABCDEFGHIJKLMNOPQRSTUVWX", "0123456789abcdef0123456789abcdef"]) assert.ok(!txt.includes(v), "nunca guarda claves ni direcciones");
});

test("#545 Hyperliquid: detecta agente no autorizado, caducado o la clave de la cartera por error", async () => {
  const f0 = (lista) => async (url, o) => (JSON.parse(o.body).type === "extraAgents" ? resp(200, lista) : resp(200, { marginSummary: {} }));
  let J = await compruebaTodo({ HL_WALLET: W, HL_AGENT_KEY: "0xagente" }, f0([]), deps); assert.equal(J.r.HL_AGENT_KEY.e, "mal"); assert.match(J.r.HL_AGENT_KEY.m, /no está autorizado/);
  J = await compruebaTodo({ HL_WALLET: W, HL_AGENT_KEY: "0xagente" }, f0([{ address: AG, validUntil: HOY - 1000 }]), deps); assert.match(J.r.HL_AGENT_KEY.m, /caducado/);
  J = await compruebaTodo({ HL_WALLET: W, HL_AGENT_KEY: "0xwallet" }, f0([]), deps); assert.equal(J.r.HL_AGENT_KEY.e, "mal"); assert.match(J.r.HL_AGENT_KEY.m, /cartera/);
  J = await compruebaTodo({ HL_WALLET: W, HL_AGENT_KEY: "0xagente" }, f0([{ address: AG.toUpperCase().replace("0X", "0x"), validUntil: HOY + 90 * 86400000 }]), deps); assert.equal(J.r.HL_AGENT_KEY.e, "ok");
});

test("#545 sin red o con formato raro: falla con motivo claro, nunca revienta", async () => {
  const f = async () => { throw new Error("The operation was aborted due to timeout"); };
  const J = await compruebaTodo({ GROQ_KEY: "q", CF_ACCOUNT_ID: "../x", CF_AI_TOKEN: "t", ALPACA_KEY: "sin-dos-puntos", HL_WALLET: "hola" }, f, deps);
  assert.match(J.r.GROQ_KEY.m, /tarda/); assert.equal(J.r.CF_ACCOUNT_ID.e, "mal"); assert.equal(J.r.CF_AI_TOKEN.e, "aviso"); assert.equal(J.r.ALPACA_KEY.e, "mal"); assert.equal(J.r.HL_WALLET.e, "mal");
});

test("#545 el flujo recibe todas las claves que se comprueban, el registro no las enseña y el reloj lo lanza a diario", () => {
  const y = readFileSync(new URL("../.github/workflows/comprueba-claves.yml", import.meta.url), "utf8");
  for (const n of NOMBRES) assert.ok(y.includes(`${n}: \${{ secrets.${n} }}`), n);
  const src = readFileSync(new URL("../runner/comprueba-claves.mjs", import.meta.url), "utf8");
  const logs = src.split("\n").filter((l) => /console\.log/.test(l)).join("\n"); assert.ok(!/\.m\b|E\[|env0\(/.test(logs), "el registro solo dice bien/falla");
  assert.match(readFileSync(new URL("../runner/reloj.sh", import.meta.url), "utf8"), /lanza comprueba-claves\.yml/);
});

test("#545 Ajustes enseña el estado de cada clave y deja comprobarlas", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(h.includes('<div class="ck-panel"></div>')); assert.match(h, /hx-card ck-panel/); assert.ok(h.includes('["SAMBANOVA_KEY","IA · SambaNova')); assert.ok(h.includes("ckChip(s[0])")); assert.match(h, /claves-estado\/estado\.json/);
  assert.ok(h.includes('"comprueba-claves.yml"')); assert.match(h, /🔎 Comprobar ahora/); assert.ok(h.includes('data-ckgo'));
});

test("#545 un modelo de prueba retirado (HTTP 410) no hace parecer mala la clave", async () => {
  let n = 0; const f = async () => { n++; return resp(410); };
  const J = await compruebaTodo({ NVIDIA_KEY: "n" }, f, deps); assert.equal(J.r.NVIDIA_KEY.e, "aviso"); assert.ok(n >= 3, "prueba varios modelos");
  let k = 0; const g = async () => (++k < 3 ? resp(410) : resp(200)); const J2 = await compruebaTodo({ NVIDIA_KEY: "n" }, g, deps); assert.equal(J2.r.NVIDIA_KEY.e, "ok");
});

test("#545d si un modelo tarda se prueba el siguiente; Cloudflare prueba varios modelos actuales", async () => {
  let n = 0; const f = async (url) => { n++; if (n === 1) throw new Error("The operation was aborted due to timeout"); return resp(200); };
  const J = await compruebaTodo({ SAMBANOVA_KEY: "s" }, f, deps); assert.equal(J.r.SAMBANOVA_KEY.e, "ok");
  const g = async () => { throw new Error("The operation was aborted due to timeout"); };
  const J2 = await compruebaTodo({ SAMBANOVA_KEY: "s" }, g, deps); assert.equal(J2.r.SAMBANOVA_KEY.e, "aviso");
  const vistos = []; const h = async (url, o) => { vistos.push(JSON.parse(o.body).model); return resp(vistos.length < 2 ? 410 : 200); };
  const J3 = await compruebaTodo({ CF_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", CF_AI_TOKEN: "t" }, h, deps); assert.equal(J3.r.CF_AI_TOKEN.e, "ok"); assert.ok(vistos.length >= 2 && vistos.every((m) => m.startsWith("@cf/")));
});

