// #619 · 🔐 GitHub deja lanzar un flujo desde CUALQUIER rama o etiqueta: las copias viejas del código (y las marcas del bot hechas sobre él)
//   permitían usar un flujo viejo que entregaba tus claves sin contraseña. La copia diaria ya no copia código, borra esas etiquetas viejas
//   y respeta los bloqueos en uso y los vetos. «Restaurar» ya no devuelve código ni nada del dinero real.
import test from "node:test"; import assert from "node:assert/strict";
import { execSync } from "node:child_process"; import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os"; import path from "node:path";
const ROOT = new URL("..", import.meta.url).pathname;
const E = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
const sh = (c, cwd) => execSync(c, { cwd, stdio: "pipe", env: E }).toString();
const paso = (wf, nombre) => readFileSync(path.join(ROOT, ".github/workflows/" + wf), "utf8").split(`- name: ${nombre}\n`)[1].split("run: |\n")[1].split("\n      - name:")[0].split("\n").map((l) => l.replace(/^ {10}/, "")).join("\n");
const hora = (ms) => new Date(ms).toISOString().replace(/\D/g, "").slice(0, 10);

test("copia diaria: no copia código y borra las etiquetas con código viejo (respeta bloqueos recientes y vetos)", () => {
  const base = mkdtempSync(path.join(tmpdir(), "cop-")), origin = path.join(base, "o.git"), w = path.join(base, "w");
  sh(`git init -q --bare -b main "${origin}" && git clone -q "${origin}" "${w}"`, base);
  mkdirSync(path.join(w, ".github/workflows"), { recursive: true }); mkdirSync(path.join(w, "runner"));
  writeFileSync(path.join(w, ".github/workflows/claves-traer.yml"), "viejo"); writeFileSync(path.join(w, "runner/claves-traer.mjs"), "const pubB64 = process.env.LLAVE");
  sh(`git checkout -q -b main && git add -A && git commit -qm viejo && git push -q origin main`, w);
  const viejo = sh("git rev-parse HEAD", w).trim(), hace3h = hora(Date.now() - 3 * 3600e3), ahora = hora(Date.now());
  for (const t of ["copia/2026-12-01/main", `hl-lock-${hace3h}`, `hl-lock-${ahora}`, `tg-lock-${hace3h}00`, "hl-sigue-todas-20261215073812", "hl-veto-abc-20261216090000"]) sh(`git tag ${t} ${viejo}`, w);
  writeFileSync(path.join(w, "runner/claves-traer.mjs"), "const P = await leePeticion(process.env.ORDEN"); sh(`git commit -qam nuevo && git push -q origin main`, w);
  sh(`git tag hl-lock-${hora(Date.now() - 5 * 3600e3)}99 HEAD`, w);   // marca vieja pero ya con el código arreglado: se queda
  sh(`git checkout -q --orphan datos && git rm -rqf . && echo '{}' > d.json && git add d.json && git commit -qm d && git push -q origin datos && git tag copia/2026-12-01/datos && git checkout -q main`, w);
  sh(`git push -q origin --tags`, w);
  const s = path.join(base, "paso.sh"); writeFileSync(s, paso("copia.yml", "Foto de todas las ramas")); const out = execSync(`bash "${s}"`, { cwd: w, env: E }).toString();
  const tags = sh(`git ls-remote --tags "${origin}"`, w).split("\n").map((l) => l.split("refs/tags/")[1]).filter(Boolean);
  assert.ok(!tags.includes("copia/2026-12-01/main"), "la copia vieja del código se borra"); assert.ok(!tags.includes(`hl-lock-${hace3h}`)); assert.ok(!tags.includes(`tg-lock-${hace3h}00`)); assert.ok(tags.includes("hl-sigue-todas-20261215073812"), "#622 · las marcas que importan (freno, devoluciones, cerrojo) no se borran");
  assert.ok(tags.includes(`hl-lock-${ahora}`), "un bloqueo de esta hora puede estar en uso: se respeta"); assert.ok(tags.includes("hl-veto-abc-20261216090000"), "los vetos caducan solos");
  assert.ok(tags.includes("copia/2026-12-01/datos"), "las copias de datos se quedan"); assert.ok(tags.some((t) => /^hl-lock-\d+99$/.test(t)), "con el código arreglado no se toca");
  const hoy = sh("TZ=Europe/Madrid date +%F", w).trim(); assert.ok(tags.includes(`copia/${hoy}/datos`)); assert.ok(!tags.includes(`copia/${hoy}/main`), "el código ya no se copia");
  assert.match(out, /Etiquetas con código viejo borradas: 3/);
});

test("restaurar: nunca el código ni nada del dinero real, aunque se pida por su nombre", () => {
  const base = mkdtempSync(path.join(tmpdir(), "res-")), origin = path.join(base, "o.git"), w = path.join(base, "w");
  sh(`git init -q --bare -b main "${origin}" && git clone -q "${origin}" "${w}"`, base);
  mkdirSync(path.join(w, ".github")); writeFileSync(path.join(w, ".github/x"), "1"); sh(`git checkout -q -b main && git add -A && git commit -qm m && git push -q origin main`, w);
  const rama = (b, txt) => sh(`git checkout -q --orphan ${b} && git rm -rqf . ; echo '${txt}' > f.json && git add f.json && git commit -qm ${b} && git push -qf origin HEAD:${b} && git checkout -q main`, w);
  rama("hl-ctl", '{"estado":"on"}'); rama("caza-lab", '{"v":1}'); rama("codigo-viejo", "1"); sh(`git checkout -q codigo-viejo && mkdir -p .github && echo 1 > .github/y && git add -A && git commit -qm c && git push -q origin codigo-viejo && git checkout -q main`, w);
  sh(`git fetch -q origin`, w); for (const b of ["main", "hl-ctl", "caza-lab", "codigo-viejo"]) sh(`git tag -f copia/2026-11-01/${b} refs/remotes/origin/${b}`, w); sh(`git push -qf origin "refs/tags/copia/2026-11-01/*:refs/tags/copia/2026-11-01/*"`, w);
  for (const [b, txt] of [["hl-ctl", '{"estado":"parado"}'], ["caza-lab", '{"v":2}']]) sh(`git checkout -q -B z${b} origin/${b} && echo '${txt}' > f.json && git commit -qam n && git push -q origin HEAD:${b} && git checkout -q main`, w);
  const s = path.join(base, "paso.sh"); writeFileSync(s, paso("restaurar.yml", "Restaurar"));
  for (const que of ["todo", "codigo"]) assert.throws(() => execSync(`bash "${s}"`, { cwd: w, stdio: "pipe", env: { ...E, IN_FECHA: "2026-11-01", IN_QUE: que, IN_RAMAS: "" } }), "solo datos");
  execSync(`bash "${s}"`, { cwd: w, stdio: "pipe", env: { ...E, IN_FECHA: "2026-11-01", IN_QUE: "datos", IN_RAMAS: "hl-ctl caza-lab codigo-viejo main" } }); sh(`git fetch -q origin`, w);
  assert.equal(JSON.parse(sh("git show origin/hl-ctl:f.json", w)).estado, "parado", "el «Parar» no se deshace ni pidiéndolo");
  assert.equal(JSON.parse(sh("git show origin/caza-lab:f.json", w)).v, 1, "los datos de laboratorio sí se restauran");
  assert.ok(sh("git ls-tree -r --name-only origin/codigo-viejo", w).includes(".github/y")); assert.equal(sh("git log -1 --format=%s origin/codigo-viejo", w).trim(), "c", "lo que lleva código no se toca");
});
