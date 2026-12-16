// v1.0 · auditoría 2 (Gemini) · laboratorios: comisiones, costes dobles, fuga del examen, recetas de la IA y laboratorio de ETF
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crea, declaracion } from "./etf-lab-carga.mjs";
import * as TT from "../runner/tortugas.mjs";
import { soloIStort, fusiona } from "../runner/ia-lab.mjs";

test("G4-2.3 · a la IA de las Tortugas solo se le cuenta el primer año (el examen queda oculto)", () => {
  const r = { P: { ent: 20 }, ok: true, ret: 190, dd: 20, n: 40, semestres: [10, 20, 30, 40], tramos: { g: 0.8, rec: 5 }, pob: [{ P: { ent: 15 }, s: 9 }] };
  const x = soloIStort(r); assert.deepEqual(x.semestres_1er_ano, [10, 20]); assert.deepEqual(x.mejores_madres, [{ ent: 15 }]);
  for (const k of ["aprueba", "gana_2_anos", "peor_caida", "operaciones", "tramos", "semestres"]) assert.ok(!(k in x), "no lleva " + k);
});

test("G4-2.3 · si no se ha podido leer el laboratorio, no se recorta NINGUNA receta de la IA (podría ser la que opera)", () => {
  const viejas = Array.from({ length: 250 }, (_, i) => ({ id: "r" + i }));
  assert.equal(fusiona([{ id: "n1" }], viejas, null).length, 251, "sin saber cuáles se usan, se guardan todas");
  assert.ok(fusiona([{ id: "n1" }], viejas, { aprobadas: [], casi: [], podio: [] }).length <= 200, "con el laboratorio leído, se recorta como siempre");
});

test("G4-2.2 · laboratorio de ETF: labInv ya no deja pasar un veredicto que no es «ok» (precedencia del «!»)", () => {
  const ctx = crea(["labInv"], { btmVerd: () => ({ c: "ok", ck: { gap: 1, beat: 3, n: 3, ddm: 0 } }), labHoldOk: () => true });
  const b = { hold: { v: { A: { ht: 1 }, spy: { ht: 0 } } } };
  assert.equal(ctx.__X.labInv(b, "A", { c: "no", ck: { gap: 1, beat: 3, n: 3, ddm: 0 } }), false);
  assert.equal(ctx.__X.labInv(b, "A", { c: "ok", ck: { gap: 1, beat: 3, n: 3, ddm: 0 } }), true);
});

test("G4-2.2 · una mezcla solo entra en la liga si sus dos madres ya son estables; y un método que cae fuera UNA ronda conserva sus días", () => {
  const J = declaracion("labJudge").txt, T = declaracion("labTop3Check").txt;
  assert.match(J, /g\.bl&&!g\.bl\.every\(p=>p&&\(p\.base\|\|L\.pop\[labKey\(p\)\]\)\)/);
  const LG = declaracion("labLiga").txt;   // v1.0 · la regla vive en labLiga (la misma para ETF y para Acciones/Mixtos)
  assert.match(LG, /Date\.now\(\)-Date\.parse\(f\)<3\*864e5/); assert.match(T, /L\.aprobFuera=r\.F/); assert.match(T, /labLiga\(LE,L\.aprobDesde,L\.aprobFuera\)/);
});
