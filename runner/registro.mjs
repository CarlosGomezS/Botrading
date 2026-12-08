// v2.0 · #570 · 🗃️ REGISTRO HISTÓRICO INMUTABLE DE EXPERIMENTOS (rama pública «registro»)
// Cada ronda del laboratorio (y del investigador) deja UN archivo nuevo, comprimido, con todos los experimentos de esa ronda, sus métricas
// y las VERSIONES (código, procedimiento, datos, umbrales) para poder reproducirla. Nunca se sobrescribe ni se borra nada:
//   · el archivo de una ronda solo se crea si no existe (si coincide el nombre, se añade un sufijo),
//   · se sube SIN forzar (si otro proceso subió antes, se vuelve a bajar y se reintenta),
//   · solo datos de mercado y resultados de ANTES del examen oculto (nada tuyo: ni importes, ni posiciones, ni claves).
import { execSync } from "node:child_process";
import { writeFileSync, existsSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import path from "node:path";
export const RAMA_REG = "registro";
const env = (k) => process.env[k] || "";
export function fnv(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, "0"); }
// huella de los DATOS con los que se calculó (criptos, primera y última hora, y una muestra de precios y financiación)
export function huellaDatos({ T, M, U }) { const n = (T || []).length, p = []; for (const c of U || []) { const d = M && M[c]; if (!d || !d.C) continue; for (let i = 0; i < d.C.length; i += 97) p.push(c, (+d.C[i]).toPrecision(7), d.F ? (+d.F[i] || 0).toPrecision(4) : 0); }
  return { horas: n, desde: n ? new Date(T[0]).toISOString() : null, hasta: n ? new Date(T[n - 1]).toISOString() : null, criptos: (U || []).length, huella: fnv(JSON.stringify(p)) }; }
export function versiones(extra = {}) { let codigo = env("GITHUB_SHA"); if (!codigo) { try { codigo = execSync("git rev-parse HEAD", { stdio: "pipe", encoding: "utf8" }).trim(); } catch (e) { codigo = "local"; } }
  return { codigo: codigo.slice(0, 40), ...extra }; }
export function rutaRonda(origen, t = new Date(), id = "") { const d = new Date(t), z = (x) => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}/${z(d.getUTCMonth() + 1)}/${z(d.getUTCDate())}/${origen}-${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}${id ? "-" + String(id).replace(/[^a-z0-9]/gi, "").slice(0, 16) : ""}.json.gz`; }
export const leeRonda = (f) => JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));
const sh = (c, cwd) => execSync(c, { cwd, stdio: "pipe", encoding: "utf8", maxBuffer: 1 << 28 });
// guarda un documento de ronda; devuelve la ruta usada (o null si no se pudo)
export async function guardaRegistro(origen, doc, { intentos = 6, espera = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log } = {}) {
  const url = env("REGISTRO_GIT") || (env("GITHUB_TOKEN") ? `https://x-access-token:${env("GITHUB_TOKEN")}@github.com/${env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading"}.git` : "");
  if (!url) { log("🗃️ Registro: sin permiso para escribir (ejecución local); no se guarda"); return null; }
  const buf = gzipSync(Buffer.from(JSON.stringify(doc))), t = doc && doc.t ? new Date(doc.t) : new Date();
  for (let k = 0; k < intentos; k++) { const dir = path.join(process.cwd(), ".registro-" + process.pid + "-" + k); rmSync(dir, { recursive: true, force: true });
    try { try { sh(`git clone -q --depth 1 -b ${RAMA_REG} "${url}" "${dir}"`, process.cwd()); } catch (e) { mkdirSync(dir, { recursive: true }); sh(`git init -q -b ${RAMA_REG}`, dir); sh(`git remote add origin "${url}"`, dir); }
      sh('git config user.name "bot-trading"', dir); sh('git config user.email "bot-trading@users.noreply.github.com"', dir);
      let rel = rutaRonda(origen, t, doc && doc.id), s = 2; while (existsSync(path.join(dir, rel))) rel = rel.replace(/(-\d+)?\.json\.gz$/, `-${s++}.json.gz`);   // NUNCA se sobrescribe
      mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); writeFileSync(path.join(dir, rel), buf);
      sh(`git add "${rel}"`, dir); sh(`git commit -q -m "registro ${origen} ${t.toISOString()}"`, dir); sh(`git push -q origin ${RAMA_REG}`, dir);   // sin -f: jamás se reescribe la historia
      log(`🗃️ Registro guardado: ${rel} (${(buf.length / 1024).toFixed(0)} KB)`); return rel;
    } catch (e) { log(`🗃️ Registro ocupado, reintento (${k + 1})`); await espera(1500 + 3000 * Math.random()); } finally { rmSync(dir, { recursive: true, force: true }); } }
  log("⚠️ No he podido guardar el registro de esta ronda"); return null; }
