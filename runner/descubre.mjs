// ============================================================================================
// #716 · 🔭 LEER EL MERCADO E INVENTAR LA FAMILIA (pedido del usuario 22/12: «no puede ser predefinidas… tiene que leer el mercado y ser capaz de inventarlas»)
// Antes el investigador combinaba piezas al azar y luego miraba si ganaban. Aquí es al revés, parte de lo que HIZO el mercado:
//   1) mira miles de momentos de todas las criptos y apunta qué habría pasado entrando ahí, al alza y a la baja, y saliendo por trailing;
//   2) mide cómo estaba el mercado JUSTO ANTES de cada momento con cientos de medidas que se inventa en cada ronda (ninguna escrita a mano);
//   3) busca qué situaciones se repiten antes de los movimientos buenos, en todo tipo de mercado y por separado en alcista, lateral y bajista;
//   4) ESPEJISMO: repite la misma búsqueda con los resultados cambiados de fecha (ahí no puede haber nada que leer) y tira toda regla que no supere a esa suerte;
//   5) la regla que encuentra (1 a 3 condiciones, con los números que ha visto en los datos) ES la familia nueva.
// Solo ve ENTRENAMIENTO [I0, V0) y criptos NO secretas. Lo que sale de aquí no está aprobado: pasa la misma validación, examen oculto y cuarentena que todo.
// ============================================================================================
import * as F from "./formula.mjs";
import { salidaTr, atrDiario, salidaReal, PARIDAD } from "./caza-hl2.mjs";
export const MARGEN = 1.05;   // con 9 espejismos, la suerte supera al mejor 1 de cada 10 veces; el 5 % de margen lo baja más
const BLOQ = 240, COSTE = 2 * 0.00095, QUITA_FIN = 240;   // bloques de 10 días para la fiabilidad (lo de la misma semana es casi la misma apuesta)
const BTC30 = ["cambio", ["s", "btc"], 720];
export const REGIMENES = [
  { id: "todos", txt: "en cualquier mercado", conds: [] },
  { id: "alcista", txt: "con Bitcoin subiendo (30 días)", conds: [["mayor", BTC30, 0.1]] },
  { id: "bajista", txt: "con Bitcoin cayendo (30 días)", conds: [["menor", BTC30, -0.1]] },
  { id: "lateral", txt: "con Bitcoin de lado (30 días)", conds: [["menor", ["abs", BTC30], 0.1]] },
];
// momentos observados: uno al día por cripto, a una hora al azar
export function momentos({ M, U, T, I0, V0 }, rnd) { const u = [], ih = [], reg = [], B = M.BTC && M.BTC.C; for (const j of F.visiblesDe(U)) { const d = M[U[j]]; if (!d) continue; for (let q = I0; q < V0 - QUITA_FIN; q += 24) { const i = q + Math.floor(rnd() * 24); if (!(d.C[i] > 0) || !(atrDiario(d, T, i) > 0)) continue; u.push(j); ih.push(i); const b = B && B[i - 720] > 0 ? B[i] / B[i - 720] - 1 : 0; reg.push(b > 0.1 ? 1 : b < -0.1 ? 2 : 3); } }
  return { N: u.length, u: Int32Array.from(u), i: Int32Array.from(ih), reg: Uint8Array.from(reg) }; }
// lo que habría dejado en cada momento un largo y un corto con ese trailing (costes y financiación incluidos)
export function resultados(O, { M, U, T, V0 }, tr) { const y = [new Float64Array(O.N), new Float64Array(O.N)]; let j0 = -1, PF = null, d = null, nF = 0;
  for (let q = 0; q < O.N; q++) { if (O.u[q] !== j0) { j0 = O.u[q]; d = M[U[j0]]; nF = d.F ? d.F.length : 0; PF = new Float64Array(nF + 1); for (let k = 0; k < nF; k++) PF[k + 1] = PF[k] + (d.F[k] || 0); } const i = O.i[q], fin = Math.min(V0 - 1, i + 720);
    for (const g of [0, 1]) { const dir = g ? -1 : 1, zR = PARIDAD.stop ? salidaReal(d, T, i, dir, tr, null, fin) : null, e = zR ? zR.fin : salidaTr(d, T, i, dir, tr, null, fin), pS = zR ? zR.px : d.C[e]; y[g][q] = pS > 0 ? dir * (pS / d.C[i] - 1) - dir * (PF[Math.min(e + 1, nF)] - PF[Math.min(i + 2, nF)] || 0) - COSTE : 0; } }
  return y.map((v) => { const z = Float64Array.from(v).sort(), hi = z[Math.floor(O.N * 0.995)] || 1, lo = z[Math.floor(O.N * 0.005)] || -1; return Float32Array.from(v, (x) => Math.max(lo, Math.min(hi, x))); }); }   // un solo cohete no puede inventar una familia
// #718 · ⚡ las medidas se calculan solo con lo que se puede mirar (criptos no secretas, hasta el final del entrenamiento): 4 de cada 10 cuentas sobraban
export function ctxCorto({ M, U, T, V0 }, ctx) { const M2 = {}, vis = F.visiblesDe(U).map((j) => U[j]); for (const c of new Set([...vis, "BTC", "ETH"])) if (M[c]) { const d = {}; for (const [k, v] of Object.entries(M[c])) d[k] = ArrayBuffer.isView(v) || Array.isArray(v) ? (v.subarray ? v.subarray(0, V0) : v.slice(0, V0)) : v; M2[c] = d; } return { ...ctx, M: M2, U: vis, n: V0, T: T.slice(0, V0), _pre: new Map() }; }
// medidas de «cómo está el mercado», inventadas en cada ronda (piezas al azar + bloques que ya funcionaron)
// «out» y «vistos» se pueden pasar: el banco de medidas crece durante la ronda en vez de empezar de cero en cada lectura (#718)
export function medidas(O, ctx, rnd, P, { ms = 120e3, max = 500, out = [], vistos = new Set() } = {}) { const fin = Date.now() + ms, col = new Map(ctx.U.map((c, j) => [c, j])), bl = [...(Array.isArray(P && P._medidasIA) ? P._medidasIA : []) /* #717 · 💬 las que proponen las IA, las primeras */, ...(Array.isArray(P && P._bloques) ? P._bloques : [])], P2 = { ...(P || {}), _grafica: 0.35 };
  const quita = (f) => { while (Array.isArray(f) && f[0] === "si") f = f[2]; return f; };
  for (let k = 0; out.length < max && Date.now() < fin && k < max * 12; k++) { const f = k < bl.length ? bl[k] : quita(F.inventaTipado(rnd, P2, rnd() < 0.75)); if (!Array.isArray(f) || F.esSiNo(f) || F.nodos(f) > 8 || !F.sinNiveles(f)) continue; const s = JSON.stringify(f); if (vistos.has(s)) continue; vistos.add(s);
    let V; try { V = F.calcula(f, ctx); } catch (e) { continue; } const x = new Float32Array(O.N); let ok = 0; for (let q = 0; q < O.N; q++) { x[q] = V[O.nom ? col.get(O.nom[O.u[q]]) : O.u[q]][O.i[q]]; if (Number.isFinite(x[q])) ok++; } if (ok < O.N * 0.6) continue;
    const z = x.filter(Number.isFinite).sort(), E = []; for (let q = 1; q < 10; q++) E.push(+z[Math.floor((z.length * q) / 10)].toPrecision(6)); if (E[1] >= E[7]) continue;
    const b = new Uint8Array(O.N); for (let q = 0; q < O.N; q++) { if (!Number.isFinite(x[q])) { b[q] = 255; continue; } let c = 0; while (c < 9 && x[q] > E[c]) c++; b[q] = c; } out.push({ f, E, b }); }
  return out; }
// nota de cada corte posible de una medida dentro de un grupo de momentos: ventaja sobre lo normal de su época, repartida en el tiempo
function cortes(m, S, O, dir, A) { const { nB, bl, ter, base } = A, Y = O.Y[dir], s = new Float64Array(10 * nB), c = new Int32Array(10), r = new Float64Array(30), cx = new Int32Array(30); for (const q of S) { const b = m.b[q]; if (b === 255) continue; s[b * nB + bl[q]] += Y[q] - base[dir][q]; c[b]++; const t = b * 3 + ter[q]; r[t] += Y[q]; cx[t]++; }
  const out = []; for (const [alto, hasta] of [[1, 9], [1, 8], [1, 7], [0, 0], [0, 1], [0, 2]]) { const bs = []; for (let b = 0; b < 10; b++) if (alto ? b >= hasta : b <= hasta) bs.push(b); let n = 0, sm = 0, s2 = 0, tot = 0, peor = Infinity; for (const b of bs) n += c[b]; if (n < A.min) continue;
      for (let k = 0; k < nB; k++) { let z = 0; for (const b of bs) z += s[b * nB + k]; sm += z; s2 += z * z; } for (let t = 0; t < 3; t++) { let a = 0, k = 0; for (const b of bs) { a += r[b * 3 + t]; k += cx[b * 3 + t]; } tot += a; peor = Math.min(peor, k >= A.min / 8 ? a / k : -1); }
      if (!(sm > 0) || !(s2 > 0) || !(tot / n > COSTE) || !(peor > 0)) continue; out.push({ t: sm / Math.sqrt(s2), n, media: tot / n, alto, e: alto ? m.E[hasta - 1] : m.E[hasta], bs }); }
  return out.sort((a, b) => b.t - a.t)[0] || null; }
const nodoDe = (m, c) => [c.alto ? "mayor" : "menor", m.f, c.e], une = (L) => L.reduce((a, b) => (a ? ["y", a, b] : b), null);
const filtra = (S, m, c) => { const ok = new Uint8Array(256); for (const b of c.bs) ok[b] = 1; return S.filter((q) => ok[m.b[q]]); };
export function descubre(D, ctx, { rnd = Math.random, P = {}, ms = 240e3, tr = null, max = 40, maxMedidas = 500, espejismos = 9, banco = null } = {}) { const { V0, I0 } = D, k = tr || F.TRS[Math.floor(rnd() * F.TRS.length)], BC = banco || {}; if (!BC.O) { BC.O = momentos(D, rnd); BC.O.nom = D.U; BC.ctx = ctxCorto(D, ctx); BC.L = []; BC.vistos = new Set(); } const O = { ...BC.O, Y: resultados(BC.O, D, k) }; if (O.N < 1500) return { reglas: [], momentos: O.N, medidas: 0, tr: k };
  const L = medidas(O, BC.ctx, rnd, P, { ms, max: maxMedidas, out: BC.L, vistos: BC.vistos }), nB = Math.ceil((V0 - I0) / BLOQ) + 1, bl = Int32Array.from(O.i, (i) => Math.floor((i - I0) / BLOQ)), ter = Uint8Array.from(O.i, (i) => Math.min(2, Math.floor(((i - I0) / (V0 - I0)) * 3)));
  const busca = (O) => {
  // «lo normal»: la media de su trimestre. Así no se inventa «comprar» solo porque ese trimestre subió todo
  const tri = Int32Array.from(O.i, (i) => Math.floor((i - I0) / 2160)), nT = tri.reduce((a, b) => (b > a ? b : a), 0) + 1, base = [0, 1].map((d) => { const s = new Float64Array(nT), c = new Float64Array(nT); for (let q = 0; q < O.N; q++) { s[tri[q]] += O.Y[d][q]; c[tri[q]]++; } return Float32Array.from(tri, (t) => s[t] / c[t]); });
  const normal = [0, 1].map((d) => O.Y[d].reduce((a, b) => a + b, 0) / O.N), A = { nB, bl, ter, base, min: Math.max(250, Math.floor(O.N * 0.006)) }, todos = Array.from({ length: O.N }, (_, q) => q), R = [];
  const mejores = (S, dir, usa, cuantas) => L.map((m) => (usa.includes(m) ? null : { m, c: cortes(m, S, O, dir, A) })).filter((x) => x && x.c).sort((a, b) => b.c.t - a.c.t).slice(0, cuantas);
  for (let g = 0; g < REGIMENES.length; g++) { const S0 = g ? todos.filter((q) => O.reg[q] === g) : todos; if (S0.length < A.min * 4) continue;
    for (const dir of [0, 1]) for (const a of mejores(S0, dir, [], 8)) { const S1 = filtra(S0, a.m, a.c), pon = (ms2, cs, c, S) => R.push({ g, dir, ms: ms2, cs, t: c.t, n: c.n, media: c.media, S }); pon([a.m], [a.c], a.c, S1);
        for (const b of mejores(S1, dir, [a.m], 4)) { if (!(b.c.t > a.c.t * 1.1)) continue; const S2 = filtra(S1, b.m, b.c); pon([a.m, b.m], [a.c, b.c], b.c, S2); const z = mejores(S2, dir, [a.m, b.m], 1)[0]; if (z && z.c.t > b.c.t * 1.15) pon([a.m, b.m, z.m], [a.c, b.c, z.c], z.c, filtra(S2, z.m, z.c)); } } }
  return { R: R.sort((p, q) => q.t - p.t), normal }; };
  // las mismas fechas para todas las criptos a la vez: así se conserva que se mueven juntas, que es lo que más engaña
  // (siempre a más de 130 días por los dos lados: más cerca, las medidas «sabrían» el resultado porque ya había pasado)
  const gira = (fr) => { const Y = O.Y.map((y) => new Float32Array(y.length)); for (let a = 0; a < O.N; ) { let b = a; while (b < O.N && O.u[b] === O.u[a]) b++; const L1 = b - a, lo = Math.min(130, Math.floor(L1 * 0.35)), sh = lo + Math.floor((L1 - 2 * lo) * fr); for (let q = 0; q < L1; q++) for (const d of [0, 1]) Y[d][a + q] = O.Y[d][a + ((q + sh) % L1)]; a = b; } return { ...O, Y }; };
  const liston = MARGEN * Math.max(0, ...Array.from({ length: espejismos }, (_, e) => { const x = busca(gira((e + rnd()) / espejismos)).R[0]; return x ? x.t : 0; }));
  const { R: R0, normal } = busca(O), R = R0.filter((x) => x.t > liston);
  const reglas = [], usadas = []; for (const x of R) { if (reglas.length >= max) break; const conj = new Set(x.S.map((q) => x.dir + "|" + O.u[q] + "|" + Math.floor(O.i[q] / 72))); if (usadas.some((v) => { let c = 0; for (const z of conj) if (v.has(z)) c++; return c / Math.min(v.size, conj.size) >= 0.5; })) continue;   // familias DISTINTAS de verdad, no variantes
    const conds = [...REGIMENES[x.g].conds, ...x.ms.map((m, j) => nodoDe(m, x.cs[j]))], r = F.valida({ f: une(conds), lado: 1, q: 0, dir: x.dir ? -1 : 1, s: 0, tr: k, u: 0.5 }); if (!r || !F.sinNiveles(r.f)) continue; usadas.push(conj);
    const pc = (v) => (v * 100).toFixed(1).replace(".", ",") + " %"; reglas.push({ r, reg: REGIMENES[x.g].id, t: +x.t.toFixed(2), n: x.n, media: +x.media.toFixed(4), normal: +normal[x.dir].toFixed(4),
      idea: `🔭 Leída en el mercado ${REGIMENES[x.g].txt}: después de esta situación, los ${x.dir ? "CORTOS" : "LARGOS"} con trailing de ${String(k).replace(".", ",")} ATR dejaron de media ${pc(x.media)} (lo normal: ${pc(normal[x.dir])}). La vio ${x.n} veces, repartidas en toda la historia, y con más claridad de la que da la suerte (${x.t.toFixed(1)} frente a ${liston.toFixed(1)}).` }); }
  return { reglas, momentos: O.N, medidas: L.length, tr: k, liston: +liston.toFixed(2), vistas: R0.length }; }
// #725 · 📏 una medición que pide la directora: qué deja de media entrar según lo alta o baja que esté una medida, y si pasa lo mismo en las 3 partes del entrenamiento
export function mide(D, ctx, { f, dir = 1, tr = 3, mercado = "todos" }, banco, rnd = Math.random) { const BC = banco || {}; if (!BC.O) { BC.O = momentos(D, rnd); BC.O.nom = D.U; BC.ctx = ctxCorto(D, ctx); BC.L = []; BC.vistos = new Set(); } const O = BC.O; if (O.N < 300) return null; BC.Yt = BC.Yt || {}; const Y = (BC.Yt[tr] = BC.Yt[tr] || resultados(O, D, tr))[dir > 0 ? 0 : 1], g = Math.max(0, REGIMENES.findIndex((x) => x.id === mercado)), V = F.calcula(f, BC.ctx), col = new Map(BC.ctx.U.map((c, j) => [c, j])), P = [];
  for (let q = 0; q < O.N; q++) { if (g && O.reg[q] !== g) continue; const x = V[col.get(O.nom[O.u[q]])][O.i[q]]; if (Number.isFinite(x)) P.push([x, Y[q], Math.min(2, Math.floor(((O.i[q] - D.I0) / (D.V0 - D.I0)) * 3)), Math.floor(O.i[q] / 168)]); } if (P.length < 250) return { txt: `solo hay ${P.length} momentos así: muy pocos para saber nada` };
  const med = (L) => (L.length ? L.reduce((a, b) => a + b[1], 0) / L.length : 0), todo = med(P), nor = [0, 1, 2].map((k) => med(P.filter((x) => x[2] === k))) /* lo normal de CADA época: si no, una época buena hace buenos a todos los niveles */, pc = (x) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(1).replace(".", ",") + " %", S = P.map((x) => x[0]).sort((a, b) => a - b), c = [0.2, 0.4, 0.6, 0.8].map((q) => S[Math.floor(S.length * q)]);
  let G; if (new Set(S).size <= 2) { const m = S[S.length - 1]; G = [["no se cumple", P.filter((x) => x[0] !== m)], ["se cumple", P.filter((x) => x[0] === m)]]; } else { const n = (x) => { let k = 0; while (k < 4 && x > c[k]) k++; return k; }; G = ["muy bajo", "bajo", "normal", "alto", "muy alto"].map((t, k) => [t, P.filter((x) => n(x[0]) === k)]); }
  const filas = G.filter(([, L]) => L.length > 30).map(([t, L]) => { const T = [0, 1, 2].map((k) => med(L.filter((x) => x[2] === k))); /* #751 · fiabilidad de «es mejor que lo normal»: muchas criptos a la vez cuentan como una sola semana */ const W = new Map(); for (const x of L) W.set(x[3], (W.get(x[3]) || 0) + x[1] - nor[x[2]]); let s = 0, s2 = 0; for (const v of W.values()) { s += v; s2 += v * v; } return { t, n: L.length, m: +(med(L) * 100).toFixed(2), sem: W.size, fia: s2 > 0 ? +(s / Math.sqrt(s2)).toFixed(2) : 0, rep: T.filter((x, k) => x > nor[k]).length, buenas: T.filter((x) => x > 0).length }; });
  return { filas, nor: +(todo * 100).toFixed(2), txt: `${P.length} momentos; lo normal es ${pc(todo)} por operación. ` + filas.map((x) => `${x.t}: ${pc(x.m / 100)} (${x.n} momentos, mejor que lo normal en ${x.rep} de 3 épocas, fiabilidad ${x.fia.toFixed(1).replace(".", ",")})`).join("; ") }; }
