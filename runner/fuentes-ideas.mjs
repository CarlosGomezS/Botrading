// ============================================================================================
// v1.0 · 🌐 FUENTES DE IDEAS DE INTERNET (para los laboratorios: caza-lab.mjs e ia-lab.mjs)
// Solo LEE resúmenes públicos (RSS/Atom) de estudios y blogs de trading cuantitativo. No usa claves, no escribe nada
// y no decide nada: las ideas son candidatas que tienen que aprobar el examen del laboratorio como todas.
//   · más fuentes y mejor elegidas (las de rotación de ETF y seguimiento de tendencia encajan con la cartera real)
//   · se quita el ruido (estudios de «agentes de IA», modelos de lenguaje…) y se queda lo que habla de estrategias
//   · se mezclan las fuentes por turnos, para que una sola (arXiv) no lo llene todo
//   · se cuenta lo que llega de cada fuente, para ver cuáles responden de verdad
// ============================================================================================
// #591 · por decisión del usuario, los laboratorios aprenden SOLO de los datos de Hyperliquid y de lo que él pasa por el chat: no se lee internet.
//   (Se deja el código por si algún día se quiere volver a encender; para eso, poner true.)
export const LEE_INTERNET = false;
export const FUENTES = [
  ["arXiv (finanzas cuantitativas)", "https://export.arxiv.org/api/query?search_query=cat:q-fin.TR+OR+cat:q-fin.PM+OR+cat:q-fin.ST&sortBy=submittedDate&sortOrder=descending&max_results=80"],
  ["Alpha Architect", "https://alphaarchitect.com/feed/"],
  ["Quantpedia", "https://quantpedia.com/feed/"],
  ["Allocate Smartly", "https://allocatesmartly.com/feed/"],          // rotación táctica de ETF (lo que hace la cartera real)
  ["Newfound Research", "https://blog.thinknewfound.com/feed/"],      // seguimiento de tendencia y gestión del riesgo
  ["Quantocracy", "https://quantocracy.com/feed/"],                   // reúne cada día lo mejor de muchos blogs cuantitativos
  ["CXO Advisory", "https://www.cxoadvisory.com/feed/"],
  ["Robot Wealth", "https://robotwealth.com/feed/"],
  ["QuantStart", "https://www.quantstart.com/articles/rss/"],
];
// de qué tiene que hablar para servir (en título o resumen)
export const RELEVANTE = /momentum|trend|time.?series|reversal|mean.?revers|volatil|breakout|rotation|sector|asset.?allocation|tactical|dual.?momentum|carry|funding|perpetual|factor|drawdown|stop.?loss|moving.?average|risk.?parity|risk.?management|\bETFs?\b|crypto|bitcoin|seasonal|anomal|liquidity|order.?flow|pairs|cointegrat|turtle|donchian|\bRSI\b|MACD|bollinger|regime|defensive|market.?timing|backtest|trading.?strateg|portfolio/i;
// lo que NO sirve aunque nombre alguna palabra de arriba (sobre todo en arXiv)
export const RUIDO = /\bLLMs?\b|large.?language|language.?model|\bagents?\b|agentic|chatbot|\bGPT\b|persona|collusi|prompt|reinforcement.?learning.?from.?human|sentiment.?of.?tweets|blockchain.?consensus|smart.?contract/i;

const limpia = (s) => String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ").replace(/&#8217;|&rsquo;/g, "'").replace(/&amp;/g, "&").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
// #587 · auditoría #586 (M-03): un enlace solo vale si es http(s) normal (nada de «javascript:», «data:»… ni usuario:clave@)
export function enlaceOk(l) { try { const u = new URL(String(l || "")); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ""; } catch (e) { return ""; } }
// lee un RSS o Atom → [{ fuente, titulo, resumen, link, fecha }]
export function parsea(xml, fuente, max = 40) {
  const out = [];
  for (const m of [...String(xml || "").matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].slice(0, max)) {
    const b = m[0], titulo = limpia((b.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1]);
    const resumen = limpia((b.match(/<(description|summary|content:encoded|content)[^>]*>([\s\S]*?)<\/\1>/) || [])[2]);
    const link = limpia((b.match(/<link[^>]*href="([^"]+)"/) || b.match(/<link>([\s\S]*?)<\/link>/) || b.match(/<id>([\s\S]*?)<\/id>/) || [])[1]);
    const f = limpia((b.match(/<(pubDate|published|updated)>([\s\S]*?)<\/\1>/) || [])[2]);
    if (titulo) out.push({ fuente, titulo: titulo.slice(0, 200), resumen: resumen.slice(0, 600), link: enlaceOk(link), fecha: Date.parse(f) ? new Date(f).toISOString() : null });
  }
  return out;
}
export const util = (it) => !!it && RELEVANTE.test(it.titulo + " " + it.resumen) && !RUIDO.test(it.titulo);
// por turnos: una de cada fuente, otra de cada fuente… (así arXiv no se lo come todo)
export function mezcla(items, n = 60) {
  const por = new Map(); for (const it of items) { if (!por.has(it.fuente)) por.set(it.fuente, []); por.get(it.fuente).push(it); }
  const out = [], colas = [...por.values()]; while (out.length < n && colas.some((c) => c.length)) for (const c of colas) if (c.length && out.length < n) out.push(c.shift());
  return out;
}
// lee todas las fuentes a la vez; una que falla no para nada. Devuelve las útiles mezcladas y cuántas llegaron de cada una
export async function leeFuentes(fetchFn = (...a) => globalThis.fetch(...a), { fuentes = FUENTES, max = 40, timeout = 15000, n = 60 } = {}) {
  const todas = [], porFuente = {};
  await Promise.all(fuentes.map(async ([f, u]) => { porFuente[f] = { leidas: 0, utiles: 0 };
    try { const r = await fetchFn(u, { signal: AbortSignal.timeout(timeout), headers: { "User-Agent": "Mozilla/5.0 (compatible; bot-trading-lab/1.0; lector RSS)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" } });
      if (!r.ok) { porFuente[f].error = "HTTP " + r.status; return; }
      const it = parsea(await r.text(), f, max), ok = it.filter(util); porFuente[f].leidas = it.length; porFuente[f].utiles = ok.length; todas.push(...ok);
    } catch (e) { porFuente[f].error = String((e && e.name) || "error").slice(0, 40); } }));
  // orden estable (como en la lista) antes de mezclar, para que el resultado no dependa de quién respondió antes
  const orden = new Map(fuentes.map(([f], i) => [f, i])); todas.sort((a, b) => orden.get(a.fuente) - orden.get(b.fuente));
  return { items: mezcla(todas, n), porFuente };
}

// ============================================================================================
// #737 · 🪙 LO QUE LEE LA DIRECTORA: solo cripto y Hyperliquid (decisión del usuario). Los laboratorios siguen sin leer internet.
//   OJO: las noticias de precios («sube un 11 %», «cae a 80.000 $») le contarían lo que ha pasado en los meses que tiene prohibido mirar.
//   Por eso se eligen fuentes que explican CÓMO FUNCIONA el mercado y se borra cada frase que hable de precios o de fechas recientes.
// ============================================================================================
const DOCS = "https://hyperliquid.gitbook.io/hyperliquid-docs/trading/";
export const FUENTES_CRIPTO = [
  ["Unravel (estudios de perpetuos)", "https://blog.unravel.finance/feed", "rss"],
  ["Estudios universitarios de cripto", "https://api.openalex.org/works?filter=title_and_abstract.search:%22perpetual%20futures%22%20cryptocurrency,has_abstract:true&sort=publication_date:desc&per-page=40&select=title,abstract_inverted_index,publication_date,doi", "openalex"],
  ["arXiv (cripto)", "https://export.arxiv.org/api/query?search_query=all:hyperliquid+OR+abs:%22perpetual+futures%22+OR+%28cat:q-fin.TR+AND+%28abs:cryptocurrency+OR+abs:bitcoin%29%29&sortBy=submittedDate&sortOrder=descending&max_results=40", "rss"],
  ...["funding", "liquidations", "order-types", "margining", "robust-price-indices", "auto-deleveraging", "contract-specifications", "hyperps", "order-book", "fees"].map((p) => ["Hyperliquid (documentos oficiales)", DOCS + p + ".md", "doc"]),
  ["Hyperliquid (canal oficial)", "https://t.me/s/hyperliquid_announcements", "telegram"],
  ["Hyperliquid (blog oficial)", "https://medium.com/feed/@hyperliquid", "rss"],
  ["Coinalyze (financiación e interés abierto)", "https://coinalyze.net/blog/feed/", "rss"],
];
export const ES_CRIPTO = /crypto|bitcoin|\bBTC\b|ethereum|perpetual|\bperps?\b|hyperliquid|altcoin|stablecoin|\bDEX\b|on-?chain/i;
const TEMA_CRIPTO = /funding|open.?interest|liquidat|leverage|delist|listing|margin|oracle|order.?(book|flow)|imbalance|microstructure|market.?mak|\bHLP\b|mark.?price|slippage|latency|volume.?delta/i;
const VETO_TXT = /validaci|examen|oculto|aprob|cuarentena|suspend|podio/i;   // las mismas palabras que no pueden llegar a ninguna IA (investigador.mjs)
const DE_PRECIO = /\$\s?\d|\d\s?(dollars|USD)\b|all.?time.?high|\bATH\b|record (high|low)|\b(surg|soar|rall(y|ied|ies)|plung|tumbl|slump|skyrocket|bull run|bear market|sell-?off|melt-?up)|\b(jump|drop|fell|falls?|rises?|rose|gain|climb|lost|loses?|crash|up|down)\w*\b[^.]{0,40}\d+([.,]\d+)?\s?%/i;
const ANUNCIO = /referral|promo.?code|sign.?up bonus|discount code|replication (code|package)|prop firm/i;   // publicidad disfrazada de estudio y paquetes de código sin texto útil
const DE_AHORA = /\b(today|yesterday|this|last|past|recent)\s+(week|month|quarter|year)s?\b|\btoday\b|\byesterday\b|year.to.date|so far this year/i;
// ¿habla de precios o de lo que acaba de pasar? (el año en curso y el anterior cuentan como reciente)
export function chivatazo(t, hoy = Date.now()) { const s = String(t || ""), a = new Date(hoy).getUTCFullYear(); return VETO_TXT.test(s) || DE_PRECIO.test(s) || DE_AHORA.test(s) || new RegExp(`\\b(${a}|${a - 1})\\b`).test(s); }
export const sinChivatazos = (t, hoy) => String(t || "").split(/(?<=[.!?;])\s+|\s\+\s/).filter((f) => f && !chivatazo(f, hoy)).join(" ").trim();
function lee1(tipo, t, fuente) {
  if (tipo === "rss") return parsea(t, fuente, 40);
  if (tipo === "openalex") return ((JSON.parse(t) || {}).results || []).map((x) => { const p = []; for (const [w, L] of Object.entries(x.abstract_inverted_index || {})) for (const i of L) if (i < 400) p[i] = w; return { fuente, titulo: limpia(x.title).slice(0, 200), resumen: limpia(p.filter(Boolean).join(" ")).slice(0, 1500), link: enlaceOk(x.doi), fecha: x.publication_date || null }; }).filter((x) => x.titulo);
  if (tipo === "telegram") return [...t.matchAll(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/g)].map((m) => limpia(m[1]).replace(/https?:\S+/g, "")).filter((x) => x.length > 40).reverse().slice(0, 12).map((x) => ({ fuente, titulo: "Aviso de Hyperliquid", resumen: x.slice(0, 900), link: "", fecha: null }));
  // documentos: el título y el texto sin adornos
  const L = t.split("\n").filter((x) => !/^\s*(>|---|\||```|\{%)/.test(x)), i = L.findIndex((x) => /^#\s/.test(x)); if (i < 0) return [];
  return [{ fuente, titulo: "Cómo funciona Hyperliquid: " + limpia(L[i].replace(/^#+/, "")).slice(0, 100), resumen: limpia(L.slice(i + 1).join(" ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*`$\\]/g, " ")).slice(0, 900), link: "", fecha: null }];
}
export async function leeFuentesCripto(fetchFn = (...a) => globalThis.fetch(...a), { fuentes = FUENTES_CRIPTO, timeout = 20000, n = 60, hoy = Date.now() } = {}) {
  const porFuente = {}, res = await Promise.all(fuentes.map(async ([f, u, tipo]) => { const c = (porFuente[f] = porFuente[f] || { leidas: 0, utiles: 0 });
    try { const r = await fetchFn(u, { signal: AbortSignal.timeout(timeout), headers: { "User-Agent": "Mozilla/5.0 (compatible; bot-trading-lab/1.0; lector RSS)", Accept: "application/rss+xml, application/atom+xml, application/json, text/markdown, text/xml, */*" } });
      if (!r.ok) { c.error = "HTTP " + r.status; return []; }
      const it = lee1(tipo, await r.text(), f); c.leidas += it.length; const ok = [];
      for (const x of it) { const todo = x.titulo + " " + x.resumen; if (tipo !== "doc" && (!(ES_CRIPTO.test(todo) || /Hyperliquid|Unravel|Coinalyze/.test(f)) || !(RELEVANTE.test(todo) || TEMA_CRIPTO.test(todo)) || RUIDO.test(x.titulo) || ANUNCIO.test(x.titulo))) continue;
        if (chivatazo(x.titulo, hoy)) continue; const resumen = sinChivatazos(x.resumen, hoy).slice(0, 600); if (tipo === "telegram" && !(resumen.length > 40 && TEMA_CRIPTO.test(resumen))) continue; ok.push({ ...x, resumen }); }
      c.utiles += ok.length; return ok;
    } catch (e) { c.error = String((e && e.name) || "error").slice(0, 40); return []; } }));
  // cada hora empieza por un sitio distinto de cada fuente: así no lee siempre los mismos documentos
  const por = new Map(); for (const L of res) for (const x of L) { if (!por.has(x.fuente)) por.set(x.fuente, []); por.get(x.fuente).push(x); }
  const h = Math.floor(hoy / 36e5), todas = []; for (const L of por.values()) { const k = (h * 2) % L.length; todas.push(...L.slice(k), ...L.slice(0, k)); }
  return { items: mezcla(todas, n), porFuente };
}
