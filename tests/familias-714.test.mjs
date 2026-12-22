// #714 · laboratorio e investigador SOLO con trailing (las 8 familias escritas a mano se quitaron en la #716: ahora se inventan leyendo el mercado)
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { senales } from "../runner/caza-hl2.mjs";
const lee = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("🔭 #716 · ya no quedan familias de la #714 en la lista", () => assert.ok(!senales({}).some((s) => s.v714)));
test("🐢 el laboratorio y el investigador ya buscan SOLO trailing, con una variante por idea y la prueba del azar", () => { for (const p of ["caza-lab", "investigador"]) { const y = lee(`.github/workflows/${p}.yml`); assert.ok(!/SOLO_TRAILING:\s*"0"/.test(y)); }
  const l = lee("runner/caza-lab.mjs"), i1 = l.indexOf("variante de una idea ya aprobada"), i2 = l.indexOf("const pa = ganaAlAzar(g, r)"), i3 = l.indexOf("entran++; nOk++; mem.aprobadas.push"); assert.ok(i1 > 0 && i2 > i1 && i3 > i2, "las dos pruebas van ANTES de aprobar"); assert.match(l, /AZAR_MIN = 0\.95/); });
