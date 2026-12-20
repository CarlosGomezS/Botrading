// v2.0 · #576 · 2E · 📜 HIPÓTESIS FORMALES (preregistradas): ideas con FUNDAMENTO ECONÓMICO, escritas con parámetros FIJOS antes de probarlas.
// No pasan por la búsqueda (no se eligen entre miles de variantes: por eso no inflan la suerte). Se congelan tal cual para el EXAMEN NUEVO
// (datos posteriores, una sola vez). Su ficha económica está en referencias/hipotesis/. Cambiar una hipótesis = hipótesis NUEVA (otro id).
//   ops = [hora de entrada, cripto, dirección (1 compra / −1 venta), hora de salida]; se mide con la misma cartera, costes y financiación que todo.
export const DIA_H = 24;
const ret = (M, c, a, b) => { const C = M[c] && M[c].C; if (!C || a < 0 || !(C[a] > 0) || !(C[b] > 0)) return null; return C[b] / C[a] - 1; };
const finMedia = (M, c, i, h = 24) => { const F = M[c] && M[c].F; if (!F) return null; let s = 0, n = 0; for (let k = i - h + 1; k <= i; k++) if (Number.isFinite(F[k])) { s += F[k]; n++; } return n >= h / 2 ? s / n : null; };
// una vez al día (00:00 UTC) ordena las criptos con lo que se sabe en ese momento, compra las k primeras y vende las k últimas durante 24 h
function diario({ M, U, T }, puntua, k, mayorCompra) { const o = [], n = T.length;
  for (let i = 340; i < n - 1; i++) { if (new Date(T[i]).getUTCHours() !== 0) continue; const s = U.map((c) => ({ c, s: puntua(c, i) })).filter((x) => x.s != null && Number.isFinite(x.s)).sort((a, b) => a.s - b.s);
    if (s.length < 3 * k || s[0].s === s[s.length - 1].s) continue; const alto = s.slice(-k), bajo = s.slice(0, k), fin = Math.min(i + DIA_H, n - 1);
    for (const x of alto) o.push([i, x.c, mayorCompra ? 1 : -1, fin]); for (const x of bajo) o.push([i, x.c, mayorCompra ? -1 : 1, fin]); }
  return o; }
export const HIPOTESIS = [
  { id: "H1-inercia-2-semanas", nombre: "📜 H1 · Inercia de 2 semanas (compra las 3 que más subieron en 336 h, vende las 3 que menos; 24 h)", plazas: 6, ficha: "referencias/hipotesis/H1-inercia-2-semanas.md",
    ops: (D) => diario(D, (c, i) => ret(D.M, c, i - 336, i), 3, true) },
  { id: "H2-cobrar-financiacion", nombre: "📜 H2 · Cobrar la financiación (vende las 3 con la financiación más alta en 24 h, compra las 3 con la más baja; 24 h)", plazas: 6, ficha: "referencias/hipotesis/H2-cobrar-financiacion.md",
    ops: (D) => diario(D, (c, i) => finMedia(D.M, c, i), 3, false) },
  { id: "H3-tsmom-vol-escalado", nombre: "📜 H3 · TSMOM escalado por volatilidad (largo si ret 14 d > 0,5·vol, corto si < −0,5·vol; 24 h)", plazas: 6, ficha: "referencias/hipotesis/H3-tsmom-vol-escalado.md",
    ops: ({ M, U, T }) => { const o = [], n = T.length;
      for (let i = 340; i < n - 1; i++) { if (new Date(T[i]).getUTCHours() !== 0) continue; const fin = Math.min(i + DIA_H, n - 1);
        for (const c of U) { const C = M[c] && M[c].C; if (!C || !(C[i] > 0) || !(C[i - 336] > 0)) continue;
          let s2 = 0, cnt = 0; for (let k = i - 336 + 24; k <= i; k += 24) if (C[k] > 0 && C[k - 24] > 0) { const lr = Math.log(C[k] / C[k - 24]); s2 += lr * lr; cnt++; }
          if (cnt < 10) continue; const v = Math.sqrt(s2), r = Math.log(C[i] / C[i - 336]);
          if (v > 0 && r > 0.5 * v) o.push([i, c, 1, fin]); else if (v > 0 && r < -0.5 * v) o.push([i, c, -1, fin]); } }
      return o; } },
  { id: "H4-carry-asimetrico-hl", nombre: "📜 H4 · Carry asimétrico Hyperliquid (vende las 2 con funding más alto; solo compra funding bajo si no cae > 5 % en 14 d; 24 h)", plazas: 4, ficha: "referencias/hipotesis/H4-carry-asimetrico-hl.md",
    ops: ({ M, U, T }) => { const o = [], n = T.length;
      for (let i = 340; i < n - 1; i++) { if (new Date(T[i]).getUTCHours() !== 0) continue;
        const s = U.map((c) => ({ c, f: finMedia(M, c, i, 24), r14: ret(M, c, i - 336, i) })).filter((x) => x.f != null && Number.isFinite(x.f)).sort((a, b) => a.f - b.f);
        if (s.length < 4 || s[0].f === s[s.length - 1].f) continue; const fin = Math.min(i + DIA_H, n - 1), k = 2;
        for (const x of s.slice(-k)) o.push([i, x.c, -1, fin]);
        for (const x of s.slice(0, k)) if (x.r14 == null || x.r14 > -0.05) o.push([i, x.c, 1, fin]); }
      return o; } } ];
export const porId = (id) => HIPOTESIS.find((h) => h.id === id) || null;
// la definición congelada (g) de una hipótesis: solo su id (los parámetros están en el código, y la huella del código va en el congelado)
export const gDe = (h) => ({ hip: h.id });
export const huellaFuente = (h) => [String(h.ops), String(diario), String(ret), String(finMedia), h.plazas, h.nombre].join("¦");
// v2.0 · #576 · 💸 COSTES CON ÓRDENES LIMITADAS (maker): comisión 0,015 % (Hyperliquid, nivel base) + 0,01 % de margen por «selección adversa»
//   (cuando una orden limitada se llena, a menudo es porque el precio va en tu contra), frente a 0,045 % + 0,05 % de deslizamiento a mercado.
//   Multiplicador sobre el coste actual de la cartera (0,095 % por lado). Solo para MEDIR: el bot real sigue entrando a mercado.
export const CM_MAKER = (0.00015 + 0.0001) / (0.00045 + 0.0005);
