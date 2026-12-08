// corre UNA ronda del laboratorio con los datos REALES de la caché pública (sin red), con la memoria real de la #569
import fs from "node:fs"; import zlib from "node:zlib";
const DIR = "/tmp/claude-0/real", BASE = process.env.BASE || "/home/claude/botrading";
const cache = fs.readFileSync(DIR + "/hl-datos.json.gz"), J = JSON.parse(zlib.gunzipSync(cache)), T0 = Date.parse(J.t) + 20 * 60e3;
const RealDate = Date; class FDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(RealDate.now() - RealDate.now() + T0 + (RealDate.now() - INI)); } static now() { return T0 + (RealDate.now() - INI); } } const INI = RealDate.now(); globalThis.Date = FDate;
process.env.LAB_INICIAR = "1"; process.env.CAZA_SEMILLA = process.env.CAZA_SEMILLA || "569"; process.env.CAZA_MIN = process.env.CAZA_MIN || "12"; delete process.env.GITHUB_TOKEN; delete process.env.TELEGRAM_TOKEN;
const coins = Object.keys(J.c), j = (x, s = 200) => ({ ok: s < 400, status: s, json: async () => x, text: async () => JSON.stringify(x), arrayBuffer: async () => x });
const fetchF = async (url, init = {}) => { const u = String(url), body = init.body ? JSON.parse(init.body) : null;
  if (u.includes("/hl-datos/")) return j(cache.buffer.slice(cache.byteOffset, cache.byteOffset + cache.length));
  if (u.includes("/caza-lab/caza-lab.json")) return j(JSON.parse(fs.readFileSync(DIR + "/caza-lab.json", "utf8")));
  if (u.includes("/caza-lab/caza-vistas.bin")) { const b = fs.readFileSync(DIR + "/caza-vistas.bin"); return j(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
  if (u.includes("/ia-lab/ia-lab.json")) return j(JSON.parse(fs.readFileSync(DIR + "/ia-lab.json", "utf8")));
  if (u.includes("okx.com")) return j({ code: "0", data: [] });
  if (u.includes("api.hyperliquid.xyz/info")) { if (body.type === "metaAndAssetCtxs") return j([{ universe: coins.map((c) => ({ name: c })) }, coins.map((c, i) => ({ dayNtlVlm: String(1e10 - i * 1e7) }))]); return j([]); }
  return j({}, 404); };
globalThis.fetch = fetchF; const HL = await import(BASE + "/runner/caza-hl.mjs"); HL.deps.fetch = fetchF; HL.deps.espera = async () => {};
const LAB = await import(BASE + "/runner/caza-lab.mjs"); LAB.deps.fetch = fetchF; LAB.deps.espera = async () => {};
const logs = []; const l = console.log; console.log = (...a) => logs.push(a.join(" ")); const out = await LAB.lab((m) => logs.push(m)); console.log = l;
fs.writeFileSync(DIR + "/salida-" + (process.env.ETQ || "x") + ".json", JSON.stringify({ informe: out.informe, analisis: out.analisis, aprobadas: (out.aprobadas || []).map((x) => ({ n: x.n, cuar: x.cuar })), casi: (out.casi || []).length, criptos: (out.criptos || []).length, filas: (out.__registro || {}).filas ? out.__registro.filas.length : 0, cats: out.informe ? out.informe["7_motivos"] : null }));
console.log(logs.filter((x) => /Criptos|Ronda|aprueban|Probadas|Análisis|📐/.test(x)).slice(0, 10).join("\n"));
