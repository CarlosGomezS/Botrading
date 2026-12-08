// v2.0 · #570 · el registro de experimentos es inmutable: cada ronda un archivo nuevo, nunca se sobrescribe ni se fuerza la subida
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import * as RG from "../runner/registro.mjs";

test("#570 · registro: cada ronda deja un archivo nuevo, comprimido, con sus versiones; los anteriores no cambian y no se fuerza nada", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "registro-")), bare = path.join(tmp, "r.git"); execSync(`git init -q --bare "${bare}"`);
  const viejo = process.env.REGISTRO_GIT, cwd = process.cwd(); process.env.REGISTRO_GIT = bare; process.chdir(tmp);
  try { const t = "2026-12-08T15:00:00.000Z", doc = (x) => ({ t, id: "r1", versiones: RG.versiones({ procedimiento: "fase1-v1" }), filas: [{ k: x }] });
    const a = await RG.guardaRegistro("laboratorio", doc("a"), { log: () => {} }), b = await RG.guardaRegistro("laboratorio", doc("b"), { log: () => {} });
    assert.equal(a, "2026/12/08/laboratorio-150000-r1.json.gz"); assert.equal(b, "2026/12/08/laboratorio-150000-r1-2.json.gz", "mismo nombre: sufijo, nunca sobrescribe");
    const w = path.join(tmp, "w"); execSync(`git clone -q -b registro "${bare}" "${w}"`);
    assert.equal(RG.leeRonda(path.join(w, a)).filas[0].k, "a", "el primero sigue intacto"); assert.equal(RG.leeRonda(path.join(w, b)).filas[0].k, "b");
    assert.equal(execSync("git log --oneline", { cwd: w, encoding: "utf8" }).trim().split("\n").length, 2, "historia solo hacia delante");
    assert.ok(RG.leeRonda(path.join(w, a)).versiones.codigo.length > 3);
    const src = fs.readFileSync(new URL("../runner/registro.mjs", import.meta.url), "utf8"); assert.doesNotMatch(src.replace(/\/\/.*$/gm, ""), /push[^\n]*-f\b|--force/, "nunca push forzado");
  } finally { process.chdir(cwd); if (viejo == null) delete process.env.REGISTRO_GIT; else process.env.REGISTRO_GIT = viejo; fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("#570 · huella de datos: cambia si cambian los datos y se repite si no", () => {
  const D = { T: [0, 3600e3, 7200e3], U: ["BTC"], M: { BTC: { C: [1, 2, 3], F: [0, 0, 0] } } }, h1 = RG.huellaDatos(D), h2 = RG.huellaDatos(JSON.parse(JSON.stringify(D)));
  assert.equal(h1.huella, h2.huella); D.M.BTC.C[0] = 1.5; assert.notEqual(RG.huellaDatos(D).huella, h1.huella); assert.equal(h1.criptos, 1); assert.equal(h1.horas, 3);
});
