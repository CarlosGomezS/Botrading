// ============================================================================================
// #805 · 📡 VELAS PARA LA PANTALLA «EN VIVO»: resume la copia pública de velas (rama hl-vivo, 7 MB) en un archivo pequeño para el móvil: los cierres de cada
// hora de los últimos 7 días y el máximo y mínimo de las últimas 24 h de cada cripto. Solo datos PÚBLICOS del mercado, de todas por igual. Sin claves ni dinero.
// ============================================================================================
import { writeFileSync, mkdirSync } from "node:fs"; import { gunzipSync } from "node:zlib";
const H = 36e5, n6 = (x) => +(+x).toPrecision(6); export const HORAS = 170;
export function resume(j) { const C = (j && j.c) || {}, fines = Object.values(C).filter((e) => e && Array.isArray(e.k)).map((e) => +e.t0 + e.k.length * H).filter(Number.isFinite); if (!fines.length) throw new Error("sin velas");
  // la última hora con velas de verdad (la copia puede llevar huecos «0» al final)
  let fin = 0; for (const e of Object.values(C)) { if (!e || !Array.isArray(e.k)) continue; for (let i = e.k.length - 1; i >= 0 && i > e.k.length - 72; i--) if (Array.isArray(e.k[i]) && e.k[i][0] > 0) { fin = Math.max(fin, +e.t0 + (i + 1) * H); break; } }
  if (!fin) throw new Error("sin velas recientes"); const c = {};
  for (const [n, e] of Object.entries(C)) { if (!e || !Array.isArray(e.k)) continue; const v = (t) => { const x = e.k[Math.round((t - e.t0) / H)]; return Array.isArray(x) && x[0] > 0 ? x : null; }, k = [];
    for (let i = HORAS; i > 0; i--) { const x = v(fin - i * H); k.push(x ? n6(x[0]) : null); } if (k.filter((x) => x).length < 2) continue;
    let mx = 0, mn = Infinity; for (let i = 24; i > 0; i--) { const x = v(fin - i * H); if (!x) continue; mx = Math.max(mx, x[2] || x[0]); mn = Math.min(mn, x[3] || x[0]); } c[n] = { k, ...(mx > 0 ? { mx: n6(mx), mn: n6(mn) } : {}) }; }
  return { v: 1, t: new Date().toISOString(), fin, n: Object.keys(c).length, c }; }
if (process.argv[1] && process.argv[1].endsWith("velas-app.mjs")) { try { const r = await fetch(`https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/hl-vivo/hl-vivo.json.gz?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error("HTTP " + r.status);
    const o = resume(JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"))), d = process.env.SALIDA || "/tmp/velas-app"; mkdirSync(d, { recursive: true }); writeFileSync(d + "/velas.json", JSON.stringify(o)); console.log(`📡 Velas para la app: ${o.n} criptos`); } catch (e) { console.log("📡 sin velas para la app: " + String(e.message).slice(0, 100)); process.exit(1); } }
