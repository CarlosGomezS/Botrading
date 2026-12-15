// #600 · 🧪 BATERÍA EN DOS NIVELES (se elige SOLA según lo que has cambiado)
//   · Completa (~20 min): todas las pruebas.
//   · Rápida  (~6-8 min): todas MENOS las 4 simulaciones pesadas del laboratorio de Hyperliquid (meses de mercado simulados), que solo
//     pueden romperse si cambia el código que esas pruebas cargan (caza-lab, examen y todo lo que importan, calculado aquí mismo).
//   Las pruebas de dinero real, de la app y de privacidad se pasan SIEMPRE. Ante cualquier duda (no se puede leer git, etc.) → completa.
//   Uso:  node tests/bateria.mjs            (elige sola)
//         node tests/bateria.mjs --completa (fuerza la completa)
import { execSync, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const rel = (p) => path.relative(RAIZ, p).split(path.sep).join("/");
export const PESADAS = ["tests/examen-2a-lab.test.mjs", "tests/r6-lab-hl-ventaja.test.mjs", "tests/r6-lab-hl-azar.test.mjs", "tests/fase1-lab.test.mjs"];

// todo lo que carga una prueba pesada, siguiendo los import/require de archivos locales (y lo que lean con readFileSync de la raíz)
export function cierre(inicio) { const vistos = new Set(), pila = [...inicio];
  while (pila.length) { const f = pila.pop(); if (vistos.has(f) || !existsSync(path.join(RAIZ, f))) continue; vistos.add(f); if (!/\.(m?js)$/.test(f)) continue;
    const src = readFileSync(path.join(RAIZ, f), "utf8"), dir = path.dirname(f);
    for (const m of src.matchAll(/(?:import\s*(?:[^'"]*?from\s*)?|import\(|require\()\s*["'`](\.{1,2}\/[^"'`]+)["'`]/g)) pila.push(rel(path.resolve(RAIZ, dir, m[1])));
    for (const m of src.matchAll(/new URL\(\s*["'`](\.{1,2}\/[^"'`]+)["'`]\s*,\s*import\.meta\.url/g)) pila.push(rel(path.resolve(RAIZ, dir, m[1]))); }
  return vistos; }

export function cambiados() { const o = (c) => execSync(c, { cwd: RAIZ, encoding: "utf8" }).split("\n").map((x) => x.trim()).filter(Boolean);
  return [...new Set([...o("git diff --name-only HEAD"), ...o("git ls-files --others --exclude-standard")])]; }

export function elige(cambios, completa = false) { if (completa) return { nivel: "completa", motivo: "pedida" };
  if (!Array.isArray(cambios)) return { nivel: "completa", motivo: "no sé qué ha cambiado" };
  const C = cierre(PESADAS), toca = cambios.filter((f) => C.has(f) || /^package(-lock)?\.json$/.test(f) || f === "tests/bateria.mjs");
  return toca.length ? { nivel: "completa", motivo: "cambia " + toca.slice(0, 5).join(", ") } : { nivel: "rápida", motivo: "nada de lo que cargan las simulaciones pesadas del laboratorio" }; }

if (process.argv[1] && process.argv[1].endsWith("bateria.mjs")) {
  let cb = null; try { cb = cambiados(); } catch (e) { cb = null; }
  const E = elige(cb, process.argv.includes("--completa")), todas = readdirSync(path.join(RAIZ, "tests")).filter((f) => f.endsWith(".test.mjs")).map((f) => "tests/" + f).sort();
  const van = E.nivel === "completa" ? todas : todas.filter((f) => !PESADAS.includes(f));
  console.log(`🧪 Batería ${E.nivel} (${van.length} de ${todas.length} archivos) · ${E.motivo}`);
  const r = spawnSync(process.execPath, ["--test", ...van], { cwd: RAIZ, stdio: "inherit" }); process.exit(r.status ?? 1); }
