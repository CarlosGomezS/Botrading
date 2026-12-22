import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ordenEstable } from "../runner/caza-lab.mjs";
import * as HL from "../runner/hl-real.mjs";
const m = (k, calmar) => ({ k, calmar });
test("#685 · orden estable: solo adelanta si su Calmar es ≥ 20 % mejor; los nuevos entran por Calmar con la misma regla", () => {
  const prev = new Map([["a", 0], ["b", 1], ["c", 2]]), k = (L) => L.map((x) => x.k).join("");
  assert.equal(k(ordenEstable([m("b", 3.1), m("a", 3.0), m("c", 1)], prev)), "abc", "b no adelanta a a por décimas");
  assert.equal(k(ordenEstable([m("b", 4), m("a", 3.0), m("c", 1)], prev)), "bac", "b es un 33 % mejor: adelanta");
  assert.equal(k(ordenEstable([m("a", 3), m("b", 2), m("c", 1), m("n", 5)], prev)), "nabc", "un nuevo claramente mejor sube al 1.º");
  assert.equal(k(ordenEstable([m("a", 3), m("b", 2), m("c", 1), m("n", 2.1)], prev)), "abcn".replace("cn", "nc"), "un nuevo un poco mejor que el 3.º no adelanta al 2.º");
});
test("#685 · margen para salir (1,2) y permanencia de 7 días en el laboratorio; el dinero real no suelta el suyo hasta 1,2", () => {
  const L = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(L, /const SALIDA_T = 1\.2, PERMANENCIA_DIAS = 7, ADELANTA = 1\.2/);
  assert.match(L, /if \(gana && r\.okA && r\.okB && \(\+r\.o\.t \|\| 0\) >= SALIDA_T\)/);
  assert.match(L, /if \(gana && Number\.isFinite\(dias\) && dias < PERMANENCIA_DIAS\)/);
  assert.match(L, /!\(x\.cuar && x\.cuar\.n > 0 && x\.cuar\.ret < 0\)/, "si su cartera de 1.000 € pierde, no hay margen");
  assert.match(L, /mem\.aprobadas = ordenEstable\(mem\.aprobadas, prevIdx, ADELANTA/);
  assert.equal(HL.T_SALIDA_REAL, 1.2);
  assert.match(R, /sigue\(listaFijo\) \|\| \(lista\.length \?/);
  const ap = { k: "a", n: "A", g: { a: 0, h: 24 }, o: { n: 90, t: 1.3, pf: 1.3, ret: 0.02, dd: 0.05 }, c2: { ret: 0.01 } };
  assert.equal(HL.cumpleProduccion(ap), false, "uno nuevo con 1,3 no entra");
  assert.equal(HL.cumpleProduccion(ap, { ...HL.CRITERIOS_REAL, t: HL.T_SALIDA_REAL }), true, "pero el que ya sigue, con 1,3, se queda");
});
import { probadoVivo } from "../runner/caza-lab.mjs";
test("#686 · los probados en vivo (cuarentena ganando / 30 días de cartera ficticia ganando) suben por delante; candidatos también sin baile", () => {
  const prev = new Map([["a", 0], ["b", 1], ["v", 2]]), k = (L) => L.map((x) => x.k).join(""), T = (x) => (probadoVivo(x) ? 0 : 1);
  const v = { k: "v", calmar: 0.5, cuar: { ok: true } };
  assert.equal(k(ordenEstable([m("a", 3), m("b", 2), v], prev, 1.2, (x) => x.calmar, T)), "vab", "el que gana en vivo sube al 1.º aunque su Calmar sea menor");
  assert.equal(probadoVivo({ papel: { dias: 31, n: 4, eur: 1040 } }), true); assert.equal(probadoVivo({ papel: { dias: 31, n: 4, eur: 990 } }), false); assert.equal(probadoVivo({ papel: { dias: 10, n: 4, eur: 1100 } }), false);
  const L = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(L, /mem\.casi = ordenEstable\(ok\.sort\(\(a, b\) => notaCasi\(b\) - notaCasi\(a\)\), CASI_IDX0, 1\.2, notaCasi,/);
  assert.match(H, /tipo==="esp"\?\(\+q\.b\.ret\)-\(\+p\.b\.ret\):0\)/, "la app no reordena los candidatos del laboratorio");
});
test("#686 · dinero real: con posiciones abiertas sigue con su método hasta cerrarlas; sin abiertas, el n.º 1", () => {
  const R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(R, /const sigue = \(L0\) => \(fijo && conAbiertas \?/);
  assert.match(R, /x = xs \? xs\[0\] : sigue\(listaFijo\) \|\| \(lista\.length \? sigue\(lista\) \|\| activos\(lista\)\[puesto - 1\]/);
});
test("#688 · el dinero real salta un n.º 1 que no da señales en 14 días (el mercado no le deja); la app lo avisa", () => {
  const L = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(L, /act14: Array\.isArray\(r\.ops\) \? r\.ops\.filter\(\(o\) => o\[0\] >= n - 14 \* 24\)\.length : undefined/);
  assert.match(R, /const activos = \(L0\) => \{ const A = \(L0 \|\| \[\]\)\.filter\(\(z\) => !\(z && Number\.isFinite\(\+z\.act14\) && \+z\.act14 === 0\)\); return A\.length \? A : L0 \|\| \[\]; \};/);
  assert.match(R, /sigue\(lista\) \|\| activos\(lista\)\[puesto - 1\] \|\| activos\(lista\)\[0\]/);
  const activos = (L0) => { const A = (L0 || []).filter((z) => !(z && Number.isFinite(+z.act14) && +z.act14 === 0)); return A.length ? A : L0 || []; };
  assert.deepEqual(activos([{ k: "a", act14: 0 }, { k: "b", act14: 3 }]).map((x) => x.k), ["b"]);
  assert.deepEqual(activos([{ k: "a", act14: 0 }, { k: "b", act14: 0 }]).map((x) => x.k), ["a", "b"], "si ninguno opera, el orden de siempre");
  assert.deepEqual(activos([{ k: "a" }, { k: "b", act14: 3 }]).map((x) => x.k), ["a", "b"], "sin dato, no se salta");
  assert.match(H, /x\.act14===0\?'<div[^']*'?/);
});
test("#689 · «Qué sigue tu dinero» no mezcla el ajuste nuevo con el método de la ronda anterior; texto al día", () => {
  const R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(R, /motorUsado: CTL\.motor \|\| null/);
  assert.match(H, /R&&R\.motorUsado&&R\.motorUsado!==k\.motor\?"⏳ se elige en la próxima ronda/);
  assert.doesNotMatch(H, /aprobó el examen contra la suerte y su cuarentena de 30 días\. Si no hay ninguno, el bot no abre nada/);
});
test("#696 · la app compara cuántas criptos tiene Hyperliquid con las que usa el laboratorio y dice si hay que bajar", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), C = fs.readFileSync(new URL("../runner/caza-hl.mjs", import.meta.url), "utf8"), L = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(C, /const resumen = \{ total: U0\.length, dentro: U\.length, esperan,/);
  assert.match(L, /universo: D\.resumen \|\| null/);
  assert.match(H, /\["descarga-hl\.yml","📥 Bajar criptos nuevas"/);
  assert.match(H, /UV\.esperan>0\?'⚠️ Hyperliquid tiene/);
});
test("#697 · rondas: una cancelada por la cola no sale como «falló» y «pending» es «en cola»", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /z=R\.find\(q=>q\.conclusion!=="cancelled"&&q\.conclusion!=="skipped"\)\|\|R\[0\]/);
  assert.match(H, /enMarcha=z&&\/\^\(in_progress\|queued\|pending\|waiting\|requested\)\$\/\.test\(z\.st\)/);
});
test("#698 · acceso a todo el ancho (sin bandas en el APK) y loader con el icono dibujándose", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /#gate:before\{[^}]*center 8%\/100% auto no-repeat/);
  assert.doesNotMatch(H, /min\(460px,100vw\) auto no-repeat/);
  assert.match(H, /<div id="cargabar"[^>]*><svg class="cb-dib"/);
  assert.match(H, /@keyframes cbDib/);
  assert.match(H, /prefers-reduced-motion:reduce\)\{\.cb-dib/);
});
test("#699 · Informes: «dónde mira» con más contraste y los cambios de podio no salen como errores; Ajustes con el texto al día", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /const tipoL=x=>\/sale del podio\|nuevo método en el puesto/);
  assert.match(H, /const colT=\{podio:"var\(--hxt\)",mira:"#0284c7",/);
  assert.doesNotMatch(H, /aprobados y con 30 días de cuarentena\)\. Si no hay ninguno, no abre nada/);
});
test("#700 · Ajustes pulido: botones de acceso en rejilla de 2, ✖ del PIN en su fila, selector de archivo con estilo; Telegram sin red = aviso", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8"), C = fs.readFileSync(new URL("../runner/comprueba-claves.mjs", import.meta.url), "utf8");
  assert.match(H, /class="hx-acc" style="display:grid;grid-template-columns:1fr 1fr/);
  assert.match(H, /id="hx-pin-del" title="Quitar el PIN"[^>]*flex:none;width:46px/);
  assert.match(H, /<label class="hx-btn hx-file" data-nobusy[^>]*><input type="file"[^>]*id="hx-impf"/);
  assert.match(H, /como mucho <b>5 cortos<\/b> a la vez/);
  assert.match(C, /x\.err \? R\("aviso", "no se pudo conectar con Telegram/);
});
test("#703 · el loader va en el centro de la pantalla y grande; la barra antigua no se dibuja", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /#cargabar\{left:50%!important;right:auto!important;top:50%!important;bottom:auto!important;width:112px!important;height:112px!important/);
  assert.match(H, /#cargabar\.on\{transform:translate\(-50%,-50%\) scale\(1\)\}/);
  assert.match(H, /#cargabar::before\{display:none!important\}/);
});
test("#707 · la posición dice cuánto lleva y cuánto le queda como mucho; el podio con trailing sale en el orden que sigue el dinero real", () => {
  const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const src = H.match(/const durTxt=ms=>\{[^\n]*\};/)[0] + "\n" + H.match(/const tiempoPos=\(q,k\)=>\{[^\n]*\};/)[0];
  const f = new Function(src + ";return{durTxt,tiempoPos}")();
  assert.equal(f.durTxt(4 * 3600e3 + 18 * 60e3), "4 h 18 min"); assert.equal(f.durTxt(29 * 864e5 + 20 * 3600e3), "29 d 20 h");
  const x = f.tiempoPos({ desde: Date.now() - 4 * 3600e3, tr: 2 }, { motor: "trailing" }); assert.match(x, /abierta hace <b>4 h/); assert.match(x, /sin hora fija/); assert.match(x, /quedan 29 d 20 h/);
  assert.doesNotMatch(f.tiempoPos({ desde: Date.now() - 1, tr: 3 }, { motor: "tendencia" }), /como mucho/, "la tendencia lenta no tiene tope");
  assert.equal(f.tiempoPos({}, {}), "");
  assert.match(H, /tiempoPos\(q,k\)\+'<span>'\+\(q\.trPx>0\?/);
  assert.doesNotMatch(H.slice(H.indexOf("aprT=[...aprAll.filter(esTr),"), H.indexOf("/* #636/#652")), /\.sort\(/);
});
