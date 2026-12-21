// v1.0 · #545 · 🔎 COMPRUEBA TUS CLAVES: prueba cada clave contra su servicio con una consulta mínima de solo lectura
// (nunca opera, nunca manda mensajes ni correos) y deja en la rama «claves-estado» si funciona o no.
// Lo que se guarda y lo que sale en el registro (público) es SOLO el nombre de la clave, bien/mal y un motivo corto
// (p. ej. «HTTP 401»): nunca la clave, ni direcciones, ni saldos.
import { execSync, spawnSync } from "node:child_process";
import { writeFileSync, rmSync, mkdirSync } from "node:fs";
import path from "node:path";

const RAMA = "claves-estado";
const env0 = (E, k) => String(E[k] || "").replace(/\s+/g, "");
// e: "ok" funciona · "mal" falla · "aviso" la clave vale pero hay algo que mirar (saturada, caduca pronto…) · "info" no se puede probar sin molestarte
const R = (e, m) => ({ e, m: String(m || "").slice(0, 140) });
const T = (ms = 20000) => AbortSignal.timeout(ms);
const porCodigo = (s, okTxt = "funciona") => (s >= 200 && s < 300 ? R("ok", okTxt) : s === 401 || s === 403 ? R("mal", `rechaza la clave (HTTP ${s})`) : s === 429 ? R("aviso", "la clave vale, pero ahora está saturada (HTTP 429)") : s === 402 ? R("aviso", "la clave vale, pero pide pago o se acabó el cupo (HTTP 402)") : R("mal", `no responde bien (HTTP ${s})`));
async function http(f, url, o = {}) { try { const r = await f(url, { ...o, signal: T(o.ms) }); let j = null; try { j = await r.json(); } catch (e) {} return { s: r.status, j }; } catch (e) { return { s: 0, j: null, err: /abort|timeout/i.test(String(e && e.message)) ? "no contesta (tarda demasiado)" : "sin conexión" }; } }
const chat = (f, url, key, model) => http(f, url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify({ model, messages: [{ role: "user", content: "di ok" }], max_tokens: 5 }), ms: 40000 });
// #545d · si un modelo tarda o ya no existe se prueba el siguiente (antes, el primero que tardaba daba «falla» aunque la clave estuviera bien)
async function chatVarios(f, url, key, modelos) { let u = null, err = null; for (const m of modelos) { const x = await chat(f, url, key, m); if (x.err) { err = x.err; continue; } u = x; if ([200, 401, 403, 429, 402].includes(x.s)) break; }
  if (!u) return /tarda/.test(err || "") ? R("aviso", "no contesta ahora (tarda demasiado): puede estar saturada; se vuelve a probar sola") : R("mal", err || "sin conexión");
  // un modelo retirado (404/410) no es culpa de la clave: si ninguno de prueba existe ya, se avisa sin decir que la clave falla
  return u.s === 404 || u.s === 410 ? R("aviso", `no he podido probarla: los modelos de prueba ya no existen (HTTP ${u.s})`) : porCodigo(u.s); }

// cada comprobación recibe (valor, E, f, deps) y devuelve R(...); si la clave no está puesta no se llama
export const PRUEBAS = {
  GEMINI_KEY: async (k, E, f) => { const x = await http(f, "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": k } }); return x.err ? R("mal", x.err) : x.s === 400 ? R("mal", "Google dice que la clave no es válida (HTTP 400)") : porCodigo(x.s); },
  GROQ_KEY: async (k, E, f) => { const x = await http(f, "https://api.groq.com/openai/v1/models", { headers: { Authorization: "Bearer " + k } }); return x.err ? R("mal", x.err) : porCodigo(x.s); },
  OPENROUTER_KEY: async (k, E, f) => { const x = await http(f, "https://openrouter.ai/api/v1/key", { headers: { Authorization: "Bearer " + k } }); return x.err ? R("mal", x.err) : porCodigo(x.s); },
  NVIDIA_KEY: async (k, E, f) => chatVarios(f, "https://integrate.api.nvidia.com/v1/chat/completions", k, ["nvidia/nemotron-3.5-super-vl-120b-a12b", "nvidia/nemotron-3-ultra-550b-a55b", "openai/gpt-oss-20b", "openai/gpt-oss-120b", "meta/llama-3.3-70b-instruct", "qwen/qwen3-235b-a22b", "meta/llama-4-maverick-17b-128e-instruct", "meta/llama-3.1-8b-instruct"]),
  ZAI_KEY: async (k, E, f) => chatVarios(f, "https://api.z.ai/api/paas/v4/chat/completions", k, ["glm-4.5-flash", "glm-4.7-flash"]),
  CF_ACCOUNT_ID: async (k, E) => (/^[a-f0-9]{32}$/i.test(k) ? (env0(E, "CF_AI_TOKEN") ? R("ok", "formato correcto (la conexión se prueba con el token)") : R("aviso", "falta el token de Cloudflare (CF_AI_TOKEN)")) : R("mal", "no parece un número de cuenta de Cloudflare (son 32 letras y números)")),
  CF_AI_TOKEN: async (k, E, f) => { const a = env0(E, "CF_ACCOUNT_ID"); if (!/^[a-f0-9]{32}$/i.test(a)) return R("aviso", "falta o está mal el número de cuenta (CF_ACCOUNT_ID)");
    return chatVarios(f, `https://api.cloudflare.com/client/v4/accounts/${a}/ai/v1/chat/completions`, k, ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/openai/gpt-oss-20b", "@cf/qwen/qwen3-30b-a3b-fp8"]); },
  ALPACA_KEY: async (k, E, f) => { const i = k.indexOf(":"); if (i < 1) return R("mal", "debe tener el formato ID:SECRETO");
    const x = await http(f, "https://data.alpaca.markets/v2/stocks/AAPL/bars/latest?feed=iex", { headers: { "APCA-API-KEY-ID": k.slice(0, i), "APCA-API-SECRET-KEY": k.slice(i + 1) } }); return x.err ? R("mal", x.err) : porCodigo(x.s); },
  TWELVEDATA_KEY: async (k, E, f) => { const x = await http(f, "https://api.twelvedata.com/api_usage?apikey=" + encodeURIComponent(k)); if (x.err) return R("mal", x.err);
    const c = x.j && x.j.status === "error" ? +x.j.code || 400 : x.s; return c === 429 ? R("aviso", "la clave vale, pero hoy ya se gastó el cupo") : porCodigo(c); },
  POLYGON_KEY: async (k, E, f) => { const x = await http(f, "https://api.polygon.io/v2/aggs/ticker/AAPL/prev?apiKey=" + encodeURIComponent(k)); return x.err ? R("mal", x.err) : porCodigo(x.s); },
  ALPHAVANTAGE_KEY: async (k, E, f) => { const x = await http(f, "https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=IBM&apikey=" + encodeURIComponent(k)); if (x.err) return R("mal", x.err); const j = x.j || {};
    if (j["Global Quote"]) return R("ok", "funciona"); const t = String(j["Error Message"] || j.Information || j.Note || ""); return /invalid|apikey/i.test(t) && !/rate|per day|requests/i.test(t) ? R("mal", "Alpha Vantage dice que la clave no es válida") : /rate|per day|requests|premium/i.test(t) ? R("aviso", "la clave vale, pero hoy ya se gastó el cupo") : porCodigo(x.s === 200 ? 500 : x.s); },
  FMP_KEY: async (k, E, f) => { const x = await http(f, "https://financialmodelingprep.com/stable/quote?symbol=AAPL&apikey=" + encodeURIComponent(k)); return x.err ? R("mal", x.err) : porCodigo(x.s); },
  TELEGRAM_TOKEN: async (k, E, f) => { if (!/^\d+:[\w-]{20,}$/.test(k)) return R("mal", "no parece un token de bot de Telegram (número:letras)"); const x = await http(f, `https://api.telegram.org/bot${k}/getMe`); return x.err ? R("aviso", "no se pudo conectar con Telegram en esta comprobación (" + x.err + "); se vuelve a probar sola") : x.s === 404 || x.s === 401 ? R("mal", "Telegram no reconoce el token del bot")   /* #700 · un fallo de red no es una clave mala */ : porCodigo(x.s); },
  TELEGRAM_CHAT: async (k, E, f) => { const t = env0(E, "TELEGRAM_TOKEN"); if (!t) return R("aviso", "falta el token del bot para poder probarlo"); const x = await http(f, `https://api.telegram.org/bot${t}/getChat?chat_id=${encodeURIComponent(k)}`); if (x.err) return R("aviso", "no se pudo conectar con Telegram en esta comprobación (" + x.err + "); se vuelve a probar sola");
    return x.s === 200 ? R("ok", "funciona") : x.s === 400 || x.s === 403 ? R("mal", "el bot no encuentra ese chat (¿le has escrito /start a tu bot?)") : porCodigo(x.s); },
  HL_WALLET: async (k, E, f) => { if (!/^0x[0-9a-fA-F]{40}$/.test(k)) return R("mal", "no parece una dirección 0x… (42 caracteres)");
    const x = await http(f, "https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "clearinghouseState", user: k }) }); return x.err ? R("mal", x.err) : x.s === 200 && x.j && x.j.marginSummary ? R("ok", "Hyperliquid encuentra tu cuenta") : porCodigo(x.s === 200 ? 500 : x.s); },
  HL_AGENT_KEY: async (k, E, f, d) => { const w = env0(E, "HL_WALLET"); if (!/^0x[0-9a-fA-F]{40}$/.test(w)) return R("aviso", "falta la dirección de tu cartera para poder probarla");
    let ag; try { ag = (await d.direccion(k)).toLowerCase(); } catch (e) { return R("mal", "no es una clave privada válida (0x + 64 caracteres)"); }
    if (ag === w.toLowerCase()) return R("mal", "¡esa es la clave de tu cartera, no la del agente! Cámbiala por la de un agente");
    const x = await http(f, "https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "extraAgents", user: w }) }); if (x.err) return R("mal", x.err); if (x.s !== 200 || !Array.isArray(x.j)) return porCodigo(x.s === 200 ? 500 : x.s);
    const a = x.j.find((z) => z && String(z.address || "").toLowerCase() === ag); if (!a) return R("mal", "este agente no está autorizado en tu cartera (o ya caducó): crea uno nuevo en app.hyperliquid.xyz/API");
    const dias = a.validUntil ? Math.floor((+a.validUntil - d.ahora()) / 86400000) : null; if (dias != null && dias < 0) return R("mal", "el agente ha caducado: crea uno nuevo en app.hyperliquid.xyz/API");
    return dias != null && dias < 10 ? R("aviso", `funciona, pero el agente caduca en ${dias} día(s): renuévalo`) : R("ok", dias != null ? `agente autorizado (caduca en ${dias} días)` : "agente autorizado"); },
  DESTINO_TOKEN: async (k, E, f) => { const x = await http(f, "https://api.github.com/user", { headers: { Authorization: "Bearer " + k, Accept: "application/vnd.github+json", "User-Agent": "bot-trading" } }); return x.err ? R("mal", x.err) : x.s === 401 ? R("mal", "GitHub dice que el token no vale o caducó") : porCodigo(x.s); },
  SMTP_PASS: async (k, E, f, d) => { const u = String(E.SMTP_USER || "").trim(); if (!u) return R("aviso", "falta el usuario del correo (SMTP_USER)"); return d.smtp(String(E.SMTP_HOST || "").trim() || "smtp.gmail.com", +String(E.SMTP_PORT || "").trim() || 465, u, String(E.SMTP_PASS || "")); },
  SMTP_USER: async (k, E) => (/^[^@\s]+@[^@\s]+$/.test(k) || !/@/.test(k) ? R("ok", "se prueba junto con la contraseña") : R("mal", "no parece un usuario de correo")),
  EMAIL: async (k) => (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(k) ? R("ok", "formato correcto") : R("mal", "el correo no parece válido")),
  NTFY_TOPIC: async (k) => (/^[\w-]{1,64}$/.test(k) ? R("info", "puesto (no se prueba para no mandarte un aviso)") : R("mal", "el tema solo puede tener letras, números, - y _")),
  WEB3FORMS_KEY: async (k) => (/^[0-9a-f-]{30,40}$/i.test(k) ? R("info", "formato correcto (no se prueba para no mandarte un correo)") : R("mal", "no parece una clave de Web3Forms")),
};
export const NOMBRES = Object.keys(PRUEBAS);
// SMTP: entrar y salir sin mandar nada (Python ya viene en los servidores de GitHub)
function smtpReal(host, port, user, pass) { if (!/^[\w.-]+$/.test(host)) return R("mal", "el servidor de correo no parece válido");
  const py = `import smtplib,os,ssl,sys\nh,p=os.environ["H"],int(os.environ["P"])\ntry:\n s=smtplib.SMTP_SSL(h,p,timeout=25,context=ssl.create_default_context()) if p==465 else smtplib.SMTP(h,p,timeout=25)\n if p!=465: s.starttls(context=ssl.create_default_context())\n s.login(os.environ["U"],os.environ["W"]); s.quit(); print("OK")\nexcept smtplib.SMTPAuthenticationError: print("AUTH")\nexcept Exception as e: print("ERR")\n`;
  const r = spawnSync("python3", ["-c", py], { env: { PATH: process.env.PATH, H: host, P: String(port), U: user, W: pass }, encoding: "utf8", timeout: 40000 }); const o = String(r.stdout || "").trim();
  return o === "OK" ? R("ok", "el correo entra bien") : o === "AUTH" ? R("mal", "usuario o contraseña de aplicación incorrectos") : R("mal", "no consigo conectar con el servidor de correo"); }

export async function compruebaTodo(E = process.env, f = (...a) => globalThis.fetch(...a), d = {}) {
  const deps = { ahora: () => Date.now(), smtp: smtpReal, direccion: async (pk) => { const { Wallet } = await import("ethers"); return new Wallet(pk).address; }, ...d };
  const r = {}; await Promise.all(NOMBRES.map(async (n) => { const v = n === "SMTP_PASS" ? String(E[n] || "") : env0(E, n); if (!v) return;
    try { r[n] = await PRUEBAS[n](v, E, f, deps); } catch (e) { r[n] = R("mal", "error al probarla"); } }));
  return { v: 1, t: new Date(deps.ahora()).toISOString(), r };
}

const sh = (c, cwd) => execSync(c, { cwd, stdio: ["ignore", "pipe", "pipe"] }).toString();
async function guarda(J) { const tok = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPOSITORY; if (!tok || !repo) return console.log("sin GITHUB_TOKEN: no guardo");
  const url = `https://x-access-token:${tok}@github.com/${repo}.git`;
  for (let i = 0; i < 6; i++) { const dir = path.join(process.cwd(), ".ck-" + i); rmSync(dir, { recursive: true, force: true });
    try { try { sh(`git clone -q --depth 1 -b ${RAMA} ${url} "${dir}"`); } catch (e) { mkdirSync(dir, { recursive: true }); sh(`git init -q -b ${RAMA}`, dir); sh(`git remote add origin ${url}`, dir); }
      sh('git config user.name "bot-trading"', dir); sh('git config user.email "bot-trading@users.noreply.github.com"', dir);
      writeFileSync(path.join(dir, "estado.json"), JSON.stringify(J)); sh("git add -A", dir); try { sh('git commit -q -m "estado de las claves"', dir); } catch (e) { return; } sh(`git push -q origin ${RAMA}`, dir); return;
    } catch (e) { await new Promise((z) => setTimeout(z, 2000 + Math.random() * 3000)); } finally { rmSync(dir, { recursive: true, force: true }); } }
  throw new Error("no he podido guardar el estado de las claves"); }

if (process.argv[1] && process.argv[1].endsWith("comprueba-claves.mjs")) {
  const J = await compruebaTodo(); const ic = { ok: "🟢", mal: "🔴", aviso: "🟡", info: "⚪" };
  for (const n of NOMBRES) if (J.r[n]) console.log(`${ic[J.r[n].e]} ${n.padEnd(16)} ${J.r[n].e === "ok" ? "bien" : J.r[n].e === "mal" ? "FALLA" : J.r[n].e}`);   // registro público: solo nombre y bien/falla
  const mal = Object.values(J.r).filter((x) => x.e === "mal").length; console.log(`${Object.keys(J.r).length} claves comprobadas · ${mal} fallan`);
  await guarda(J);
}
