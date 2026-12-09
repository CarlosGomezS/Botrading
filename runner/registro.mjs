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

// v2.0 · #571 · 2A · 🎓 ALMACÉN DE EXÁMENES en el mismo registro inmutable (carpeta examenes/): congelados y resultados.
//   escribeUnaVez: si el archivo YA existe no se toca (devuelve el que hay); se sube sin forzar y, si otro proceso subió antes, se reintenta.
//   Así un examen nunca se repite ni se cambia, aunque GitHub relance la ejecución o haya dos a la vez.
const urlRegistro = () => env("REGISTRO_GIT") || (env("GITHUB_TOKEN") ? `https://x-access-token:${env("GITHUB_TOKEN")}@github.com/${env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading"}.git` : "");
// #578 · auditoría #577 (hallazgo 8): una copia que FALLA no es un registro vacío. Primero se pregunta si la rama existe (si la pregunta falla → error);
//   si existe, la copia TIENE que funcionar (si no → error y esta ronda no examina, no congela y no publica nada); solo si no existe se empieza de cero.
export function ramaExiste(url, rama = RAMA_REG) { const out = sh(`git ls-remote --heads "${url}" ${rama}`, process.cwd()); return /\S/.test(out); }
function clonaExamenes(url, dir) { rmSync(dir, { recursive: true, force: true });
  if (ramaExiste(url)) { sh(`git clone -q --depth 1 -b ${RAMA_REG} "${url}" "${dir}"`, process.cwd()); return true; }
  mkdirSync(dir, { recursive: true }); sh(`git init -q -b ${RAMA_REG}`, dir); sh(`git remote add origin "${url}"`, dir); return false; }
const leeJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch (e) { return null; } };
export function almacenGit({ intentos = 6, espera = (ms) => new Promise((r) => setTimeout(r, ms)), url = urlRegistro() } = {}) {
  if (!url) return null;
  const tmp = (k) => path.join(process.cwd(), ".examenes-" + process.pid + "-" + k + "-" + Math.random().toString(36).slice(2, 8));
  return {
    async lista() { const dir = tmp("l"); try { let ok = false; for (let k = 0; k < 3 && !ok; k++) { try { clonaExamenes(url, dir); ok = true; } catch (e) { await espera(2000); } } if (!ok) return { ok: false };
        const lee = (sub) => { const d = path.join(dir, "examenes", sub); if (!existsSync(d)) return { docs: [], ids: [] }; const fs = sh(`ls -1 "${d}"`, dir).split("\n").filter((x) => x.endsWith(".json")); return { docs: fs.map((f) => leeJson(path.join(d, f))), ids: fs.map((f) => f.replace(/\.json$/, "")) }; };
        const c = lee("congelados"), r = lee("resultados"); return { ok: true, congelados: c.docs.filter(Boolean), resultados: r.docs, idsResultado: r.ids }; }
      catch (e) { return { ok: false }; } finally { rmSync(dir, { recursive: true, force: true }); } },
    // #573 · leer UN documento del registro (null si no existe o no se puede leer)
    async lee(rel) { const dir = tmp("r"); try { clonaExamenes(url, dir); const f = path.join(dir, rel); return existsSync(f) ? leeJson(f) : null; } catch (e) { return null; } finally { rmSync(dir, { recursive: true, force: true }); } },
    async escribeUnaVez(rel, doc) { for (let k = 0; k < intentos; k++) { const dir = tmp("e" + k);
        try { clonaExamenes(url, dir); const f = path.join(dir, rel); if (existsSync(f)) return { ok: true, existia: true, doc: leeJson(f) };
          sh('git config user.name "bot-trading"', dir); sh('git config user.email "bot-trading@users.noreply.github.com"', dir);
          mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(doc, null, 1)); sh(`git add "${rel}"`, dir); sh(`git commit -q -m "examen: ${rel}"`, dir); sh(`git push -q origin ${RAMA_REG}`, dir);   // sin -f
          return { ok: true, existia: false }; }
        catch (e) { await espera(1500 + 3000 * Math.random()); } finally { rmSync(dir, { recursive: true, force: true }); } }
      return { ok: false }; } }; }

// rama «aprobaciones» (aprobaciones.json): lo ÚNICO que lee el bot real para saber qué puede operar. Se reconstruye entera desde el registro
//   en cada ronda (si no cambia, no se sube nada). Sin forzar.
export const RAMA_AP = "aprobaciones", ARCH_AP = "aprobaciones.json";
export async function publicaAprobaciones(doc, { intentos = 4, espera = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log, url = env("APROBACIONES_GIT") || (env("REGISTRO_GIT") ? "" : urlRegistro()) } = {}) {
  if (!url) { log("🎓 Aprobaciones: sin permiso para escribir (ejecución local)"); return false; }
  for (let k = 0; k < intentos; k++) { const dir = path.join(process.cwd(), ".aprob-" + process.pid + "-" + k); rmSync(dir, { recursive: true, force: true });
    try { try { sh(`git clone -q --depth 1 -b ${RAMA_AP} "${url}" "${dir}"`, process.cwd()); } catch (e) { mkdirSync(dir, { recursive: true }); sh(`git init -q -b ${RAMA_AP}`, dir); sh(`git remote add origin "${url}"`, dir); }
      const f = path.join(dir, ARCH_AP), prev = leeJson(f), quita = (x) => JSON.stringify({ ...(x || {}), t: null });
      if (prev && quita(prev) === quita(doc)) { log("🎓 Aprobaciones: sin cambios"); return true; }
      sh('git config user.name "bot-trading"', dir); sh('git config user.email "bot-trading@users.noreply.github.com"', dir); writeFileSync(f, JSON.stringify(doc));
      sh(`git add ${ARCH_AP}`, dir); sh(`git commit -q -m "aprobaciones ${doc.t || ""}"`, dir); sh(`git push -q origin ${RAMA_AP}`, dir); log(`🎓 Aprobaciones publicadas: ${(doc.aprobadas || []).length} vigente(s)`); return true; }
    catch (e) { await espera(1500 + 2000 * Math.random()); } finally { rmSync(dir, { recursive: true, force: true }); } }
  log("⚠️ No he podido publicar las aprobaciones (el bot sigue sin poder abrir nada nuevo con lo que no esté publicado)"); return false; }
