// v1.0 · 💧 la app es SOLO de Hyperliquid (27/11/2026)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"), WF = (f) => new URL("../.github/workflows/" + f, import.meta.url);

test("menú de 4 pantallas: Real, Laboratorio, Informes y Ajustes (todo de Hyperliquid)", () => {
  assert.match(H, /const TABS=\[\["hxreal","real","Real"\],\["hxmer","mer","Mercado"\],\["hxres","res","Resultados"\],\["hxlab","lab","Laboratorio"\],\["hxag","ag","Agente"\],\["hxinf","inf","Informes"\],\["hxaj","aj","Ajustes"\]\]/);
  for (const f of ["function real\\(\\)", "function lab\\(\\)", "function informes\\(\\)", "function ajustes\\(\\)"]) assert.match(H, new RegExp(f));
});
test("Real en vivo: valor, ganado, libre y por posición largo/corto, entrada, precio ahora, stop, cierre y método", () => {
  for (const t of ["En vivo", "Ganado total", "Libre", "▲ LARGO · gana si sube", "▼ CORTO · gana si baja", "entrada ", "ahora <b", "🛑 ", "⏱ cierra", "🧪 "]) assert.ok(H.includes(t), t);
  assert.match(H, /hlI\(\{type:"clearinghouseState",user:w\}\),hlI\(\{type:"allMids"\}\),hlI\(\{type:"frontendOpenOrders",user:w\}\)/);
  assert.match(H, /\},5000\);/);
});
test("Laboratorio: podio de 3, puestos 4.º–6.º y los 10 candidatos aún no aprobados (#637)", () => { assert.match(H, /🐢 Candidatos con trailing/); assert.match(H, /🏆 Puestos 4\.º a 6\.º/); assert.match(H, /\.slice\(0,10\)/); assert.match(H, /pod=aprC\.slice\(0,3\)/); });
test("Informes (#493): solo «Qué hace» y «Errores»; las claves se ven en Ajustes", () => {
  assert.match(H, /\[\["act","🔎 Qué hace"\],\["err","❌ Errores"\]\]/);
  assert.match(H, /function lineasBot\(\)/); assert.match(H, /🔎 dónde mira · 🟢 entra · ⏸ no entra \(y por qué\)/);
  for (const k of ["HL_WALLET", "HL_AGENT_KEY", "TELEGRAM_TOKEN", "TELEGRAM_CHAT"]) assert.ok(H.includes('["' + k + '"'), k);
});
test("#803 · la app ya no ofrece «Recargar» (con trailing no hacía nada) y explica qué pasa con el dinero nuevo; el ajuste guardado se sigue leyendo como sí/no", () => { assert.doesNotMatch(H, /data-hlset="recarga:/); assert.match(H, /Lo que ya tengas abierto se queda como está/); assert.match(H, /key==="esp"\|\|key==="recarga"\?v==="true"/); });
test("el bot ya no ejecuta Bitvavo ni OKX y sus flujos se han borrado", () => {
  const Y = readFileSync(WF("meme.yml"), "utf8"); assert.doesNotMatch(Y, /node runner\/bitvavo\.mjs/); assert.doesNotMatch(Y, /BITVAVO_KEY|OKX_KEY/);
  for (const f of ["cripto-ctl.yml", "cripto-lab.yml", "examen-largo.yml", "memes-bv.yml", "caza.yml", "velas-1m.yml"]) assert.ok(!existsSync(WF(f)), f);
  const V = readFileSync(new URL("../runner/vigia.sh", import.meta.url), "utf8"); assert.doesNotMatch(V, /bitvavo\.json/);
});
test("#489 · siempre se entra en 💧 Real y lo antiguo nunca se ve (ni aunque algo antiguo intente abrirlo)", () => {
  assert.match(H, /\.tab:not\(\[id\^="t-hx"\]\)\{display:none!important\}/);
  assert.match(H, /window\.go=function\(t\)\{ir\(\/\^hx\/\.test\(t\)\?t:\(MAPA\[t\]\|\|"hxreal"\)\)\}/);
  assert.match(H, /function arranca\(\)\{try\{envuelve\(\)\}catch\(e\)\{globalThis\.__errC&&__errC\(e\)\}monta\(\);ir\("hxreal"\)/);
});
test("#490 · Real empieza por la gráfica de la cuenta con rangos 24H/7D/30D/TODO (Hyperliquid «portfolio»)", () => {
  assert.match(H, /const RG=\[\["day","24H"\],\["week","7D"\],\["month","30D"\],\["allTime","TODO"\]\]/);
  assert.match(H, /hlI\(\{type:"portfolio",user:w\}\)/); assert.match(H, /addAreaSeries/);
  assert.match(H, /el\.innerHTML='<div class="hx-top">/);
});
test("#491 · gráfica fiable (Valor/Ganancia, ejes, puntos en vivo), y laboratorio cada 4 h", () => {
  assert.match(H, /\[\["val","Valor"\],\["pnl","Ganancia"\]\]/); assert.match(H, /rightPriceScale:\{visible:true/); assert.match(H, /X\.vivoPts=\(X\.vivoPts\|\|\[\]\)\.concat/);
  const Rl = readFileSync(new URL("../runner/reloj.sh", import.meta.url), "utf8"); assert.match(Rl, /\$\(\(H % 4\)\) -eq 3 \]; then lanza caza-lab\.yml/);
});
test("#495 · 📊 Resultados (operaciones desde los fills, aciertos, calendario, meses, método frente a examen) y en Real 🛡️ riesgo y 📡 radar", () => {
  for (const f of ["function operaciones\\(fills,fund\\)", "function stats\\(L\\)", "function resultados\\(\\)", "Por cada \\$1 perdido", "Calendario", "Por meses", "real · examen", "🛡️ Riesgo", "Si saltan todos los stops", "Freno de emergencia", "📡 Radar"]) assert.match(H, new RegExp(f), f);
});

test("#499 · 🌡️ Mercado (régimen, BTC en velas, termómetro, qué ve el bot, lo que más se mueve), 💸 costes en Resultados y 🛑 control en Real", () => {
  assert.match(H, /function mercado\(\)/); assert.match(H, /type:"metaAndAssetCtxs"/); assert.match(H, /type:"candleSnapshot"/); assert.match(H, /addCandlestickSeries/);
  assert.match(H, /🤖 Tu bot ahora/); assert.match(H, /Lo que más se mueve/); assert.match(H, /Termómetro/);
  assert.match(H, /type:"userFunding"/); assert.match(H, /💸 Costes/); assert.match(H, /Te queda/);
  assert.match(H, /class="hx-ctl"/); for (const v of ["on", "pausa", "parado"]) assert.ok(H.includes('["' + v + '",'), v);
  assert.match(H, /data-hlset="estado:'\+v\+'"/, "usa el mismo cambio de estado de siempre (con confirmación al cerrar todo)");
});
test("#513 · el podio llama «últimos 6 meses» a lo que son 6 meses, y enseña aparte el examen oculto de 3 meses", () => {
  assert.doesNotMatch(H, />examen oculto<\/div><\/div><\/div>'\+/); assert.match(H, /últimos 6 meses(<\/div>|"\)\+'<\/div>)/);   /* #581 · en el podio especulativo el número grande es el examen oculto */ assert.match(H, /examen oculto \(3 meses\)/);
  assert.match(readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), /a: r\.a, b: r\.b, t: r\.t, o: r\.o, tb: new Date\(\)\.toISOString\(\) \}/);
});
