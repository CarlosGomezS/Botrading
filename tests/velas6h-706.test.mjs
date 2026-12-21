import { test } from "node:test";
import assert from "node:assert/strict";
import { senales } from "../runner/caza-hl2.mjs";
// La misma historia empezada 0..23 h más tarde tiene que dar las MISMAS señales a las mismas horas (laboratorio y bot real arrancan a horas distintas)
const n = 24 * 90, T0 = Date.UTC(2026, 0, 1), H = 3600e3, T = Array.from({ length: n }, (_, i) => T0 + i * H);
const C = Float64Array.from({ length: n }, (_, i) => 100 * Math.exp(0.15 * Math.sin(i / 130) + 0.02 * Math.sin(i / 9))), F = new Float64Array(n).fill(0.00002), V = new Float64Array(n).fill(1000);
const corta = (k) => { const c = C.slice(k); return { C: c, O: c, Hi: c.map((x) => x * 1.003), Lo: c.map((x) => x * 0.997), F: F.slice(k), V: V.slice(k) }; };
test("#706 · tendencia adaptativa de 6 h: no depende de la hora a la que empieza la serie", () => {
  for (const s of senales({}).filter((x) => x.fam === "Tendencia adaptativa (velas de 6 h)")) {
    const a = s.fn(corta(0), T); let tot = 0;
    for (let i = 0; i < n; i++) if (a[i]) { tot++; assert.equal(new Date(T[i]).getUTCHours() % 6, 5, "solo en cierres 05, 11, 17 y 23 UTC"); }
    assert.ok(tot > 5, "da señales: " + tot);
    for (let k = 1; k < 24; k++) { const b = s.fn(corta(k), T.slice(k)); for (let i = 200; i < n; i++) assert.equal(b[i - k], a[i], `arranque +${k} h, hora ${i}`); }
  }
});
