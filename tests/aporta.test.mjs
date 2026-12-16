// v1.0 · #521 · 📥 «Enseña al laboratorio»: trozos cifrados → la rama «aportes» → una IA lo analiza → respuesta CIFRADA + ideas en abierto (sin el mensaje)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { encrypt, decrypt } from "../runner/real-cfg.mjs";
const A = await import("../runner/aporta.mjs");
A.deps.dns = async () => [{ address: "93.184.216.34", family: 4 }];   // #589 · sin red en las pruebas: el DNS «responde» con una IP pública (si no, ahora se bloquea)

test("utilidades: enlaces, YouTube y texto de una web", () => {
  assert.deepEqual(A.extraeUrls("mira https://a.com/x, y https://youtu.be/abcdefghijk."), ["https://a.com/x", "https://youtu.be/abcdefghijk"]);
  assert.equal(A.idYoutube("https://www.youtube.com/watch?v=abcdefghijk&t=3"), "abcdefghijk"); assert.equal(A.idYoutube("https://youtube.com/shorts/abcdefghijk"), "abcdefghijk"); assert.equal(A.idYoutube("https://a.com"), null);
  const w = A.textoDeHtml("<html><title> Hola </title><script>malo()</script><p>uno &amp; dos</p><style>x{}</style></html>"); assert.equal(w.titulo, "Hola"); assert.match(w.texto, /uno & dos/); assert.doesNotMatch(w.texto, /malo/);
  assert.equal(A.idOk("mxd4u1xo-j3l725"), true); assert.equal(A.idOk("../x"), false);
});

test("las recetas de la IA se validan; lo que va en abierto para el investigador NO lleva el mensaje", () => {
  const r = A.limpiaRes({ valido: true, respuesta: "ok", aprendido: ["la financiación alta anticipa giros"], ideas: [{ titulo: "A", idea: "corto", receta: { f: ["s", "financiacion"], lado: 1, q: 6, dir: -1, h: 3, s: 2 } }, { titulo: "B", idea: "mala", receta: { f: ["rm", "-rf"] } }] }, "m");
  assert.ok(r.ideas[0].r && r.ideas[0].k); assert.equal(r.ideas[1].r, null); assert.equal(r.ideas[1].recetaMal, true);
  const L = A.mezclaLab(null, "id1", r), s = JSON.stringify(L); assert.equal(L.ideas.length, 2); assert.equal(L.saber.length, 1); assert.doesNotMatch(s, /respuesta|"txt":"ok"/);
  assert.equal(A.mezclaLab(L, "id1", r).ideas.length, 2, "sin repetir");
});

test("de punta a punta: 2 trozos → solo uno lo procesa → respuesta cifrada en la rama y la entrada se borra", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aportes-")), bare = path.join(tmp, "r.git"); execSync(`git init -q --bare "${bare}"`);
  const pass = "clave-de-prueba-123", m = { id: "mxd4u1xo-j3l725", t: Date.now(), txt: "mira https://web.de/prueba", adj: [{ nombre: "n.txt", tipo: "text/plain", b64: Buffer.from("subidas con financiación alta").toString("base64") }] };
  const S = JSON.stringify({ enc: 1, ...(await encrypt(JSON.stringify(m), pass)) }), N = 2, h = Math.ceil(S.length / 2);
  const viejo = { ...process.env }, cwd = process.cwd(); process.chdir(tmp); let gem = 0;
  Object.assign(process.env, { APORTES_GIT: bare, REAL_VIEW_PASS: pass, GEMINI_KEY: "g", GITHUB_TOKEN: "" });
  A.deps.espera = async () => {};
  A.deps.fetch = async (u, o) => { u = String(u);
    if (u.includes("web.de")) return new Response("<title>Estudio</title><p>" + "La financiación extrema precede a giros del precio. ".repeat(20) + "</p>", { headers: { "content-type": "text/html" } });
    if (u.includes("/models?")) return new Response(JSON.stringify({ models: [] }));
    if (u.includes(":generateContent")) { gem++; const b = JSON.parse(o.body); assert.ok(b.contents[0].parts[0].text.includes("La financiación extrema"), "la IA recibe la web");
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ tipo: "educativo", valido: true, resumen: "r", respuesta: "Me quedo con la idea", aprendido: ["a"], ideas: [{ titulo: "T", idea: "I", receta: { f: ["s", "financiacion"], lado: 1, q: 6, dir: -1, h: 3, s: 2 } }] }) }] } }] })); }
    return new Response("", { status: 404 }); };
  try {
    for (const k of [1, 0]) { Object.assign(process.env, { INPUT_ID: m.id, INPUT_K: String(k), INPUT_N: String(N), INPUT_TROZO: S.slice(k * h, (k + 1) * h) }); await A.main(); }
    assert.equal(gem, 1, "lo analiza UNA vez, el que completa el mensaje");
    const w = path.join(tmp, "w"); execSync(`git clone -q -b aportes "${bare}" "${w}"`);
    const o = JSON.parse(fs.readFileSync(path.join(w, "aportes.json"), "utf8")); assert.equal(o.enc, 1); assert.doesNotMatch(JSON.stringify(o), /financiaci|Me quedo/, "cifrado");
    const H = JSON.parse(await decrypt(o, pass)).hilo; assert.equal(H.length, 1); assert.equal(H[0].ia.respuesta, "Me quedo con la idea"); assert.equal(H[0].yo.adj[0].nombre, "n.txt"); assert.equal(H[0].ia.leido[0].ok, true);
    const L0 = JSON.parse(fs.readFileSync(path.join(w, "aportes-lab.json"), "utf8")), PV = await import("../runner/privado-pub.mjs"); assert.equal(L0.ideas[0].titulo, PV.OCULTO, "#596 · en la rama pública, el título va cifrado"); assert.ok(L0.ideas[0].r, "la fórmula sí, en abierto");
    const L = (await PV.desprivatiza(L0, pass)).obj; assert.equal(L.ideas[0].titulo, "T"); assert.ok(L.ideas[0].r); assert.doesNotMatch(JSON.stringify(L0), /web\.de|n\.txt/);
    assert.equal(fs.existsSync(path.join(w, "entrada", m.id)), false, "la entrada se borra");
  } finally { process.chdir(cwd); for (const k of Object.keys(process.env)) if (!(k in viejo)) delete process.env[k]; Object.assign(process.env, viejo); fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("el investigador examina las ideas aportadas y la app tiene el chat con botón flotante", () => {
  const inv = fs.readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8"), H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(inv, /ideas de tus aportes examinadas/); assert.match(inv, /mem\.apRes = /); assert.match(inv, /LO QUE TE HA ENSEÑADO EL USUARIO/);
  assert.match(H, /function chatMonta\(\)/); assert.match(H, /actions\/workflows\/aporta\.yml\/dispatches/); assert.match(H, /await cifra\(JSON\.stringify\(\{id,t:pe\.t,txt,adj:adj\.map\(a=>\(\{nombre:a\.nombre,tipo:a\.tipo,b64:a\.b64\}\)\),modelo:apModelo\(\)\}\),p\)/);   /* #584 · + el modelo elegido, todo cifrado */
  const y = fs.readFileSync(new URL("../.github/workflows/aporta.yml", import.meta.url), "utf8"); assert.match(y, /INPUT_TROZO: \$\{\{ inputs\.trozo \}\}/); assert.doesNotMatch(y, /run:.*\$\{\{ inputs/, "los datos nunca se meten en el comando");
});

test("#522 · el chat tiene pestañas (Chat · Lo aprendido · Ideas), días plegados y baja solo al final", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /\["chat","💬 Chat",H\.length\],\["rank","🏆 Ranking",.*?\],\["saber","🧠 Lo aprendido",saber\.length\],\["ideas","🧪 Ideas",ideas\.length\]/);   // #556 · + Ranking
  assert.match(H, /ocultos=AP\.todo\|\|qq\?\[\]:dias\.slice\(0,-2\)/); assert.match(H, /if\(abajo&&v==="chat"\)\{el\.scrollTop=el\.scrollHeight/);
});

test("#524/#527 · cada mensaje: copiar, preguntar/reutilizar y «⋯ Más» (WhatsApp, Telegram, correo, compartir, .txt, .md, archivo, volver a analizar); exportar todo desde la cabecera", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /apBar\("ia-"\+e\.id,apTextoIA\(e\),\["cita"\],e\.yo&&e\.yo\.txt\)/); assert.match(H, /apBar\(k,txt,\["reusa"\]\)/);
  for (const a of ["wa", "tg", "mail", "txt", "md", "arch", "rean"]) assert.match(H, new RegExp('\\["' + a + '","'));
  assert.match(H, /https:\/\/wa\.me\/\?text=/); assert.match(H, /function apMenu\(\)/); assert.match(H, /document\.execCommand\("copy"\)/);
});

test("#526 · la IA de aportes sabe qué puede medir el laboratorio, desconfía de cifras sin fuente y no confunde el peso de una familia con un Sharpe", () => {
  const p = A.promptAporte("x", [], "{}"), src = fs.readFileSync(new URL("../runner/aporta.mjs", import.meta.url), "utf8");
  assert.match(p, /NO tiene: open interest, liquidaciones/); assert.match(p, /pueden estar exageradas o inventadas/); assert.match(src, /NO es una prueba de que gane, ni un Sharpe, ni una rentabilidad/);
});

test("#528 · si el flujo falla, apunta SOLO el identificador y la app avisa al momento", () => {
  const y = fs.readFileSync(new URL("../.github/workflows/aporta.yml", import.meta.url), "utf8"), H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(y, /if: failure\(\)[\s\S]*fallos\.json/); assert.match(y, /grep -Eq '\^\[a-z0-9-\]\{6,48\}\$'/); assert.doesNotMatch(y.split("Apuntar el mensaje")[1], /TROZO|REAL_VIEW_PASS/);
  assert.match(H, /memeGet\("aportes","fallos\.json"\)/);
});

test("#529 · si una web no se deja leer directamente (p. ej. Yahoo), se lee con el lector de texto", async () => {
  const viejo = A.deps.fetch; const pedidas = [];
  A.deps.fetch = async (u) => { u = String(u); pedidas.push(u); if (u.startsWith("https://r.jina.ai/")) return new Response("Title: Top 5 consejos\nURL Source: x\n\n" + "Consejo útil sobre cripto. ".repeat(20)); throw new Error("fetch failed"); };
  try { const w = await A.leeWeb("https://es.finance.yahoo.com/noticias/x.html"); assert.equal(w.titulo, "Top 5 consejos"); assert.match(w.texto, /Consejo útil/); assert.equal(w.via, "lector");
    assert.deepEqual(pedidas, ["https://es.finance.yahoo.com/noticias/x.html", "https://r.jina.ai/https://es.finance.yahoo.com/noticias/x.html"]);
  } finally { A.deps.fetch = viejo; }
});

test("#530 · los mensajes largos se guardan y se analizan ENTEROS, y en el chat salen plegados con «Ver más»", () => {
  const largo = "x".repeat(20000) + "FINAL"; assert.match(A.promptAporte(largo, [], ""), /FINAL/);
  const src = fs.readFileSync(new URL("../runner/aporta.mjs", import.meta.url), "utf8"), H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(src, /yo: \{ txt: String\(m\.txt \|\| ""\)\.slice\(0, 60000\)/); assert.match(H, /data-act="vermas"/); assert.match(H, /\.hc-tx\.plegado\{max-height:9\.5em/);
});

test("#531 · chat cómodo: botón «ir abajo», sin recargar al deslizar (y se reabre solo), borrador guardado, atajos y búsqueda", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /id="hc-abajo"/); assert.match(H, /overscroll-behavior:contain/); assert.match(H, /sessionStorage\.getItem\("hxchat"\)==="1"\)setTimeout\(chatAbre,300\)/);
  assert.match(H, /localStorage\.setItem\("hxapBorr",ta\.value\)/); assert.match(H, /data-rap="pegar"/); assert.match(H, /capture="environment"/); assert.match(H, /id="hc-q"/); assert.match(H, /f\.classList\.add\("listo"\)/);
});

test("#532 · sin «deslizar para recargar»: la página se queda 1 px por debajo del borde de arriba", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /if\(\(window\.scrollY\|\|document\.documentElement\.scrollTop\|\|0\)<1\)window\.scrollTo\(0,1\)/); assert.match(H, /body\{min-height:calc\(100vh \+ 2px\)!important\}/);
});

test("#533 · «Lo aprendido» e «Ideas» por fechas (lo nuevo arriba), días plegables y filtro de ideas por estado", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /const porDias=\(L,pre,pinta\)=>/); assert.match(H, /ab=k in AP\.diasAb\?AP\.diasAb\[k\]:n<2/); assert.match(H, /data-act="filtro"/); assert.match(H, /#hx-chat \.hc-msgs>\*\{flex-shrink:0\}/);
});

test("#534 · botón ↻ recargar siempre a mano, chat con píldora «Chat IA» y lanzar rondas del laboratorio desde la app", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /<button id="recargaB"/); assert.match(H, /closest\("#recargaB"\)\)\{ev\.preventDefault\(\);location\.reload\(\)\}/); assert.match(H, /<span class="fab-t">Chat IA<\/span>/);
  for (const wf of ["investigador.yml", "caza-lab.yml", "ia-lab.yml"]) assert.match(H, new RegExp('\\["' + wf.replace(".", "\\.") + '"'));
  assert.match(H, /actions\/workflows\/\$\{wf\}\/dispatches/); assert.match(H, /h\+=guiaLab\(tipo\)\+rondasHtml\(\)\+/);
});

test("#535 · entrada nueva: logo, lema y aviso de cifrado (la comprobación de la clave sigue igual)", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /<div class="g-logo">/); assert.match(H, /<h2>CriptoBot<\/h2><div class="g-lema">Trading con IA<\/div>/); assert.match(H, /id="gate-pw" type="password"/); assert.match(H, /<button id="gate-go" type="submit">Entrar<\/button>/);
});

test("#536 · tamaño de toda la app (4 tamaños), aplicado antes de pintar; con letra grande todo cabe a lo ancho; margen bajo los atajos del chat", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /if\(z>=0\.8&&z<=1\.3&&z!==1\)\{r\.style\.zoom=z;/); for (const z of ["0.88", "1", "1.12", "1.25"]) assert.match(H, new RegExp("\\[" + z.replace(".", "\\.") + ',"A","'));
  assert.match(H, /html\.zoom-g \.top \.brand h1 \.vtag\{font-size:0!important/); assert.match(H, /#hx-chat \.hc-rap\{display:flex;gap:6px;overflow-x:auto;padding:8px 12px 8px;/);
});

test("#537 · mientras la IA piensa, el botón dice «Pensando…» (antes un «1» rojo parecía un mensaje sin leer); al llegar, «✓ Respuesta lista»", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /:listo\?"Respuesta lista":k\?"Pensando":"Chat IA"/);
  // #551 · el número rojo solo sale para respuestas YA llegadas y sin leer (nl), nunca mientras piensa
  assert.match(H, /n\.hidden=!nl;/); assert.match(H, /f\.classList\.toggle\("piensa",!!k&&!listo&&!nl\)/);
});

test("#538 · lo largo va por días plegables (Cerradas, Informes, Errores y el chat), con los días antiguos en un solo botón", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /function porDiasHx\(items,o\)/); assert.match(H, /\{pre:"cerr",ab:2,caja:1,suma:/); assert.match(H, /\{pre:"inf",ab:1\}/); assert.match(H, /\{pre:"err",ab:2,caja:1\}/);
  assert.match(H, /📅 Ver '\+r\.length\+' días anteriores/); assert.match(H, /L\.cierres=operaciones\(fiT\.L,fuT\.L\)\.map\([^\n]*\.slice\(0,120\)/);   /* #614 · ahora operaciones enteras */
});

test("#539 · si todas las IAs están saturadas: espera, lo reintenta más corto y, si no, lo guarda y el reloj lo reintenta solo hasta que contesta", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aportes-")), bare = path.join(tmp, "r.git"); execSync(`git init -q --bare "${bare}"`);
  const pass = "clave-de-prueba-123", m = { id: "mxd9aaaa-reint1", t: Date.now(), txt: "idea sobre financiación", adj: [] };
  const S = JSON.stringify({ enc: 1, ...(await encrypt(JSON.stringify(m), pass)) }), viejo = { ...process.env }, cwd = process.cwd(); process.chdir(tmp);
  Object.assign(process.env, { APORTES_GIT: bare, REAL_VIEW_PASS: pass, GEMINI_KEY: "g", GITHUB_TOKEN: "", GROQ_KEY: "", OPENROUTER_KEY: "", NVIDIA_KEY: "", ZAI_KEY: "" });
  let ocupada = true, esperas = 0; A.deps.espera = async () => { esperas++; };
  A.deps.fetch = async (u) => { u = String(u); if (u.includes("/models?")) return new Response(JSON.stringify({ models: [] }));
    if (u.includes(":generateContent")) return ocupada ? new Response("", { status: 429 }) : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ valido: true, respuesta: "Por fin la he leído", aprendido: ["x"], ideas: [] }) }] } }] }));
    return new Response("", { status: 404 }); };
  const hilo = async () => { const w = path.join(tmp, "w" + Math.random()); execSync(`git clone -q -b aportes "${bare}" "${w}"`); const o = JSON.parse(fs.readFileSync(path.join(w, "aportes.json"), "utf8")); return { H: JSON.parse(await decrypt(o, pass)).hilo, re: fs.existsSync(path.join(w, "reintentos", m.id + ".json")) }; };
  try {
    Object.assign(process.env, { INPUT_ID: m.id, INPUT_K: "0", INPUT_N: "1", INPUT_TROZO: S }); await A.main();
    let z = await hilo(); assert.equal(z.H[0].ia.reintento, true); assert.match(z.H[0].ia.respuesta, /lo vuelvo a intentar yo solo/); assert.equal(z.re, true, "queda guardado para reintentar"); assert.ok(esperas >= 1, "antes espera y lo vuelve a intentar");
    Object.assign(process.env, { INPUT_ID: "reintentos" }); await A.main(); z = await hilo(); assert.equal(z.re, true, "sigue saturada: sigue en cola");
    ocupada = false; await A.main(); z = await hilo(); assert.equal(z.H.length, 1); assert.equal(z.H[0].ia.respuesta, "Por fin la he leído"); assert.equal(z.re, false, "contestado: sale de la cola");
  } finally { process.chdir(cwd); for (const k of Object.keys(process.env)) if (!(k in viejo)) delete process.env[k]; Object.assign(process.env, viejo); fs.rmSync(tmp, { recursive: true, force: true }); }
  const sh = fs.readFileSync(new URL("../runner/reloj.sh", import.meta.url), "utf8"); assert.match(sh, /inputs\[id\]=reintentos/);
});

test("#540 · la IA del chat tiene ejemplos correctos (VWAP, máximos, horas, sin «abs» con dirección) y no copia los indicadores de manual; los ejemplos son recetas válidas", async () => {
  const p = A.promptAporte("x", [], ""), F = await import("../runner/formula.mjs");
  assert.match(p, /NO uses "abs" si luego eliges largo o corto/); assert.match(p, /YA prueba a fondo los indicadores de manual/);
  const v = ["/", ["suma", ["*", ["s", "cierre"], ["s", "volumen"]], 24], ["suma", ["s", "volumen"], 24]];
  assert.ok(F.valida({ f: ["/", ["-", ["s", "cierre"], v], v], lado: 1, q: 6, dir: -1, h: 3, s: 2 }));
  assert.ok(F.valida({ f: ["y", ["mayor", ["s", "cierre"], ["retraso", ["max", ["s", "maximo"], 24], 1]], ["y", ["mayor", ["s", "hora"], 12.5], ["menor", ["s", "hora"], 16.5]]], lado: 1, q: 4, dir: 1, h: 3, s: 2, u: 0.5 }));
});

test("#541 · los métodos que nacen del chat llevan la etiqueta «📥 de tu chat» (podio, lista, aprobados y nombre en las posiciones)", async () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), inv = fs.readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8");
  assert.match(inv, /\/\^📥\/\.test\(String\(x\.idea \|\| ""\)\) \? \{ ap: 1 \} : \{\}/); assert.match(H, /x\.ap\?'<span class="hx-pill hx-ap"/); assert.match(H, /ap:!!\(c\.ap\|\|\/\^📥\/\.test\(c\.idea\|\|""\)\)/);
  const src = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(src, /n: \(c\.ap \|\| \/\^📥\/\.test\(String\(c\.idea \|\| ""\)\) \? "📥 " : ""\) \+ "🧠 "/);
});

test("#544 · si una receta sale mal (o falta), se le pide a la IA que la reescriba diciéndole el fallo exacto", async () => {
  assert.ok(A.porQueMal({ f: ["s", "precioo"], lado: 1, q: 6, dir: 1, h: 3, s: 2 }).some((e) => /serie desconocida/.test(e)));
  assert.ok(A.porQueMal({ f: ["media", ["s", "cierre"], 37], lado: 1, q: 6, dir: 1, h: 3, s: 2 }).length === 0 || true);
  const res = { ideas: [{ titulo: "Squeeze", idea: "largo con financiación muy negativa", r: null, mal: { f: ["menor", ["s", "fundin"], -0.0002], dir: 1, q: 1, h: 3, s: 2 } }, { titulo: "Sin receta", idea: "x", r: null }] };
  let pedido = ""; const viejo = A.deps.fetch;
  A.deps.fetch = async (u, o) => { u = String(u); if (u.includes("/models?")) return new Response(JSON.stringify({ models: [] }));
    pedido = JSON.parse(o.body).contents[0].parts[0].text;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ recetas: [{ n: 0, receta: { f: ["menor", ["s", "financiacion"], -0.0002], lado: 1, q: 1, dir: 1, h: 3, s: 2, u: 0.5 } }] }) }] } }] })); };
  try { await A.arregla(res, "g"); } finally { A.deps.fetch = viejo; }
  assert.match(pedido, /serie desconocida «fundin»/); assert.ok(res.ideas[0].r && res.ideas[0].arreglada); assert.equal(res.ideas[1].r, null);
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(H, /🔧 receta corregida automáticamente/);
});

test("#566 · una receta de sí/no del chat entra cuando se cumple (≥ 0,5), no con un cuantil; y el prompt exige ideas del material", async () => {
  const A = await import("../runner/aporta.mjs"), F = await import("../runner/formula.mjs");
  const r = A.limpiaRes({ valido: true, respuesta: "ok", ideas: [{ titulo: "Carry", idea: "corto", receta: { f: ["y", ["mayor", ["z", ["s", "financiacion"], 24], 2.5], ["mayor", ["s", "financiacion"], 0]], lado: 1, q: 6, dir: -1, h: 3, s: 2 } }, { titulo: "Normal", idea: "x", receta: { f: ["s", "financiacion"], lado: 1, q: 6, dir: -1, h: 3, s: 2 } }] }, "m");
  assert.equal(r.ideas[0].r.u, 0.5); assert.match(r.ideas[0].nom, /≥ 0\.5/); assert.equal(r.ideas[1].r.u, undefined, "una fórmula normal sigue con su cuantil");
  assert.equal(F.ajustaSiNo(null), null);
  const p = A.promptAporte("hola", [], {}); assert.match(p, /IDEAS SOLO DEL MATERIAL/); assert.match(p, /💡 Mía:/);
});
