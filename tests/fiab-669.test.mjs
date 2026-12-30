import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { SIN_LISTON_IS, significativo } from "../runner/caza-lab.mjs";
const L = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
test("#669 · sin listón de fiabilidad antes del examen (pedido por el usuario)", () => {
  assert.equal(SIN_LISTON_IS, true);
  assert.match(L, /listo = \(r\) => [^;]*SIN_LISTON_IS \? 0 : LIS\.is/);
  assert.match(L, /significativo\(ais, oosS, \{ \.\.\.LIS, is: SIN_LISTON_IS \? 0 : LIS\.is \}\)/);
  // en el examen oculto sigue mandando su listón
  assert.equal(significativo({ t: 0.5 }, { n: 999, t: 1.0 }, { is: 0, oos: 1.5 }), false);
  assert.equal(significativo({ t: 0.5 }, { n: 999, t: 2.0 }, { is: 0, oos: 1.5 }), true);
});
test("#669 · la cartera ficticia guarda sus operaciones y marca las abiertas; la app las enseña", () => {
  assert.match(L, /a: o\[4\] >= n - 2 \? null : fT\(o\[4\]\)/);
  assert.match(L, /return \{ ops: oP, abiertas: oP\.filter/);
  assert.match(H, /const papelOps=p=>/);
  assert.match(H, /📋 Sus operaciones/);
  assert.match(H, /🔓 '\+p\.abiertas/);
});
test("el dinero real conserva su propio filtro (cumpleProduccion)", () => {
  const R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(R, /export function cumpleProduccion/);
});
test("#672 · la app dice exactamente qué parte del súper-examen falla (no las tres a la vez)", () => {
  assert.match(H, /d\.f2&&d\.f2\.ok===false\?'la tortura'/);
  assert.doesNotMatch(H, /'pasar los 3 trozos, la tortura y la caída'/);
});
test("#675 · sin cupo, el listón del examen oculto se calcula con los examinados hasta ese método", () => {
  assert.match(L, /const lisAhora = SIN_FIABILIDAD \? OOS_FIJO : liston\(OOS_T, \(\+mem\.examinados \|\| 0\) \+ 1, OOS_T \+ LISTON_MARGEN_OOS\); if \(!\(\(\+r\.o\.t \|\| 0\) >= lisAhora\)\)/);
});
test("#676 · el investigador examina TODOS los válidos (sin tope de 5) y el listón sube con cada uno", () => {
  const I = fs.readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(I, /exams\.length >= 5\) break/);
  assert.match(I, /w\.lis\.oos = SIN_FIABILIDAD \? (?:OOS_FIJO|INV_OOS_FIJO) : liston\(INV_OOS_T, \(\+mem\.examinadas \|\| 0\) \+ 1/);
});
test("#677 · sin listón de fiabilidad en el examen oculto (lab e investigador); el dinero real conserva el suyo", async () => {
  const ED = await import("../runner/examen-duro.mjs"), I = fs.readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8"), R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.equal(ED.SIN_FIABILIDAD, true); assert.equal(ED.OOS_FIJO, 1.5);
  assert.match(L, /if \(SIN_FIABILIDAD\) \{ LIS\.is = 0; LIS\.oos = OOS_FIJO; \}/);
  assert.match(I, /if \(SIN_FIABILIDAD\) \{ w\.lis\.is = 0; w\.lis\.oos = (?:OOS_FIJO|INV_OOS_FIJO); \}/);
  // ganar sigue siendo obligatorio: oos.ret > 0 y pf ≥ 1, costes ×2, ≥ 30 operaciones
  assert.match(L, /r\.okC = oos\.ret > 0 && oos\.pf >= 1 && c2\.ret > 0;/);
  assert.match(R, /export function cumpleProduccion/);
});
test("#679 · los puestos 4.º–6.º y el podio trailing enseñan «últimos 6 meses» (antes la historia sin etiqueta)", () => {
  assert.match(H, /filaPod=\(x,j,lleva\)=>\{const r=x\.b&&Number\.isFinite\(\+x\.b\.ret\)\?\+x\.b\.ret:null;/);
  assert.match(H, /aprT\.slice\(0,3\)\.forEach\(\(x,j\)=>\{const lleva=!!\(elT&&elT\.k===x\.k\),r=x\.b&&Number\.isFinite/);
  assert.doesNotMatch(H, /filaPod=\(x,j,lleva\)=>\{const r=x\.is&&\+x\.is\.ret;/);
});
test("#687 · la cartera ficticia se enseña también con el saldo real, calculado en el móvil (nunca en el repo público)", () => {
  assert.match(H, /const papelReal=p=>\{try\{const R=typeof MM!=="undefined"&&MM\.hlX&&MM\.hlX\.R,q=X\.live&&\+X\.live\.total>0\?\+X\.live\.total:R&&\+R\.eq;/);
  assert.match(H, /\+svg\+'<\/div>'\+papelReal\(p\)\+papelOps\(p\)/);
  assert.doesNotMatch(L, /hlX|saldo real/, "el laboratorio (público) no sabe nada del saldo");
});
test("#701 · la app dice por qué no aprobó el examen quien llegó a él", () => {
  assert.match(L, /FALLA\.set\(k, "frágil: con parámetros parecidos/);
  assert.match(L, /if \(kx && FALLA\.has\(kx\)\) \{ x\.examen = FALLA\.get\(kx\)/);
  assert.match(H, /Llegó al examen y no aprobó/);
});
test("#702 · IA de recetas: un fallo de una IA ya no tumba el trabajo y que todas estén saturadas no es una avería", () => {
  const I = fs.readFileSync(new URL("../runner/ia-lab.mjs", import.meta.url), "utf8");
  assert.match(I, /tareas\.push = \(pr\) => \{ Promise\.resolve\(pr\)\.catch\(\(\) => \{\}\); return push0\(pr\); \};/);
  assert.match(I, /no es una avería, se reintenta en la próxima ronda"\); process\.exit\(0\);/);
});
