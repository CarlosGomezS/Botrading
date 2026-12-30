// v366 · 🤖 AYUDANTE IA DEL LABORATORIO (Google Gemini, plan gratuito)
// Cada 3 h (v409) lee lo que ha aprendido cada laboratorio y le pide a la IA IDEAS NUEVAS:
//   · cripto: «recetas» en un formato cerrado (indicadores + comparaciones + umbrales), ver ia-receta.mjs
//   · ETF/acciones: «genes» del laboratorio con los valores permitidos de siempre
// Todo se comprueba aquí y otra vez en el laboratorio; lo que no cumple el formato se descarta. La IA NO cambia el examen, la memoria,
// los pesos ni el código: sus ideas son unas candidatas más (como mucho ~15 % de cada ronda) y tienen que aprobar como todas.
// Sin clave (secreto GEMINI_KEY) o si la IA falla, no pasa nada: los laboratorios siguen exactamente igual.
import { ramaExiste } from "./rama-viva.mjs";   /* #747 */
import { execSync } from "node:child_process";
import { writeFileSync, readFileSync, rmSync, mkdirSync } from "node:fs";
import path from "node:path";
import { validaReceta, horaEstrecha, INDICADORES, OPS, SALIDAS, STOPS, describe } from "./ia-receta.mjs";
import { leeFuentes, LEE_INTERNET } from "./fuentes-ideas.mjs";
import { lectura } from "./ia-mercado.mjs";
import { pideLado } from "./autopsia.mjs";   /* #795 */
const env = (k) => (process.env[k] || "").trim(), REPO = env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading", TOKEN = env("GITHUB_TOKEN"), KEY = env("GEMINI_KEY");
const RAMA = "ia-lab", sh = (c) => execSync(c, { stdio: "pipe", encoding: "utf8", maxBuffer: 1 << 28 });
export async function rawSeguro(rama, f, F = (...a) => globalThis.fetch(...a)) { let motivo = "";
  for (let i = 0; i < 3; i++) { try { const r = await F(`https://raw.githubusercontent.com/${REPO}/${rama}/${f}?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) });
      if (r.status === 404) { if ((await ramaExiste(rama, { f: F, repo: REPO, token: TOKEN })) === false) return { ok: true, j: null }; throw new Error("404 falso"); }   /* #747 */ if (r.ok) return { ok: true, j: await r.json() }; motivo = "HTTP " + r.status; } catch (e) { motivo = String((e && e.name) || "error"); }
    await new Promise((z) => setTimeout(z, 3000 * (i + 1))); }
  return { ok: false, motivo }; }
const raw = async (rama, f) => { try { const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${rama}/${f}?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) }); if (r.ok) return await r.json(); } catch (e) {} return null; };
const log = (...a) => console.log("🤖 IA ·", ...a);

// ---------- Gemini ----------
async function modelos() {
  if (env("GEMINI_MODEL")) return [env("GEMINI_MODEL")];
  try { const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": KEY }, signal: AbortSignal.timeout(20000) }); const j = await r.json();
    const ms = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace(/^models\//, "")).filter((n) => /gemini/i.test(n) && /flash|pro/i.test(n) && !/image|tts|audio|live|embed|vision|thinking-exp|computer|robotics|nano|banana/i.test(n));
    const ver = (n) => +((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0), lite = (n) => (/lite/.test(n) ? 1 : 0), pre = (n) => (/preview|exp/.test(n) ? 1 : 0);
    const pro = (n) => (/pro/.test(n) ? 0 : 1);   /* v409 · primero el modelo más listo («pro»); si el plan gratis no lo deja, el «flash» */
    ms.sort((a, b) => pro(a) - pro(b) || lite(a) - lite(b) || ver(b) - ver(a) || pre(a) - pre(b)); if (ms.length) return [...ms.filter((n) => /pro/.test(n)).slice(0, 2), ...ms.filter((n) => !/pro/.test(n)).slice(0, 4)];
  } catch (e) {}
  return ["gemini-2.5-flash", "gemini-2.0-flash"];
}
const T0 = Date.now(), QUEDA = () => 21 * 60e3 - (Date.now() - T0);   /* v1.0 · algo más de tiempo para la lectura del mercado */   // como mucho ~11 min en total: siempre da tiempo a guardar
async function geminiSolo(prompt, MS) {
  let ultimo = "";
  for (const m of MS) for (let t = 0; t < 2; t++) { if (QUEDA() < 90e3) throw new Error("sin tiempo · " + ultimo);
    try { const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY }, signal: AbortSignal.timeout(Math.max(30000, Math.min(150000, QUEDA() - 60000))),
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 1.0 } }) });
      if (r.status === 429 || r.status >= 500) { ultimo = m + " HTTP " + r.status; log(`${m}: ocupado (HTTP ${r.status}), reintento`); await new Promise((z) => setTimeout(z, 8000)); continue; }
      if (!r.ok) { ultimo = m + " HTTP " + r.status; log(`${m}: no disponible con esta clave (HTTP ${r.status}), pruebo otro`); break; }
      const j = await r.json(), txt = (((j.candidates || [])[0] || {}).content || {}).parts?.map((p) => p.text || "").join("") || "";
      return { modelo: m, json: JSON.parse(txt.replace(/^```(json)?|```$/g, "").trim()) };
    } catch (e) { ultimo = m + " " + String(e.message).slice(0, 60); }
  }
  throw new Error(ultimo || "sin respuesta");
}

// ---------- v1.0 · lista de recetas: las nuevas primero, sin repetir; las que el laboratorio ha APROBADO o tiene «casi» NUNCA se caen
//   de la lista (el bot real busca aquí la receta de su método: si se cayera, no sabría construirla)
export const LIM_RECETAS = 200;
export function fusiona(nuevas, viejas, cl) {
  // #621 · si la IA vuelve a proponer una receta que ya existía (mismo id), se queda la de antes tal cual (nombre e idea incluidos): un examen
  //   congelado guarda su huella y, si cambiaba el nombre, se daba por «no reproducible» y se perdían hasta 90 días de espera
  const vj = new Map((viejas || []).filter((r) => r && r.id).map((r) => [r.id, r]));
  const todas = [...(nuevas || []).map((r) => (r && r.id && vj.has(r.id) ? vj.get(r.id) : r)), ...(viejas || [])].filter((r, i, A) => r && r.id && A.findIndex((z) => z.id === r.id) === i);
  // v1.0 · G4-2.3 · sin el estado del laboratorio (descarga fallida) no se sabe cuáles están en uso: no se recorta NINGUNA (podría ser la que opera con dinero real)
  if (!cl) return todas;
  const usadas = idsDe([cl.aprobadas, cl.esperaNota, cl.casi, cl.podio, cl.podioTr, cl.mejoresCasi, cl.retirados, cl.liga, cl.trio && cl.trio.met]), fija = (r) => usadas.has(r.id);   /* #748 · identificador exacto, y también el podio de trailing */
  const fijas = todas.filter(fija), resto = todas.filter((r) => !fija(r));
  return [...resto.slice(0, Math.max(0, LIM_RECETAS - fijas.length)), ...fijas];
}
// v1.0 · de dónde salen las recetas y cómo les va (para TI, en la app; a la IA no se le enseña: el aprobado usa los 90 días ocultos)
const idsDe = (x) => new Set((JSON.stringify(x || []).match(/"ia[_-][\w-]+"/g) || []).map((s) => s.slice(1, -1)));
export function porOrigen(recetas, cl) {
  const o = {}, res = (cl && cl.ia) || {}, apr = idsDe((cl && cl.aprobadas) || []);
  for (const r of recetas || []) { const k = r.via || "ia"; const z = (o[k] = o[k] || { recetas: 0, probadas: 0, casi: 0, aprobadas: 0 }), x = res[r.id] || {}; z.recetas++; z.probadas += +x.n || 0; z.casi += x.casi ? 1 : 0; z.aprobadas += apr.has(r.id) ? 1 : 0; }
  for (const z of Object.values(o)) z.aprueba_pct = z.probadas ? +((100 * z.aprobadas) / z.probadas).toFixed(3) : null;
  return o;
}
// v1.0 · 📈 la IA estudia el mercado en NÚMEROS («datos») o en GRÁFICAS («graficas», solo Gemini, que ve imágenes) y propone recetas
async function geminiImg(prompt, imgs, MS) {
  let ultimo = ""; for (const m of MS) for (let t = 0; t < 2; t++) { if (QUEDA() < 90e3) throw new Error("sin tiempo · " + ultimo);
    try { const parts = [{ text: prompt }, ...imgs.flatMap((im, i) => [{ text: `Imagen ${i + 1}: ${im.coin}` }, { inlineData: { mimeType: "image/png", data: im.png.toString("base64") } }])];
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY }, signal: AbortSignal.timeout(Math.max(30000, Math.min(150000, QUEDA() - 60000))),
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", temperature: 1.0 } }) });
      if (r.status === 429 || r.status >= 500) { ultimo = m + " HTTP " + r.status; await new Promise((z) => setTimeout(z, 8000)); continue; }
      if (!r.ok) { ultimo = m + " HTTP " + r.status; break; }
      const j = await r.json(), txt = (((j.candidates || [])[0] || {}).content || {}).parts?.map((p) => p.text || "").join("") || "";
      return { modelo: m, json: JSON.parse(txt.replace(/^```(json)?|```$/g, "").trim()) };
    } catch (e) { ultimo = m + " " + String(e.message).slice(0, 60); } }
  throw new Error(ultimo || "sin respuesta");
}
async function criptoMercado(MS, modo, L, FN, lado = "") {
  const N = 8, base = `Eres un investigador cuantitativo. Diseña ${N} estrategias NUEVAS de trading para futuros perpetuos de criptomonedas en Hyperliquid (velas de 1 hora, largos y cortos).
Costes reales por operación: 0,045 % de comisión + 0,05 % de deslizamiento, más la financiación horaria. El examen es muy duro (gana en toda la historia, en los últimos 6 meses y en el 60 % de 16 tramos al azar; factor de beneficio ≥ 1,15; caída < 30 %) y después hay 21 días de cuarentena en vivo.
${modo === "graficas" ? `ESTUDIA LAS GRÁFICAS adjuntas (una por cripto, hasta el ${L.hasta.slice(0, 10)}). Arriba: 1 año en velas diarias (línea azul oscuro = precio, naranja = media de 50 días, morada = media de 200; barras = volumen, verde si subió ese día y roja si bajó). Abajo: los últimos 2 meses en velas de 4 h (naranja = media de 20). Fíjate en tendencias, rangos, rupturas, giros, cómo se comporta el volumen y qué tienen en común las criptos, y tradúcelo a reglas.`
  : `ESTUDIA ESTOS DATOS del mercado (calculados con el precio hasta el ${L.hasta.slice(0, 10)}), cripto a cripto: ${JSON.stringify(L.criptos)}
Significado: ret_Xd = lo que ha hecho en X días (%); tendencia según las medias de 50 y 200 días; volatilidad_relativa > 1 = más movida de lo normal; autocorrelacion_4h > 0 = las subidas tienden a seguir, < 0 = tiende a darse la vuelta; rupturas = qué pasó de media en las 24 h siguientes a romper el máximo o mínimo de 20 velas de 4 h (aciertos = % de veces que siguió); rsi4h_bajo_30_rebote = qué pasó tras un RSI < 30; franja_utc y dia_semana = rentabilidad media de cada franja horaria y día.`}
Busca lo que se repite de verdad (no casualidades de una sola cripto) y conviértelo en reglas: por ejemplo, si las rupturas se dan la vuelta, apuesta en contra; si unas horas son mejores, filtra por hora; si va con BTC, usa btc_ret o rel_btc.${lado ? "\n" + lado : ""}`;
  const P = `${base}
FORMATO OBLIGATORIO. Responde SOLO un JSON: {"recetas":[ ... ${N} recetas ... ]}. Cada receta:
{"nombre": "corto, en castellano", "idea": "qué has visto en ${modo === "graficas" ? "las gráficas" : "los datos"} y por qué debería funcionar (1 frase, castellano)", "largo": [condiciones], "corto": [condiciones], "salida_h": una de ${JSON.stringify(SALIDAS)} (OBLIGATORIO ponerla, pero NO se usa: el laboratorio cierra SIEMPRE por trailing de 2 a 4 ATR diarios, máximo 30 días; piensa ENTRADAS de las que nacen movimientos largos, al alza y a la baja), "stop": uno de ${JSON.stringify(STOPS)}, "filtro": uno de ${JSON.stringify(FN)}}
"largo" = condiciones que TODAS deben cumplirse para comprar (0 a 4); "corto" = para vender en corto (0 a 4). Al menos una de las dos con condiciones.
Condición: {"a": EXPR, "op": uno de ${JSON.stringify(OPS)}, "b": EXPR o número, "x": multiplicador opcional de b entre 0.5 y 2}
EXPR: {"ind": nombre, "n": entero 2-500 si lo pide, "k": 0.5-5 si lo pide}. Indicadores: ${JSON.stringify(INDICADORES)}. Parámetros: ema/sma/rsi/atr_pct/maximo/minimo/ret/vol_rel/zscore/financiacion/btc_ret/rel_btc llevan n; bb_sup/bb_inf llevan n y k; precio y hora no llevan nada. La hora solo puede acotar tramos de 6 h o más (nada de «solo a las 12»).
Ejemplo: {"nombre":"Ruptura con BTC a favor","idea":"…","largo":[{"a":{"ind":"precio"},"op":">","b":{"ind":"maximo","n":48}},{"a":{"ind":"btc_ret","n":24},"op":">","b":0}],"corto":[],"salida_h":8,"stop":0.03,"filtro":"sin filtro"}
Que las ${N} sean MUY distintas entre sí.`;
  const { modelo, json } = modo === "graficas" ? await geminiImg(P, L.imagenes, MS.filter((m) => /gemini/i.test(m))) : await gemini(P, MS);
  const nuevas = ((json && json.recetas) || []).map((r) => validaReceta(r, FN)).filter(Boolean).filter((r) => !horaEstrecha(r)).map((r) => ({ ...r, via: modo, t: new Date().toISOString(), modelo }));
  log(`cripto · ${modo === "graficas" ? "📈 gráficas" : "🔢 datos del mercado"}: la IA (${modelo}) propone ${((json && json.recetas) || []).length} recetas · válidas ${nuevas.length}`); for (const r of nuevas) log(`  · ${r.nombre}: ${describe(r)}`);
  return nuevas;
}

// ---------- cripto ----------
// v467 · 🔒 LISTA BLANCA de lo que la IA ve de cada receta suya: solo datos anteriores a los 90 días ocultos
export const soloIS = (z) => ({ n: z.n, nota: z.nota, casi: z.casi ? 1 : 0, antes_del_examen: z.mejor ? z.mejor.antes_del_examen : null, pf: z.mejor ? z.mejor.pf : null });
async function cripto(MS, prev) {
  const cl = await raw("caza-lab", "caza-lab.json"); const { FILTROS } = await import("./caza-hl2.mjs"), FN = Object.keys(FILTROS);
  const resIA = (cl && cl.ia) || {}, mias = (prev && prev.recetas) || [];
  /* v1.0 · #527 · 📥 lo que el usuario enseña en el chat «Enseña al laboratorio» (solo ideas y conocimiento, nunca sus mensajes) */
  const dAp = await (await import("./privado-pub.mjs")).desprivatiza(await raw("aportes", "aportes-lab.json"), [process.env.REAL_VIEW_PASS, process.env.REAL_VIEW_PASS_OLD]), ap = dAp.ok ? dAp.obj : null /* #748 */,   /* #596 */ apTxt = ap ? JSON.stringify({ notas_sin_verificar: (ap.saber || []).slice(0, 15).map((x) => String(x.txt).slice(0, 250)), ideas: (ap.ideas || []).slice(0, 12).map((x) => ({ titulo: x.titulo, idea: String(x.idea).slice(0, 250) })) }) : "";
  // v467 · 🔒 LISTA BLANCA: a la IA solo le llega lo calculado ANTES de los 90 días ocultos (veces probada, nota de búsqueda y si quedó entre las «casi»)
  const fb = mias.map((r) => ({ r, s: resIA[r.id] ? soloIS(resIA[r.id]) : null })).filter((x) => x.s && x.s.n);
  const mejores = fb.slice().sort((a, b) => (b.s.nota || 0) - (a.s.nota || 0)).slice(0, 8), peores = fb.slice().sort((a, b) => (a.s.nota || 0) - (b.s.nota || 0)).slice(0, 5);
  const P = `Eres un investigador cuantitativo. Diseña estrategias NUEVAS de trading intradía para futuros perpetuos de criptomonedas en Hyperliquid (velas de 1 hora, 20 criptos líquidas, 18 meses de datos).
Costes reales por operación: 0,045 % de comisión + 0,05 % de deslizamiento, más la financiación horaria. Se pueden abrir largos y cortos. Objetivo: 4-10 operaciones al día en total y ganar DE FORMA ROBUSTA.
El examen es muy duro: tiene que ganar en la historia completa hasta hoy, en los últimos 6 meses y en al menos el 60 % de 16 tramos al azar; factor de beneficio ≥ 1,15; caída < 30 %.
Hasta ahora casi nada aprueba: las señales clásicas solas (RSI, Bollinger, Donchian, cruces, MACD, VWAP, volumen, sesiones, Supertrend, arbitraje contra BTC, financiación) pierden con estos costes. Hace falta creatividad: combinar contexto (régimen, BTC, financiación, volatilidad, hora) con el disparo, evitar operar en ruido, buscar asimetrías.
${pideLado(cl && cl.ladosN)}

Familias con más peso aprendido (más alto = se ha acercado más): ${JSON.stringify((cl && cl.pesosVista) || {})}
Las que más se han acercado (solo con datos ANTERIORES a los 90 días que se reservan para el examen): ${JSON.stringify(((cl && cl.mejoresCasi) || []).slice().sort((a, b) => ((b.is && +b.is.ret) || 0) - ((a.is && +a.is.ret) || 0)).slice(0, 5).map((x) => ({ n: x.n, antes_del_examen: x.is ? +(x.is.ret * 100).toFixed(1) : null, pf: x.is ? +(+x.is.pf).toFixed(2) : null })))}
${apTxt ? `LO QUE TE HA ENSEÑADO EL USUARIO (de estudios, webs, vídeos y capturas que ha leído para ti; conviértelo en recetas o en familias NUEVAS cuando encaje). OJO: las «notas_sin_verificar» las resumió otra IA y NO están comprobadas con datos; tómalas como pistas, nunca como hechos: ${apTxt}
` : ""}Ideas recientes leídas (títulos): ${JSON.stringify(((cl && cl.ideas) || []).slice(0, 15).map((x) => x.tit))}
${mejores.length ? `TUS recetas anteriores que MEJOR fueron (mejóralas o combínalas): ${JSON.stringify(mejores.map((x) => ({ nombre: x.r.nombre, regla: describe(x.r), resultado: x.s })))}` : ""}
${peores.length ? `TUS recetas anteriores que PEOR fueron (no repitas esa idea): ${JSON.stringify(peores.map((x) => ({ nombre: x.r.nombre, regla: describe(x.r), resultado: x.s })))}` : ""}

TU CUADERNO DE LECCIONES (lo que has aprendido en rondas anteriores; respétalo): ${JSON.stringify((prev && prev.lecciones) || [])}
TU MEMORIA LARGA (lecciones de todas tus rondas anteriores, de la más reciente a la más antigua; úsala para no repetir errores y para construir sobre lo que ya funcionó): ${JSON.stringify(((globalThis.__MEM || {}).cripto || []).slice(0, 80).map((x) => x.l))}

FORMATO OBLIGATORIO. Responde SOLO un JSON: {"lecciones":[hasta 20 lecciones breves en castellano: tu cuaderno ACTUALIZADO con lo que confirman los resultados de arriba; conserva las que sigan valiendo, corrige las que los datos desmientan y añade las nuevas], "recetas":[ ... 15 recetas ... ]}. Cada receta:
{"nombre": "corto, en castellano", "idea": "por qué debería funcionar (1 frase, castellano)", "largo": [condiciones], "corto": [condiciones], "salida_h": una de ${JSON.stringify(SALIDAS)} (OBLIGATORIO ponerla, pero NO se usa: el laboratorio cierra SIEMPRE por trailing de 2 a 4 ATR diarios, máximo 30 días; piensa ENTRADAS de las que nacen movimientos largos, al alza y a la baja), "stop": uno de ${JSON.stringify(STOPS)}, "filtro": uno de ${JSON.stringify(FN)}}
"largo" = condiciones que TODAS deben cumplirse para comprar (0 a 4); "corto" = para vender en corto (0 a 4). Al menos una de las dos con condiciones.
Condición: {"a": EXPR, "op": uno de ${JSON.stringify(OPS)}, "b": EXPR o número, "x": multiplicador opcional de b entre 0.5 y 2}
EXPR: {"ind": nombre, "n": entero 2-500 si lo pide, "k": 0.5-5 si lo pide}. Indicadores: ${JSON.stringify(INDICADORES)}. Parámetros: ema/sma/rsi/atr_pct/maximo/minimo/ret/vol_rel/zscore/financiacion/btc_ret/rel_btc llevan n; bb_sup/bb_inf llevan n y k; precio y hora no llevan nada. La hora solo puede acotar tramos de 6 h o más (nada de «solo a las 12»).
Ejemplo: {"nombre":"Ruptura con BTC a favor","idea":"…","largo":[{"a":{"ind":"precio"},"op":">","b":{"ind":"maximo","n":48}},{"a":{"ind":"btc_ret","n":24},"op":">","b":0}],"corto":[],"salida_h":8,"stop":0.03,"filtro":"sin filtro"}
${(globalThis.__WEB || []).length ? `IDEAS RECIENTES DE INTERNET (estudios y blogs de trading; inspírate en las que encajen con ESTE módulo y tradúcelas a las piezas permitidas): ${JSON.stringify((globalThis.__WEB || []).slice(0, 40))}` : ""}
Que las 15 sean MUY distintas entre sí y distintas de lo ya probado: 5 MEJORAS de las mejores que ya hay (cambia 1-2 condiciones con una razón clara), 6 ideas NUEVAS tuyas y 4 inspiradas en las ideas de internet. Busca recetas MUY buenas: que ganen en casi todos los tramos con caídas pequeñas.`;
  const { modelo, json } = await gemini(P, MS);
  const nuevas = ((json && json.recetas) || []).map((r) => validaReceta(r, FN)).filter(Boolean).filter((r) => !horaEstrecha(r));
  const todas = fusiona(nuevas.map((r) => ({ ...r, t: new Date().toISOString(), modelo })), mias, cl);
  log(`cripto: la IA (${modelo}) propone ${((json && json.recetas) || []).length} recetas · válidas ${nuevas.length}`); for (const r of nuevas.slice(0, 15)) log(`  · ${r.nombre}: ${describe(r)}`);
  const lec = Array.isArray(json && json.lecciones) ? json.lecciones.map((x) => String(x).replace(/[<>`]/g, "").slice(0, 220)).filter(Boolean).slice(0, 20) : null;
  if (lec && lec.length) { log("cripto · cuaderno de lecciones:"); for (const x of lec) log("  📓 " + x); }
  return { recetas: todas, nuevas: nuevas.length, modelo, lecciones: lec && lec.length ? lec : (prev && prev.lecciones) || [] };
}

// ---------- ETF / acciones ----------
function valoresETF() {
  const s = readFileSync(path.join(process.cwd(), "index.html"), "utf8"), ex = (re) => (s.match(re) || [])[1];
  const LABUtxt = ex(/const LABU=(\{[\s\S]*?\});\s*\n/) || "", ukeys = [...LABUtxt.matchAll(/(?:^\{|,|\*\/)\s*([a-z0-9]+):\{n:"([^"]+)"/g)].map((m) => [m[1], m[2]]);
  const LB = JSON.parse(ex(/const LABLB=(\[\[[^;]*?\]\]),/) || "[]"), Vtxt = ex(/const LABV=(\{[^;]*?\});/) || "{}", PN = ex(/const LABPN=(\{[^;]*?\});/) || "{}";
  const V = Function("LABU", "LABLB", "return " + Vtxt)(Object.fromEntries(ukeys.map(([k]) => [k, 1])), LB), N = Function("return " + PN)();
  return { V, N, U: Object.fromEntries(ukeys), LB };
}
// v1.0 · G4-2.3 · a la IA de las Tortugas solo se le cuenta el PRIMER año (el de aprender). El 2.º año y los últimos 6 meses son el examen:
//   si la IA los viera, diseñaría reglas a medida del examen (antes recibía «aprueba», la ganancia de 2 años, los 4 semestres y los tramos).
export const soloIStort = (r) => ({ regla: r.P, semestres_1er_ano: Array.isArray(r.semestres) ? r.semestres.slice(0, 2) : null, mejores_madres: (r.pob || []).slice(0, 3).map((q) => (q && q.P ? q.P : q)) });
export const soloISetf = (x) => ({ gen: x.g, rentab_antes_del_examen: x.ais != null ? +(x.ais * 100).toFixed(1) : null, gana_al_sp500_antes_del_examen: x.okis == null ? null : !!x.okis });
async function etf(MS, prev) {
  const VV = valoresETF(); if (!VV.V.u || !VV.V.u.length) throw new Error("no se pudieron leer los valores del laboratorio");
  let top = [], res = [];
  try { const st = (await raw("data", "vista.json")) || (await raw("data", "state.json")); let S = null; try { const rw = st.idb["bot-trading-pro-state-v19"].stores.kv.rows.find((r) => r[0] === "S")[1]; S = typeof rw === "string" ? JSON.parse(rw) : rw; } catch (e) {} if (!S || !S.lab) S = JSON.parse(st.ls.pb19); const L = S.lab || {}, an = S.labAn || {}, TV = (S.btm && S.btm.tr && S.btm.tr.v) || {};
    const ks = (L.top3 || []).map((x) => x.k).concat(Object.keys(L.pop || {})).filter((k, i, A) => A.indexOf(k) === i);
    // v468 · 🔒 la IA de ETF tampoco ve nada del examen oculto: ni la liga ni el podio (están elegidos con él), ni si sus ideas aprobaron;
    //   solo cómo le fue a cada idea suya ANTES de los 2 años ocultos (rentabilidad y si le ganó al S&P 500 en esa parte)
    void ks; void an; void TV; top = [];
    res = Object.values(L.iaRes || {}).filter((x) => x.ais !== undefined).map(soloISetf);
  } catch (e) { log("ETF: no se pudo leer el estado del laboratorio (" + String(e.message).slice(0, 60) + ")"); }
  const P = `Eres un gestor cuantitativo de primer nivel. Diseña estrategias de rotación mensual/trimestral para una cartera real en Trading 212 (Europa), usando SOLO las piezas de este laboratorio, en TRES CATEGORÍAS que compiten cada una en su propio podio:
· 📊 ETF: grupos u que solo tienen ETF (todos menos los de las dos categorías siguientes).
· 🔀 MIXTOS (ETF + acciones): u = "mixb" o "mixt".
· 🏢 ACCIONES: u = "accb", "acct" o "accd" (empresas que ya eran grandes en el año 2000).
Examen: 300 tramos al azar de 3 a 7 años desde el año 2000 (la mitad acaban hoy); tiene que ganarle al S&P 500 en ≥ 60 % de los tramos, no ir mal en los últimos 18 meses, y se ordena por la rentabilidad típica en esos tramos (empate: menos caída).
Piezas del «gen» (qué significa cada una): ${JSON.stringify(VV.N)}
Valores permitidos (USA SOLO ESTOS): ${JSON.stringify(VV.V)}
Grupos de ETF (u): ${JSON.stringify(VV.U)}
Plazos de fuerza (l = índice): ${JSON.stringify(VV.LB.map((x, i) => [i, x.join("/") + " días"]))}
${top.length ? `Los mejores del laboratorio ahora mismo: ${JSON.stringify(top)}
` : ""}${res.length ? `RESULTADOS de tus ideas anteriores (solo la parte ANTERIOR a los 2 años que se reservan para el examen; aprende de ellos): ${JSON.stringify(res.slice(-25))}` : ""}
${prev && prev.genes && prev.genes.length ? `Tus propuestas anteriores (no las repitas): ${JSON.stringify(prev.genes.slice(0, 16).map((x) => x.g))}` : ""}
TU CUADERNO DE LECCIONES (de rondas anteriores; respétalo): ${JSON.stringify((prev && prev.lecciones) || [])}
TU MEMORIA LARGA (lecciones de todas tus rondas anteriores, de la más reciente a la más antigua; úsala para no repetir errores y para construir sobre lo que ya funcionó): ${JSON.stringify(((globalThis.__MEM || {}).etf || []).slice(0, 80).map((x) => x.l))}
${(globalThis.__WEB || []).length ? `IDEAS RECIENTES DE INTERNET (estudios y blogs de trading; inspírate en las que encajen con ESTE módulo y tradúcelas a las piezas permitidas): ${JSON.stringify((globalThis.__WEB || []).slice(0, 40))}` : ""}
Responde SOLO un JSON: {"lecciones":[hasta 20 lecciones breves en castellano: tu cuaderno ACTUALIZADO según lo que muestran los mejores métodos y tus propuestas anteriores], "genes":[{"g": {pieza: valor, ...}, "idea": "por qué (1 frase, castellano)", "tipo": "mejora" | "nueva" | "internet"} ... 15 genes ...]}.
Reparto OBLIGATORIO: 5 de ETF, 5 MIXTOS y 5 de ACCIONES. En cada categoría: 2 MEJORAS de los mejores que ya hay (cambia 1-2 piezas con una razón clara), 2 ideas NUEVAS tuyas y 1 inspirada en las ideas de internet. Cada g debe traer las piezas u, l, s, t, f, i, a, r, p (y las demás si quieres). Que sean muy distintos entre sí: grupos, estilos (z), regímenes (rg) y refugios distintos. Busca métodos MUY buenos: que ganen al S&P 500 en casi todos los tramos y con caídas pequeñas.`;
  const { modelo, json } = await gemini(P, MS);
  const ok = (g) => { if (!g || typeof g !== "object") return null; const o = {}; for (const [k, v] of Object.entries(g)) { if (!VV.V[k]) return null; if (!VV.V[k].some((z) => z === v)) return null; o[k] = v; } for (const k of ["u", "l", "t"]) if (o[k] == null) return null; return o; };
  const nuevos = ((json && json.genes) || []).map((x) => ({ g: ok(x && x.g), idea: String((x && x.idea) || "").replace(/[<>`]/g, "").slice(0, 200), tipo: ["mejora", "nueva", "internet"].includes(x && x.tipo) ? x.tipo : undefined, ia: x && x._ia })).filter((x) => x.g);
  const todos = [...nuevos.map((x) => ({ ...x, t: new Date().toISOString(), modelo })), ...((prev && prev.genes) || [])].filter((x, i, A) => A.findIndex((z) => JSON.stringify(z.g) === JSON.stringify(x.g)) === i).slice(0, 80);
  log(`ETF: la IA (${modelo}) propone ${((json && json.genes) || []).length} genes · válidos ${nuevos.length}`); for (const x of nuevos) log(`  · ${JSON.stringify(x.g)} — ${x.idea}`);
  const lec = Array.isArray(json && json.lecciones) ? json.lecciones.map((x) => String(x).replace(/[<>`]/g, "").slice(0, 220)).filter(Boolean).slice(0, 20) : null;
  if (lec && lec.length) { log("ETF · cuaderno de lecciones:"); for (const x of lec) log("  📓 " + x); }
  return { genes: todos, nuevos: nuevos.length, modelo, lecciones: lec && lec.length ? lec : (prev && prev.lecciones) || [] };
}

// v414 · 🔁 si Gemini no deja (clave sin cuota, pide pago, caída…), la misma pregunta va a Groq u OpenRouter (gratis), si hay clave
const GROQ = env("GROQ_KEY"), OR = env("OPENROUTER_KEY");
async function compat(url, key, modelos, prompt, extra = {}) { let ultimo = "", reint = 0;
  for (const m of modelos) { if (QUEDA() < 90e3) break;
    try { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, ...extra }, signal: AbortSignal.timeout(Math.max(30000, Math.min(120000, QUEDA() - 60000))),
        body: JSON.stringify({ model: m, messages: [{ role: "system", content: "Responde SOLO con un objeto JSON válido, sin texto alrededor." }, { role: "user", content: prompt }], temperature: 0.9, response_format: { type: "json_object" } }) });
      if (!r.ok && !reint && (r.status === 400 || r.status === 429)) { const b0 = await r.clone().text().catch(() => ""); if (/json|overload|try again|rate/i.test(b0)) { reint = 1; try { await new Promise((z) => setTimeout(z, r.status === 429 ? 6000 : 0)); const r2 = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, ...extra }, signal: AbortSignal.timeout(Math.max(30000, Math.min(120000, QUEDA() - 60000))), body: JSON.stringify({ model: m, messages: [{ role: "system", content: "Responde SOLO con un objeto JSON válido, sin texto alrededor ni explicaciones." }, { role: "user", content: prompt }], temperature: 0.8 }) });
          if (r2.ok) { const j2 = await r2.json(), t2 = ((((j2.choices || [])[0] || {}).message || {}).content || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^```(json)?|```$/g, "").trim(); reint = 0; return { modelo: m, json: JSON.parse(t2.slice(t2.indexOf("{"), t2.lastIndexOf("}") + 1)) }; } } catch (e2) {} reint = 0; } }   /* v447 · reintento sin «modo JSON» (algunos modelos fallan con él) o tras unos segundos si está saturado */
      if (!r.ok) { const b = (await r.text().catch(() => "")).replace(/[A-Za-z0-9_-]{30,}/g, "…").replace(/\s+/g, " ").slice(0, 140); ultimo = m + " HTTP " + r.status; log(`${m}: no responde (HTTP ${r.status}${b ? ": " + b : ""}), pruebo otro`); continue; }
      const j = await r.json(), txt = ((((j.choices || [])[0] || {}).message || {}).content || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^```(json)?|```$/g, "").trim(); return { modelo: m, json: JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1)) };
    } catch (e) { ultimo = m + " " + String(e.message).slice(0, 60); } }
  throw new Error(ultimo || "sin respuesta"); }
// v444 · 🧠 CONSEJO DE IAs: la misma pregunta va A LA VEZ a todas las IA gratuitas que tengan clave (Gemini, Groq, OpenRouter, NVIDIA y Z.ai)
// y se juntan sus ideas (sin repetidas). Varias IA distintas proponen más y mejor que una sola; el examen del laboratorio decide igual que siempre.
const NV = env("NVIDIA_KEY"), ZAI = env("ZAI_KEY");
const LISTAS = ["recetas", "genes", "reglas"];
// los nombres de los modelos gratuitos cambian a menudo: se pide la lista en vivo y se eligen los más potentes que haya
async function vivos(url, key, pref, filtro = () => true, n = 8) { try { const r = await fetch(url, { headers: key ? { Authorization: "Bearer " + key } : {}, signal: AbortSignal.timeout(15000) }); const j = await r.json();
    const ids = (j.data || []).map((x) => x.id).filter((id) => id && filtro(id) && !/whisper|tts|guard|embed|vision|audio|image|ocr|rerank|distil|prompt-guard|-vl-|safety/i.test(id));
    const sc = (id) => { const i = pref.findIndex((p) => p.test(id)); return i < 0 ? 99 : i; }; return ids.sort((a, b) => sc(a) - sc(b)).filter((id) => sc(id) < 99).slice(0, n); } catch (e) { return []; } }
const PREF = [/deepseek.*(v3|chat|r1)/i, /qwen3\.\d.*(plus|max|235|480)/i, /qwen3.*(235|480|coder)/i, /kimi-k2/i, /gpt-oss-120b/i, /llama-4.*maverick/i, /glm-4\.[5-9]/i, /nemotron.*(ultra|super)/i, /llama-3\.(1|3).*(405|70)/i, /qwen3/i, /gpt-oss-20b/i, /mistral.*(large|medium)/i, /gemma-3.*27/i];
async function probar(url, key, ids) { const ok = []; for (let i = 0; i < ids.length && ok.length < 4; i += 8) await Promise.all(ids.slice(i, i + 8).map(async (m) => { try { const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, signal: AbortSignal.timeout(40000), body: JSON.stringify({ model: m, messages: [{ role: "user", content: "di hola" }], max_tokens: 5 }) }); if (r.ok) ok.push(m); } catch (e) {} })); return ok; }
async function nvModelos() { const P = globalThis.__PREV || {}; if (P.nvOk && P.nvOk.m && P.nvOk.m.length && Date.now() - Date.parse(P.nvOk.t) < 3 * 86400e3) return P.nvOk.m;
  if (globalThis.__NVM) return globalThis.__NVM; const todos = await vivos("https://integrate.api.nvidia.com/v1/models", NV, [/./], () => true, 300), orden = await vivos("https://integrate.api.nvidia.com/v1/models", NV, PREF, () => true, 300), ids = [...orden, ...todos.filter((x) => !orden.includes(x))].filter((x) => !/embed|rerank|vision|vlm|-vl|clip|parse|safety|guard|reward|retriever|nemoretriever|cosmos|audio|asr|tts/i.test(x)).slice(0, 48);
  const ok = await probar("https://integrate.api.nvidia.com/v1/chat/completions", NV, ids); log(`NVIDIA: modelos que funcionan con tu cuenta: ${ok.join(", ") || "ninguno"}`); globalThis.__NVM = ok; globalThis.__NVOK = { t: new Date().toISOString(), m: ok }; return ok; }
// Groq gratis acepta pocas palabras por minuto: se le manda la versión corta de la pregunta (sin la memoria larga ni la lista de internet)
const corta = (p) => { let x = p.split("\n").filter((l) => !/^(IDEAS RECIENTES DE INTERNET|TU MEMORIA LARGA|LO QUE HAS ENCONTRADO EN INTERNET)/.test(l)).map((l) => (l.length > 2500 ? l.slice(0, 2500) + "…" : l)).join("\n"); return x.length > 16000 ? x.slice(0, 16000) : x; };
const conTope = (pr, ms) => { let t; return Promise.race([pr, new Promise((_, no) => { t = setTimeout(() => no(new Error("tardó demasiado")), ms); })]).finally(() => clearTimeout(t)); };
async function consejo(prompt, MS) {
  const OR_H = { "HTTP-Referer": "https://github.com/" + REPO, "X-Title": "CriptoBot" }, tareas = [];
  // #702 · cada tarea se «recoge» nada más crearla: si una IA falla mientras se prepara otra, ese fallo ya no tumba el trabajo entero (rechazo sin recoger)
  const push0 = tareas.push.bind(tareas); tareas.push = (pr) => { Promise.resolve(pr).catch(() => {}); return push0(pr); };
  if (KEY && !globalThis.__GEMINI_KO) tareas.push(geminiSolo(prompt, MS).catch((e) => { if (/HTTP (401|402|403)/.test(String(e.message))) globalThis.__GEMINI_KO = 1; throw e; }));
  if (GROQ) { const ms = await vivos("https://api.groq.com/openai/v1/models", GROQ, PREF); tareas.push(compat("https://api.groq.com/openai/v1/chat/completions", GROQ, ms.length ? ms : ["openai/gpt-oss-120b"], corta(prompt))); }
  if (OR) { const ms = await vivos("https://openrouter.ai/api/v1/models", "", PREF, (id) => /:free$/.test(id)); tareas.push(compat("https://openrouter.ai/api/v1/chat/completions", OR, ms.length ? ms : ["openrouter/auto"], prompt, OR_H)); }
  if (NV) { const ms = await nvModelos(); if (ms.length) tareas.push(compat("https://integrate.api.nvidia.com/v1/chat/completions", NV, ms, prompt)); }
  if (ZAI) tareas.push(compat("https://api.z.ai/api/paas/v4/chat/completions", ZAI, ["glm-4.7-flash", "glm-4.5-flash", "glm-4.6v-flash"], prompt));
  if (!tareas.length) throw new Error("sin clave de IA (GEMINI_KEY, GROQ_KEY, OPENROUTER_KEY, NVIDIA_KEY o ZAI_KEY)");
  for (let i = 0; i < tareas.length; i++) tareas[i] = conTope(tareas[i], 270000);   // ninguna IA lenta frena a las demás
  const R = (await Promise.allSettled(tareas)).filter((x) => x.status === "fulfilled" && x.value && x.value.json).map((x) => x.value);
  if (!R.length) { const e = (await Promise.allSettled(tareas)).find((x) => x.status === "rejected"); throw (e && e.reason) || new Error("ninguna IA respondió"); }
  const json = {}; for (const L of LISTAS) { const xs = R.flatMap((r) => (Array.isArray(r.json[L]) ? r.json[L].map((x) => (x && typeof x === "object" ? { ...x, _ia: r.modelo } : x)) : [])); if (xs.length) json[L] = xs.filter((x, i, A) => A.findIndex((z) => JSON.stringify({ ...z, _ia: 0, idea: 0, nombre: 0 }) === JSON.stringify({ ...x, _ia: 0, idea: 0, nombre: 0 })) === i); }
  const lec = []; for (const r of R) for (const x of (Array.isArray(r.json.lecciones) ? r.json.lecciones : [])) { const t = String(x); if (!lec.some((y) => y.slice(0, 60) === t.slice(0, 60))) lec.push(t); } if (lec.length) json.lecciones = lec.slice(0, 20);
  const modelo = R.length > 1 ? "consejo de " + R.length + " IA: " + R.map((r) => r.modelo).join(" + ") : R[0].modelo;
  log(`🧠 Consejo de IAs: respondieron ${R.length} de ${tareas.length} (${R.map((r) => r.modelo).join(", ")})`); return { modelo, json };
}
async function gemini(prompt, MS) { return await consejo(prompt, MS); }
async function geminiViejo(prompt, MS) { let err = null;
  if (KEY && !globalThis.__GEMINI_KO) { try { return await geminiSolo(prompt, MS); } catch (e) { err = e; if (/HTTP (401|402|403)/.test(String(e.message))) { globalThis.__GEMINI_KO = 1; log("Gemini no deja usar esta clave: paso a los otros proveedores gratis"); } } }
  if (GROQ) try { return await compat("https://api.groq.com/openai/v1/chat/completions", GROQ, ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "qwen/qwen3-32b", "moonshotai/kimi-k2-instruct"], prompt); } catch (e) { err = e; }
  if (OR) try { return await compat("https://openrouter.ai/api/v1/chat/completions", OR, ["deepseek/deepseek-chat-v3.1:free", "qwen/qwen3-235b-a22b:free", "meta-llama/llama-3.3-70b-instruct:free", "openai/gpt-oss-120b:free"], prompt, { "HTTP-Referer": "https://github.com/" + REPO, "X-Title": "CriptoBot" }); } catch (e) { err = e; }
  throw err || new Error("sin clave de IA (GEMINI_KEY, GROQ_KEY u OPENROUTER_KEY)"); }

// ---------- v413 · 🐢 TORTUGAS (cripto diario, Bitvavo y OKX): la IA propone reglas nuevas con las piezas del motor ----------
async function buscaWeb(MS) { if (!KEY || globalThis.__GEMINI_KO) return "";   // la IA busca en internet estrategias diarias de cripto actuales (Google Search); si no se puede, se sigue sin ello
  for (const m of MS.slice(0, 3)) { if (QUEDA() < 240e3) return "";
    try { const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY }, signal: AbortSignal.timeout(90000),
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Busca en internet (fuentes de 2024-2026: estudios, backtests publicados, traders cuantitativos) qué estrategias de trading DIARIO de criptomonedas en spot (solo compras, sin apalancamiento, 1-4 semanas por operación) están funcionando mejor ahora: rupturas tipo Tortugas/Donchian, momentum, filtros de volumen, RSI, compresión de volatilidad, filtros de tendencia de BTC, salidas, etc. Resume en castellano, en 12 puntos concretos con números (días, umbrales) y qué dicen los datos. Sin relleno." }] }], tools: [{ google_search: {} }] }) });
      if (!r.ok) continue; const j = await r.json(), t = (((j.candidates || [])[0] || {}).content || {}).parts?.map((x) => x.text || "").join("") || "";
      if (t.length > 200) { log(`🌐 búsqueda en internet hecha con ${m} (${t.length} caracteres)`); return t.slice(0, 6000); } } catch (e) {} }
  log("🌐 no se pudo buscar en internet esta vez (se sigue igual)"); return ""; }
async function tortugas(MS, prev) {
  const TT = await import("./tortugas.mjs"), GEN = TT.GENES, el = await raw("examen-largo", "examen-largo.json");
  const est = {}; for (const [ex, t] of Object.entries((el && el.tortugas) || {})) for (const [rk, r] of Object.entries((t && t.perfiles) || {})) if (r && r.P) (est[ex] = est[ex] || {})[rk] = soloIStort(r);
  const web = await buscaWeb(MS);
  const P = `Eres un gestor cuantitativo experto en cripto. Diseña REGLAS NUEVAS para un bot de «Tortugas» que opera en spot (solo compras) en Bitvavo (comisión 0,25 %) y OKX (0,20 % por orden; 0,40 % si pasa por USDC), con velas DIARIAS de todas las criptos líquidas.
Cómo funciona: compra una cripto cuando su cierre supera el máximo de «ent» días y la vende cuando cierra bajo el mínimo de «sale» días; stop «kN» veces la volatilidad (ATR 20) con tope «stopMax»; como mucho «maxPos» a la vez; «filtro»: solo compra si BTC está sobre su media de «mFil» días; «atrMax»: evita las que se mueven más de ese % al día; «tp»/«tpFrac»: recoge ganancias; filtros de entrada nuevos: «vol» (volumen de hoy ≥ vol × media de 20 días), «rsiMax» (no compra si RSI14 > rsiMax), «comp» (solo tras calma: volatilidad 10 días < comp × la de 60), «momD» (solo si sube en momD días), «cazar» (no compra si subió más de cazar en 5 días). 0 = apagado.
Valores permitidos (USA SOLO ESTOS): ${JSON.stringify(GEN)}
Riesgos: «bajo» (maxPos ≥ 4, caída máx. 30 %), «medio» (maxPos ≥ 2, caída máx. 50 %), «alto» (maxPos ≥ 1, caída máx. 70 %). Siempre sale < ent.
Examen: 2 años; se elige con el 1.er año y tiene que ganar en el 2.º (que no vio), con las criptos del otro exchange y en los últimos 4 meses; luego 24 tramos al azar (la mitad acaban hoy) y no ir peor que BTC en 6 meses.
Estado actual por exchange y riesgo: ${JSON.stringify(est)}
${web ? `LO QUE HAS ENCONTRADO EN INTERNET AHORA (úsalo con criterio): ${web}` : ""}
${(globalThis.__WEB || []).length ? `IDEAS RECIENTES DE INTERNET (estudios y blogs de trading; inspírate en las que encajen con ESTE módulo y tradúcelas a las piezas permitidas): ${JSON.stringify((globalThis.__WEB || []).slice(0, 40))}` : ""}
Entre las 24: 8 MEJORAS de las mejores reglas actuales de cada exchange y riesgo (cambia 1-2 piezas), 10 ideas NUEVAS y 6 inspiradas en internet. Busca reglas MUY buenas: mucha ganancia con caídas pequeñas y estables en todos los tramos.
${prev && prev.reglas && prev.reglas.length ? `Tus propuestas anteriores (no las repitas): ${JSON.stringify(prev.reglas.slice(0, 20).map((x) => x.P))}` : ""}
TU CUADERNO DE LECCIONES: ${JSON.stringify((prev && prev.lecciones) || [])}
TU MEMORIA LARGA: ${JSON.stringify(((globalThis.__MEM || {}).tort || []).slice(0, 80).map((x) => x.l))}
Responde SOLO un JSON: {"lecciones":[hasta 20 lecciones breves en castellano], "reglas":[{"P":{pieza: valor...}, "ex":"bitvavo"|"okx"|"ambos", "riesgo":"bajo"|"medio"|"alto", "idea":"por qué (1 frase)"} ... 24 reglas muy distintas entre sí, repartidas entre exchanges y riesgos ...]}`;
  const { modelo, json } = await gemini(P, MS);
  const ok = (x) => { const P0 = x && x.P; if (!P0 || typeof P0 !== "object") return null; const o = {}; for (const [k, v0] of Object.entries(P0)) { if (!GEN[k]) continue; let v = v0; if (!GEN[k].some((z) => z === v)) { const nums = GEN[k].filter((z) => typeof z === "number"); if (typeof v === "number" && nums.length) v = nums.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)); else if (typeof v === "string" && GEN[k].includes(v === "true" ? true : v === "false" ? false : v)) v = v === "true" ? true : v === "false" ? false : v; else continue; } o[k] = v; }   /* v444 · valores aproximados al permitido más cercano (antes se tiraba la regla entera) */ const rk = ["bajo", "medio", "alto"].includes(x.riesgo) ? x.riesgo : "medio", c = TT.conP({ ...o, riesgo: rk }); if (!(c.sale < c.ent) || c.maxPos < TT.perfil(rk).maxPosMin) return null; return { P: c, ex: ["bitvavo", "okx", "ambos"].includes(x.ex) ? x.ex : "ambos", riesgo: rk, idea: String(x.idea || "").replace(/[<>`]/g, "").slice(0, 200) }; };
  const nuevas = ((json && json.reglas) || []).map(ok).filter(Boolean), reglas = [...nuevas.map((x) => ({ ...x, t: new Date().toISOString(), modelo })), ...((prev && prev.reglas) || [])].filter((x, i, A) => A.findIndex((z) => JSON.stringify(z.P) === JSON.stringify(x.P)) === i).slice(0, 60);
  log(`Tortugas: la IA (${modelo}) propone ${((json && json.reglas) || []).length} reglas · válidas ${nuevas.length}`); for (const x of nuevas.slice(0, 8)) log(`  · ${x.ex}/${x.riesgo}: ${TT.describe(x.P)} — ${x.idea}`);
  const lec = Array.isArray(json && json.lecciones) ? json.lecciones.map((x) => String(x).replace(/[<>`]/g, "").slice(0, 220)).filter(Boolean).slice(0, 20) : null;
  if (lec && lec.length) { log("Tortugas · cuaderno de lecciones:"); for (const x of lec) log("  📓 " + x); }
  return { reglas, nuevas: nuevas.length, modelo, web: !!web, lecciones: lec && lec.length ? lec : (prev && prev.lecciones) || [] }; }

// v447 · 🌐 IDEAS DE INTERNET para todos los módulos: lo último publicado en estudios y blogs de trading cuantitativo (sin depender de Gemini)
// v1.0 · fuentes, filtro de ruido y mezcla en fuentes-ideas.mjs (las mismas para caza-lab); la IA recibe título y resumen
async function ideasWeb() { if (!LEE_INTERNET) { log("🌐 internet apagado: solo datos de Hyperliquid y tus aportes del chat"); return []; }   // #591
  const { items, porFuente } = await leeFuentes(); globalThis.__WEB_FUENTES = porFuente;
  const out = items.map((x) => ({ fuente: x.fuente, titulo: x.titulo.slice(0, 160), resumen: x.resumen.slice(0, 500) }));
  log(`🌐 ideas útiles de internet: ${out.length} · ` + Object.entries(porFuente).map(([f, v]) => `${f}: ${v.error || v.utiles + "/" + v.leidas}`).join(" · ")); return out; }
async function main() {
  globalThis.__WEB = await ideasWeb().catch(() => []);
  // v1.0 · G6-C2 · si NO se ha podido leer lo guardado (y no es que no exista), se para: antes seguía con todo vacío y al guardar borraba las recetas
  //   (también la que pudiera estar operando en Hyperliquid)
  const prev0 = await rawSeguro(RAMA, "ia-lab.json"); if (!prev0.ok) throw new Error("no he podido leer ia-lab.json (" + prev0.motivo + "); no sigo para no borrar las recetas");
  const prev = prev0.j || {}; globalThis.__PREV = prev; const out = { v: 1, t: new Date().toISOString(), estado: "ok", cripto: prev.cripto || null, etf: prev.etf || null, tort: prev.tort || null, hist: prev.hist || [] };
  /* v409 · 🧠 MEMORIA LARGA: todas las lecciones que ha escrito alguna vez (sin repetir, con fecha), aunque luego las quite del cuaderno corto */
  const MEM = { cripto: [], etf: [], tort: [], ...(prev.memoria || {}) }; MEM.tort = MEM.tort || []; globalThis.__MEM = MEM;
  // v467 · las lecciones de cripto escritas antes de cerrar la fuga del examen se borran UNA vez (podían venir de saber qué recetas aprobaron)
  if (!prev.limpio467) { MEM.cripto = []; if (prev.cripto) prev.cripto = { ...prev.cripto, lecciones: [] }; out.cripto = prev.cripto || null; log("cripto: cuaderno de lecciones reiniciado (v467, sin datos del examen oculto)"); } out.limpio467 = 1;
  // v468 · igual con las de ETF (podían venir de saber qué ideas aprobaron el examen oculto)
  if (!prev.limpio468) { MEM.etf = []; if (prev.etf) prev.etf = { ...prev.etf, lecciones: [] }; out.etf = prev.etf || null; log("ETF: cuaderno de lecciones reiniciado (v468, sin datos del examen oculto)"); } out.limpio468 = 1;
  // v1.0 · G6-I5 · igual con las Tortugas: sus lecciones antiguas se escribieron viendo el 2.º año (el examen); se borran una vez
  if (!prev.limpioTort1) { MEM.tort = []; if (prev.tort) prev.tort = { ...prev.tort, lecciones: [] }; out.tort = prev.tort || null; log("Tortugas: cuaderno de lecciones reiniciado (sin datos del examen)"); } out.limpioTort1 = 1;
  const guarda = (k, L) => { const ya = new Set(MEM[k].map((x) => x.l)); for (const l of L || []) if (l && !ya.has(l)) { MEM[k].unshift({ t: out.t, l }); ya.add(l); } MEM[k] = MEM[k].slice(0, 500); };
  guarda("cripto", prev.cripto && prev.cripto.lecciones); guarda("etf", prev.etf && prev.etf.lecciones); guarda("tort", prev.tort && prev.tort.lecciones);
  if (!KEY && !GROQ && !OR && !NV && !ZAI) { out.estado = "sin clave"; log("no hay clave GEMINI_KEY en los secretos de GitHub: los laboratorios siguen igual, sin ayudante"); }
  else { const MS0 = KEY ? await modelos() : [], bueno = prev.modeloOk, MS = bueno ? [bueno, ...MS0.filter((m) => m !== bueno)] : MS0;   // primero el que respondió la última vez
    log("modelos disponibles:", MS.join(", ")); const h = { t: out.t };
    try { out.cripto = await cripto(MS, prev.cripto); h.cripto = out.cripto.nuevas; } catch (e) { h.errC = String(e.message).slice(0, 80); log("cripto: la IA no respondió (" + h.errC + "); el laboratorio sigue igual"); }
    // #619 · las Tortugas y los ETF ya no existen (la app es solo de Hyperliquid): ya no se les pregunta (gastaban la cuota gratis de las IA cada 6 h)
    // v1.0 · 📈 la IA estudia el mercado (números y gráficas, solo hasta antes de los 90 días ocultos) y propone recetas propias
    try { const cl = await raw("caza-lab", "caza-lab.json"); const { FILTROS } = await import("./caza-hl2.mjs"), FN = Object.keys(FILTROS);
      if (QUEDA() > 240e3) { const L = await lectura((cl && cl.criptos) || ["BTC", "ETH", "SOL"]); log(`📈 lectura del mercado hasta ${L.hasta.slice(0, 10)}: ${Object.keys(L.criptos).length} criptos · ${L.imagenes.length} gráficas`);
        out.mercado = { hasta: L.hasta, criptos: Object.keys(L.criptos) }; const extra = [];
        if (Object.keys(L.criptos).length) { try { const d = await criptoMercado(MS, "datos", L, FN, pideLado(cl && cl.ladosN)); extra.push(...d); h.datos = d.length; } catch (e) { h.errD = String(e.message).slice(0, 80); log("datos del mercado: la IA no respondió (" + h.errD + ")"); } }
        if (KEY && L.imagenes.length && QUEDA() > 150e3) { try { const g = await criptoMercado(MS, "graficas", L, FN, pideLado(cl && cl.ladosN)); extra.push(...g); h.graf = g.length; } catch (e) { h.errG = String(e.message).slice(0, 80); log("gráficas: la IA no respondió (" + h.errG + ")"); } }
        if (extra.length) { const c0 = out.cripto || prev.cripto || {}; out.cripto = { ...c0, recetas: fusiona(extra, c0.recetas || [], cl) }; } }
      if (out.cripto && out.cripto.recetas) { out.porOrigen = porOrigen(out.cripto.recetas, cl); log("de dónde salen las recetas: " + JSON.stringify(out.porOrigen)); }
    } catch (e) { log("lectura del mercado: no se pudo (" + String(e.message).slice(0, 80) + "); lo demás sigue igual"); }
    out.nvOk = globalThis.__NVOK || prev.nvOk || null;
    out.webN = (globalThis.__WEB || []).length; out.web = (globalThis.__WEB || []).slice(0, 12).map((x) => ({ f: x.fuente, t: x.titulo })); out.webFuentes = globalThis.__WEB_FUENTES || null;
    out.modeloOk = [out.tort && out.tort.modelo, out.cripto && out.cripto.modelo, out.etf && out.etf.modelo].map((x) => (String(x || "").match(/gemini-[\w.-]+/) || [])[0]).find(Boolean) || prev.modeloOk || null;
    if (h.errC) out.estado = "error"; out.hist = [h, ...out.hist].slice(0, 200); }
  try { guarda("cripto", out.cripto && out.cripto.lecciones); guarda("etf", out.etf && out.etf.lecciones); guarda("tort", out.tort && out.tort.lecciones); out.memoria = MEM; log(`memoria larga: ${MEM.cripto.length} lecciones de cripto · ${MEM.tort.length} de Tortugas · ${MEM.etf.length} de ETF`); } catch (e) {}
  // publicar en la rama ia-lab (pública: solo ideas, nada de dinero ni claves)
  const dir = path.join(process.env.RUNNER_TEMP || "/tmp", "ia-lab-pub"); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "ia-lab.json"), JSON.stringify(out));
  if (!TOKEN) { log("sin GITHUB_TOKEN: no se publica"); return; }
  const url = `https://x-access-token:${TOKEN}@github.com/${REPO}.git`;
  sh(`cd ${dir} && git init -q && git checkout -q -b ${RAMA} && git add ia-lab.json && git -c user.name=bot -c user.email=bot@users.noreply.github.com commit -qm "Ayudante IA del laboratorio" && git push -qf ${url} ${RAMA}`);
  log("ideas guardadas");
}
if (process.argv[1] && process.argv[1].endsWith("ia-lab.mjs")) main().catch((e) => { const m = String(e && e.message).replace(/x-access-token:[^@\s]+/g, "…"); if (!/^no he podido leer|Command failed|git push/i.test(m) && /HTTP (4\d\d|5\d\d)|ninguna IA respondió|sin respuesta|tarda|abort|timeout|fetch failed/i.test(m)) { console.log("🤖 IA · las IA gratis no han respondido esta vez (" + m.slice(0, 100) + "): no es una avería, se reintenta en la próxima ronda"); process.exit(0); } console.log("🤖 IA · error:", m.slice(0, 120)); process.exit(1); });   /* #702 · que las IA gratis estén saturadas no es un fallo: sin alarma */   // v1.0 · G6-M4 · un fallo sale en rojo (y avisa)
