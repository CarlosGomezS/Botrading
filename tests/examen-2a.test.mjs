// v2.0 · #571 · FASE 2A · examen nuevo (congelación previa, examen hacia delante de un solo uso) y la puerta del bot real (decisión 1A).
// Auditoría pedida por el usuario: 7 pruebas + las comprobaciones del dinero real.
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
process.env.GITHUB_TOKEN = "tok-de-prueba";
process.env.GITHUB_REPOSITORY = "prueba/repo";
process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba";
process.env.HL_AGENT_KEY = "1".repeat(64);
process.env.HL_WALLET = "0x" + "b".repeat(40);
const EX = await import("../runner/examen.mjs");
const { HL, H, mundo, conecta, abiertas, aperturas, silencio, otraHora } = await import("./hl-mundo.mjs");
const DIA = 864e5;

// ---------- utilidades ----------
const horas = (desde, hasta) => { const T = []; for (let t = Math.floor(desde / H) * H; t <= hasta; t += H) T.push(t); return T; };
const G = { a: 0, b: null, f: "sin filtro", h: 24, sl: 0.05 };
const cand = (k = "m1", extra = {}) => ({ k, g: { ...G }, n: "método " + k, huella: "huella-" + k, nota: 0.5, ...extra });
const BUENA = { n: 45, ret: 0.12, pf: 1.4, t: 3.4, dd: 0.08, c2ret: 0.05, tardeRet: 0.03 };
// una aprobación de verdad, hecha con el propio protocolo: congelada hace 100 días y examinada hace 5
function aprobacion(k = "m1", { ahoraEx = Date.now() - 5 * DIA, medida = BUENA, g = G, n = "método " + k } = {}) {
  const t0 = ahoraEx - 95 * DIA, c = EX.congela({ k, g, n, huella: "h", ahora: t0, datosHasta: t0 - H });
  const e = EX.examina(c, { ahora: ahoraEx, T: horas(t0 - 10 * DIA, ahoraEx), medir: () => medida, reconstruye: () => ({ huella: "h" }) });
  return { congelado: c, resultado: e.resultado }; }
const doc = (...a) => ({ protocolo: EX.PROTOCOLO, t: new Date().toISOString(), aprobadas: a });

test("#571 · 2A · umbrales del examen nuevo: los mismos que el examen de siempre, nunca más laxos", async () => {
  const LAB = await import("../runner/caza-lab.mjs");
  assert.ok(EX.CRITERIOS.n >= LAB.OOS_N && EX.CRITERIOS.t >= LAB.OOS_T && EX.CRITERIOS.pf >= 1 && EX.CRITERIOS.ddMax <= 0.3);
  assert.equal(EX.veredicto(BUENA).estado, EX.AP);
  assert.equal(EX.veredicto({ ...BUENA, n: 29 }).estado, EX.EI, "pocas operaciones: ni ganadora ni perdedora");
  for (const m of [{ t: 2.99 }, { ret: -0.01 }, { pf: 0.99 }, { dd: 0.3 }, { c2ret: -0.001 }, { t: NaN }, { tardeRet: -0.001 }, { tardeRet: undefined }]) assert.equal(EX.veredicto({ ...BUENA, ...m }).estado, EX.SU, JSON.stringify(m));
  assert.equal(EX.veredicto(null).estado, EX.EI);
});

test("#571 · 2A · AUDITORÍA 5 · candidato sin congelar → no puede examinarse (ni con el sello roto)", async () => {
  const ahora = Date.now(), T = horas(ahora - 200 * DIA, ahora), med = () => { throw new Error("no debería medirse"); };
  assert.match(EX.examina({ k: "x", g: G, n: "x" }, { ahora, T, medir: med, reconstruye: () => ({}) }).error, /congelada/);
  const c = EX.congela({ ...cand(), ahora: ahora - 100 * DIA, datosHasta: ahora - 100 * DIA });
  assert.match(EX.examina({ ...c, g: { ...G, h: 48 } }, { ahora, T, medir: med, reconstruye: () => ({}) }).error, /sello/, "cambiar la estrategia después de congelarla rompe el sello");
  assert.match(EX.examina({ ...c, examen: { ...c.examen, desde: new Date(ahora - 300 * DIA).toISOString() } }, { ahora, T, medir: med, reconstruye: () => ({}) }).error, /sello/, "ni la ventana");
  // la ronda solo examina lo que está congelado en el registro: los candidatos de hoy se congelan, NO se examinan
  const A = EX.almacenMemoria(); let medidas = 0; const r = await EX.rondaExamenes({ almacen: A, ahora, T, candidatos: [cand("a"), cand("b")], medir: () => (medidas++, BUENA), reconstruye: () => ({ huella: "huella-a" }) });
  assert.equal(medidas, 0); assert.equal(r.examinados.length, 0); assert.equal(r.congelados.length, 2);
  // un congelado manipulado dentro del registro: no se examina y cuenta como dañado
  const ruta = [...A.F.keys()][0], j = JSON.parse(A.F.get(ruta)); j.examen.hasta = new Date(ahora - DIA).toISOString(); A.F.set(ruta, JSON.stringify(j));
  const r2 = await EX.rondaExamenes({ almacen: A, ahora: ahora + 200 * DIA, T: horas(ahora - 10 * DIA, ahora + 200 * DIA), candidatos: [], medir: () => (medidas++, BUENA), reconstruye: () => ({ huella: "huella-b" }) });
  assert.ok(r2.corruptos >= 1); assert.equal(r2.examinados.length, 1, "solo el que está bien sellado"); assert.equal(medidas, 1);
});

test("#571 · 2A · la ventana del examen es POSTERIOR a congelar (datos que aún no existían) y solo se examina cuando ha terminado", () => {
  const ahora = Date.UTC(2026, 11, 1, 10, 30), c = EX.congela({ ...cand(), ahora, datosHasta: ahora - H });
  assert.ok(Date.parse(c.examen.desde) >= ahora + EX.EMBARGO_H * H); assert.equal(Date.parse(c.examen.hasta) - Date.parse(c.examen.desde), EX.DIAS_EXAMEN * DIA);
  assert.ok(EX.congeladoOk(c));
  const T = horas(ahora - 100 * DIA, ahora + 50 * DIA); assert.equal(EX.examina(c, { ahora: ahora + 50 * DIA, T, medir: () => BUENA, reconstruye: () => ({ huella: "huella-m1" }) }).pendiente, true, "antes de que acabe la ventana: no se examina");
  // la medida usa SOLO la ventana [desde, hasta)
  let ventana = null; const T2 = horas(ahora - 100 * DIA, ahora + 120 * DIA), e = EX.examina(c, { ahora: ahora + 120 * DIA, T: T2, medir: (R, i0, i1) => ((ventana = [T2[i0], T2[i1]]), BUENA), reconstruye: () => ({ huella: "huella-m1" }) });
  assert.deepEqual(ventana, [Date.parse(c.examen.desde), Date.parse(c.examen.hasta)]); assert.equal(e.resultado.estado, EX.AP);
  // si el código o la definición cambian, no es la misma estrategia
  assert.equal(EX.examina(c, { ahora: ahora + 120 * DIA, T: T2, medir: () => BUENA, reconstruye: () => ({ huella: "otra" }) }).resultado.estado, EX.NR);
});

test("#571 · 2A · AUDITORÍA 4 · datos con fechas futuras: ni se congela ni se examina, y nunca cambian lo congelado", async () => {
  const ahora = Date.now();
  assert.throws(() => EX.congela({ ...cand(), ahora, datosHasta: ahora + 3 * H }), /fechas futuras/);
  const A = EX.almacenMemoria(), log = []; const r = await EX.rondaExamenes({ almacen: A, ahora, T: horas(ahora - 100 * DIA, ahora + 5 * H), candidatos: [cand()], medir: () => BUENA, reconstruye: () => null, log: (t) => log.push(t) });
  assert.equal(r.congelados.length, 0); assert.ok(log.some((t) => /fechas futuras/.test(t)));
  const c = EX.congela({ ...cand(), ahora: ahora - 100 * DIA, datosHasta: ahora - 100 * DIA });
  assert.match(EX.examina(c, { ahora, T: horas(ahora - 120 * DIA, ahora + 10 * H), medir: () => BUENA, reconstruye: () => ({ huella: "huella-m1" }) }).error, /fechas futuras/);
  // lo congelado solo depende de la estrategia y del momento de congelar: los datos que lleguen después no lo cambian
  const c1 = EX.congela({ ...cand(), ahora, datosHasta: ahora - H }), c2 = EX.congela({ ...cand(), ahora, datosHasta: ahora - H }); assert.equal(c1.sello, c2.sello);
  // y alterar los precios DESPUÉS de la ventana no cambia el resultado (solo se mide [desde, hasta))
  const T = horas(ahora - 100 * DIA, ahora), medirCon = (fut) => (R, i0, i1) => ({ ...BUENA, n: i1 - i0 > 0 ? 45 : 0, ret: 0.12 + (fut && i1 > T.length ? 1 : 0) });
  const e1 = EX.examina(c, { ahora, T, medir: medirCon(false), reconstruye: () => ({ huella: "huella-m1" }) }), e2 = EX.examina(c, { ahora, T, medir: medirCon(true), reconstruye: () => ({ huella: "huella-m1" }) });
  assert.deepEqual(e1.resultado.medida, e2.resultado.medida);
});

test("#571 · 2A · AUDITORÍA 3 · un candidato ya examinado NO se vuelve a examinar; un suspendido no se vuelve a congelar", async () => {
  const t0 = Date.now() - 100 * DIA, A = EX.almacenMemoria(); let medidas = 0;
  await EX.rondaExamenes({ almacen: A, ahora: t0, T: horas(t0 - 50 * DIA, t0), candidatos: [cand("a"), cand("b")], medir: () => BUENA, reconstruye: () => null });
  const ahora = Date.now(), T = horas(t0 - 50 * DIA, ahora), rec = (c) => ({ huella: c.huella }), med = (R) => (medidas++, R.huella === "huella-a" ? BUENA : { ...BUENA, t: 0.4 });
  const r1 = await EX.rondaExamenes({ almacen: A, ahora, T, candidatos: [cand("a"), cand("b")], medir: med, reconstruye: rec });
  assert.equal(medidas, 2); assert.deepEqual(r1.examinados.map((x) => x.estado).sort(), [EX.AP, EX.SU]);
  assert.deepEqual(r1.congelados.map((x) => x.n), ["método a"], "la aprobada puede renovarse con un examen NUEVO (datos nuevos); la suspendida, nunca");
  const antes = new Map(A.F);
  const r2 = await EX.rondaExamenes({ almacen: A, ahora: ahora + H, T, candidatos: [cand("a"), cand("b")], medir: med, reconstruye: rec });
  assert.equal(medidas, 2, "no se mide otra vez"); assert.equal(r2.examinados.length, 0);
  for (const [k, v] of antes) assert.equal(A.F.get(k), v, "nada de lo guardado cambia");
  assert.deepEqual(r2.congelados, [], "ni se duplica la renovación (ya tiene un examen abierto) ni vuelve la suspendida");
  assert.equal(r2.aprobaciones.aprobadas.length, 1);
});

test("#571 · 2A · como mucho 5 congelaciones por semana (cada una es una prueba más contra la suerte)", async () => {
  const A = EX.almacenMemoria(), ahora = Date.now(), T = horas(ahora - 50 * DIA, ahora), L = Array.from({ length: 9 }, (_, i) => cand("c" + i));
  const r = await EX.rondaExamenes({ almacen: A, ahora, T, candidatos: L, medir: () => BUENA, reconstruye: () => null }); assert.equal(r.congelados.length, EX.MAX_CONGELA_SEMANA);
  const r2 = await EX.rondaExamenes({ almacen: A, ahora: ahora + 3 * H, T, candidatos: L, medir: () => BUENA, reconstruye: () => null }); assert.equal(r2.congelados.length, 0);
});

test("#571 · 2A · AUDITORÍA 7 · relanzar la ejecución (o dos a la vez) no duplica ni modifica exámenes — con un registro git de verdad", { timeout: 120000 }, async () => {
  const RG = await import("../runner/registro.mjs"), dir = mkdtempSync(path.join(tmpdir(), "exa-")), bare = path.join(dir, "r.git"), cwd = process.cwd();
  execSync(`git init -q --bare "${bare}"`); process.chdir(dir);
  try { const A = RG.almacenGit({ url: bare, espera: async () => {} }), t0 = Date.now() - 100 * DIA, T0 = horas(t0 - 30 * DIA, t0);
    const [a, b] = await Promise.all([0, 1].map(() => EX.rondaExamenes({ almacen: A, ahora: t0, T: T0, candidatos: [cand("a")], medir: () => BUENA, reconstruye: () => null })));
    let L = await A.lista(); assert.equal(L.congelados.length, 1, "dos ejecuciones a la vez: un solo congelado"); assert.equal(a.congelados.length + b.congelados.length >= 1, true);
    const ahora = Date.now(), T = horas(t0 - 30 * DIA, ahora);
    await EX.rondaExamenes({ almacen: A, ahora, T, candidatos: [], medir: () => BUENA, reconstruye: (c) => ({ huella: c.huella }) });
    L = await A.lista(); assert.equal(L.resultados.length, 1); const r0 = JSON.stringify(L.resultados[0]);
    // relanzar: con otra hora y con otra medida (si se repitiera, saldría distinto): no cambia nada
    const r2 = await EX.rondaExamenes({ almacen: A, ahora: ahora + 2 * H, T, candidatos: [], medir: () => ({ ...BUENA, ret: -0.5 }), reconstruye: (c) => ({ huella: c.huella }) });
    L = await A.lista(); assert.equal(L.resultados.length, 1); assert.equal(JSON.stringify(L.resultados[0]), r0); assert.equal(r2.examinados.length, 0);
    // y escribir a mano encima de un resultado: escribeUnaVez no lo toca
    const w = await A.escribeUnaVez(EX.rutaResultado(L.congelados[0].id), { falso: 1 }); assert.equal(w.existia, true);
    L = await A.lista(); assert.equal(JSON.stringify(L.resultados[0]), r0);
    const hist = execSync(`git --git-dir="${bare}" log --oneline registro`, { encoding: "utf8" }).trim().split("\n"); assert.equal(hist.length, 2, "dos escrituras en total: congelar y examinar");
  } finally { process.chdir(cwd); rmSync(dir, { recursive: true, force: true }); }
});

test("#571 · 2A · AUDITORÍA 6 · registro de aprobaciones corrupto o dudoso → NO hay aprobación", () => {
  const ok = aprobacion(); assert.equal(EX.validaAprobaciones(doc(ok)).lista.length, 1, "control: la buena vale");
  const mal = (f) => { const a = JSON.parse(JSON.stringify(ok)); f(a); return EX.validaAprobaciones(doc(a)).lista.length; };
  for (const j of [null, "x", 5, {}, { protocolo: "otro", aprobadas: [ok] }, { protocolo: EX.PROTOCOLO, aprobadas: "x" }, { protocolo: EX.PROTOCOLO }]) assert.equal(EX.validaAprobaciones(j).lista.length, 0, JSON.stringify(j));
  assert.equal(mal((a) => { a.congelado.g.h = 48; }), 0, "estrategia cambiada después del examen");
  assert.equal(mal((a) => { a.resultado.estado = "SUSPENDIDO"; }), 0, "resultado manipulado (sello)");
  assert.equal(mal((a) => { a.resultado = EX.sella({ ...a.resultado, estado: "SUSPENDIDO" }); }), 0, "suspendido");
  assert.equal(mal((a) => { a.resultado = EX.sella({ ...a.resultado, medida: { ...a.resultado.medida, t: 1.2 } }); }), 0, "dice APROBADO pero sus cifras no cumplen: no vale");
  assert.equal(mal((a) => { a.resultado = EX.sella({ ...a.resultado, vigenteHasta: new Date(Date.now() - 1000).toISOString() }); }), 0, "caducada");
  assert.equal(mal((a) => { a.resultado = EX.sella({ ...a.resultado, vigenteHasta: new Date(Date.now() + 900 * DIA).toISOString() }); }), 0, "vigencia inventada");
  assert.equal(mal((a) => { a.resultado = EX.sella({ ...a.resultado, t: a.congelado.t }); }), 0, "examinada antes de terminar su ventana");
  assert.equal(mal((a) => { a.resultado = EX.sella({ ...a.resultado, selloCongelado: "0".repeat(64) }); }), 0, "de otro congelado");
  assert.equal(mal((a) => { a.congelado = EX.sella({ ...a.congelado, examen: { ...a.congelado.examen, desde: a.congelado.t } }); a.resultado = EX.sella({ ...a.resultado, selloCongelado: a.congelado.sello }); }), 0, "ventana que no es posterior a congelar");
  assert.equal(mal((a) => { delete a.resultado; }), 0, "sin examen");
  /* #578 · auditoría #577: una entrada rota hace dudoso TODO el documento → ERROR (no se abre nada); caducar no es estar roto */
  const r1 = EX.validaAprobaciones(doc(ok, { basura: 1 })); assert.equal(r1.estado, "ERROR"); assert.equal(r1.lista.length, 0);
  assert.equal(EX.validaAprobaciones(doc(ok)).estado, "OK"); assert.equal(EX.validaAprobaciones(doc()).estado, "SIN_APROBADAS"); assert.equal(EX.validaAprobaciones(null).estado, "ERROR");
  const cad = JSON.parse(JSON.stringify(ok)); cad.resultado = EX.sella({ ...cad.resultado, vigenteHasta: new Date(Date.now() - 1000).toISOString() }); assert.equal(EX.validaAprobaciones(doc(cad)).estado, "SIN_APROBADAS");
});

// ---------- el bot real ----------
const met = { k: "m1", n: "método m1", g: { a: 0, b: null, f: "sin filtro", h: 0, sl: 0.08, tr: 3 }, o: { n: 40, t: 3.2, pf: 1.5, ret: 0.12, dd: 0.12 }, c2: { ret: 0.05 }, is: { dd: 0.12 } };
const ronda = async (o) => { const W = mundo({ lab: { aprobadas: [{ ...met, cuar: { ok: true } }], criptos: ["BTC", "ETH", "SOL"] }, quiere: [{ c: "BTC", dir: 1, atr: 0.03 }], ...o }); conecta(W); HL.deps.metodo = null; await silencio(() => HL.ronda()); return W; };

test("#572 · BOT · primero la aprobación demostrada; si no hay, el podio como antes; un error en las aprobaciones nunca cuenta como aprobado", async () => {
  const conPodio = { lab: { aprobadas: [{ ...met, cuar: { ok: true } }], criptos: ["BTC", "ETH", "SOL"] } }, sinPodio = { lab: { aprobadas: [], criptos: ["BTC", "ETH", "SOL"] } };
  assert.equal(aperturas(await ronda({ ...sinPodio })).length, 0, "sin aprobaciones y sin podio listo: no abre");
  assert.equal(aperturas(await ronda({ ...conPodio })).length, 1, "#572 · decisión del usuario: sin aprobaciones, sigue al podio (cuarentena superada)");
  assert.equal(aperturas(await ronda({ ...sinPodio, aprob: doc(aprobacion("m1", { g: met.g, n: met.n })) })).length, 1, "con aprobación demostrada abre aunque el podio no tenga nada listo");
  for (const o of [{ aprobFallo: 500 }, { aprobFallo: "red" }, { aprob: { roto: 1 } }, { aprob: doc({ ...aprobacion("m1", { g: met.g, n: met.n }), resultado: { estado: "APROBADO" } }) }, { aprob: doc(aprobacion("m1", { g: met.g, n: met.n, ahoraEx: Date.now() - 200 * DIA })) }])
    assert.equal(aperturas(await ronda({ ...sinPodio, ...o })).length, 0, "error o aprobación no válida = no es un aprobado: " + JSON.stringify(o).slice(0, 80));
  /* #578 · auditoría #577 (hallazgo 1): y si NO se pueden leer bien, tampoco se usa el podio (falla cerrado); una aprobación solo CADUCADA sí deja seguir al podio */
  for (const o of [{ aprobFallo: 500 }, { aprobFallo: "red" }, { aprob: { roto: 1 } }, { aprob: { protocolo: "2A-v1", aprobadas: [] } }, { aprob: doc({ ...aprobacion("m1", { g: met.g, n: met.n }), resultado: { estado: "APROBADO" } }) }])
    assert.equal(aperturas(await ronda({ ...conPodio, ...o })).length, 0, "con podio y aprobaciones ilegibles: no abre · " + JSON.stringify(o).slice(0, 80));
  assert.equal(aperturas(await ronda({ ...conPodio, aprobFallo: 404 })).length, 1, "404 (aún no existe): sigue al podio");
  assert.equal(aperturas(await ronda({ ...conPodio, aprob: doc() })).length, 1, "documento bueno sin ninguna: sigue al podio");
  assert.equal(aperturas(await ronda({ ...conPodio, aprob: doc(aprobacion("m1", { g: met.g, n: met.n, ahoraEx: Date.now() - 200 * DIA })) })).length, 1, "solo caducada: sigue al podio");
  const We = await ronda({ ...conPodio, aprobFallo: 500 }); assert.ok(We.avisos.some((t) => /no he podido leer bien las aprobaciones/.test(t)));
  // con las dos cosas, manda la aprobación demostrada (aunque el podio diga otra cosa)
  const W = mundo({ lab: { aprobadas: [{ k: "otro", n: "otro", g: { a: 0, b: null, f: "sin filtro", h: 4, sl: 0 }, cuar: { ok: true } }], criptos: ["BTC"] }, aprob: doc(aprobacion("m1", { g: met.g, n: met.n })), quiere: [{ c: "BTC", dir: 1 }] });
  conecta(W); let elegido = null; const S0 = HL.deps.senales; HL.deps.senales = async (M0) => ((elegido = M0.x.k), { quiere: W.quiere }); HL.deps.metodo = null; await silencio(() => HL.ronda()); HL.deps.senales = S0; assert.equal(elegido, "m1");
});

test("#571 · 2A · BOT · sin aprobación: lo abierto NO se cierra antes de tiempo y sus stops siguen funcionando", async () => {
  // posición del bot abierta hace 5 h (su método: 168 h, stop −8 %), SIN stop en Hyperliquid
  const W = await ronda({ pos: [{ c: "ETH", szi: 2 }], quiere: [] });
  assert.deepEqual(abiertas(W), [{ c: "ETH", szi: 2 }], "sigue abierta"); assert.equal(aperturas(W).length, 0);
  const st = W.stops.filter((s) => s.coin === "ETH"); assert.equal(st.length, 1, "se le pone su stop"); assert.ok(Math.abs(+st[0].triggerPx / 10 - 0.92) < 0.01, "en su −8 %, no otro");
  // la que ya ha cumplido SU tiempo se cierra como siempre (sus reglas se conservan)
  const W2 = await ronda({ pos: [{ c: "ETH", szi: 2, edadH: 200 }], quiere: [] }); assert.deepEqual(abiertas(W2), [], "cierra por SU tiempo (168 h)");
  // «Parar» sigue cerrando todo y el freno sigue funcionando sin método
  const W3 = await ronda({ pos: [{ c: "ETH", szi: 2 }], ctl: { estado: "parado", uso: 100, plazas: 5, freno: 0.35, puesto: 1 } }); assert.deepEqual(abiertas(W3), []);
  const W4 = await ronda({ pos: [{ c: "ETH", szi: 2 }], eq: 50, neto: 100 }); assert.deepEqual(abiertas(W4), [], "el freno sigue cerrando");
});

test("#571 · 2A · BOT · sin aprobación, una posición ajena NO se adopta con reglas inventadas (16 h sin stop propio) al rearmar", async () => {
  const W = mundo({ lab: { aprobadas: [], criptos: ["BTC", "ETH"] }, pos: [{ c: "ETH", szi: 2, edadH: 40 }], sinEstado: true, quiere: [] });
  W.estadoIni = { pm: {}, misStops: [], ajenasPos: { ETH: new Date(Date.now() - 30 * H).toISOString() } }; W.ctl = { ...W.ctl, t: new Date().toISOString() };
  conecta(W); HL.deps.metodo = null; await silencio(() => HL.ronda());
  assert.deepEqual(abiertas(W), [{ c: "ETH", szi: 2 }], "no se cierra (antes: adoptada con 16 h → cerrada al momento)"); assert.equal(W.ordenes.filter((o) => o.reduce && !o.stop).length, 0);
});

test("#571 · 2A · BOT · se pueden detener las entradas nuevas al momento (pausa), aunque haya aprobación", async () => {
  const W = await ronda({ aprob: doc(aprobacion("m1", { g: met.g, n: met.n })), ctl: { estado: "pausa", uso: 100, plazas: 5, freno: 0.35, puesto: 1 } }); assert.equal(aperturas(W).length, 0);
});

test("#571 · 2A · BOT · defensa doble: un método que no ha elegido metodo() (sin «autorizado» ni «demostrada») no abre aunque llegue por otra vía", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); HL.deps.metodo = async () => ({ x: { g: { h: 24, sl: 0.05 }, n: "x", k: "x" }, IA: [], U: Object.keys(W.px) });
  await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
});

test("#571 · 2A · AUDITORÍA DE FUGAS (código): nada que alimente la búsqueda o a una IA lee los resultados del examen ni las aprobaciones", () => {
  const lee = (f) => readFileSync(new URL("../runner/" + f, import.meta.url), "utf8");
  for (const f of ["ia-lab.mjs", "investigador.mjs", "aporta.mjs", "memoria-chat.mjs", "formula.mjs", "ia-receta.mjs", "caza-hl.mjs", "caza-hl2.mjs", "investigacion.mjs"]) {
    const s = lee(f); assert.doesNotMatch(s, /examenes\/|aprobaciones\.json|examen\.mjs|rondaExamenes|validaAprobaciones/, f); }
  const lab = lee("caza-lab.mjs"), cuerpo = lab.slice(lab.indexOf("export async function lab("), lab.indexOf("export async function rondaDeExamenes"));
  assert.doesNotMatch(cuerpo, /examenes\/|aprobaciones|rondaExamenes|almacen/, "la función del laboratorio no lee el registro de exámenes");
  assert.match(lab, /lab\(\)\.then\(async \(o\) => \{ if \(o\.soloDatos\)[^\n]*return; \}\s+await guarda\(o\);[^]*rondaDeExamenes\(o\)/, "el examen se hace DESPUÉS de guardar el laboratorio");
  const bot = lee("hl-real.mjs"); assert.match(bot, /validaAprobaciones\(await get\("aprobaciones", "aprobaciones\.json"\)/);
});

test("#571 · 2A · AUDITORÍA 2 · cambiar la VALIDACIÓN (cifras, quién la pasa, el examen o el podio) no cambia NADA de lo que recibe la IA investigadora", async () => {
  const INV = await import("../runner/investigador.mjs"), r = (i) => ({ f: ["s", "cierre"], lado: 1, q: 1, dir: 1, h: i % 5, s: 1 });
  const base = () => ({ entreno: [1, 2, 3].map((i) => ({ k: "e" + i, r: r(i), nom: "fórmula " + i, tr: { ret: 5 + i, od: 1, t: 2 + i / 10 } })), lecciones: ["las ventanas largas van mejor"], saber: "Lo que sé: el volumen ayuda.", lab: null, aportes: null,
    archivo: [{ idea: "idea 1", res: "gana en entrenamiento (3.0 %, t 2.10) · validación 4.2 %", dg: ["pocas operaciones"], ok: true }],
    salon: [{ k: "s1", r: r(1), nom: "salón 1", tr: { ret: 1, od: 1, t: 1 }, va: { ret: 3, t: 2 } }], casi: [{ k: "c1", r: r(2), nom: "casi", is: { ret: 0.1, pf: 1.2, opsDia: 1 }, a: { ret: 0.2 }, b: { ret: 0.3 }, o: { ret: 0.1 } }], aprobadas: [{ k: "s1" }], descartes: ["x"] });
  const A = base(), B = base();
  B.salon = [{ k: "s9", r: r(4), nom: "otro del salón", tr: { ret: 9, od: 2, t: 4 }, va: { ret: -30, t: -5 } }, ...A.salon.map((x) => ({ ...x, va: { ret: 99, t: 9 } }))];
  B.archivo[0].res = "gana en entrenamiento (3.0 %, t 2.10) · validación -12.0 %"; B.casi = []; B.aprobadas = []; B.descartes = ["s1", "c1"];
  const pA = INV.promptIA(A, [], "mercado"), pB = INV.promptIA(B, [], "mercado");
  assert.equal(pA, pB, "el texto que recibe la IA es idéntico"); assert.doesNotMatch(pA, /4\.2|validaci[oó]n -?\d|"validacion"|salón 1|COMPITEN EN EL PODIO/);
  assert.match(pA, /fórmula 3/, "sí ve sus mejores fórmulas de ENTRENAMIENTO");
  // lo que escribió cuando aún veía la validación se limpia una vez
  const M = { lecciones: ["la validación premia el volumen", "las ventanas de 24 h van bien"], saber: "El volumen ayuda. La fórmula X pasó la validación con un 5 %. Con BTC a favor gana más." };
  assert.equal(INV.limpiaMemoriaIA(M), 2); assert.deepEqual(M.lecciones, ["las ventanas de 24 h van bien"]); assert.doesNotMatch(M.saber, /validaci/); assert.match(M.saber, /BTC a favor/); assert.equal(INV.limpiaMemoriaIA(M), 0, "solo una vez");
  // el resto de IAs: la del laboratorio de recetas y la del chat solo reciben datos de ANTES del examen (sin aprobados, ni «o», «a», «b»)
  const IAL = await import("../runner/ia-lab.mjs"), z = { n: 3, nota: 1.2, casi: 1, mejor: { antes_del_examen: 4, pf: 1.1 }, aprobada: true, o: { ret: 1 } };
  assert.deepEqual(IAL.soloIS(z), IAL.soloIS({ ...z, aprobada: false, o: { ret: -1 } }));
  const lab = (o) => ({ pesos: { a: 1 }, casi: [{ n: "m · x", is: { ret: 0.1, pf: 1.2, opsDia: 1 }, g: { h: 4, sl: 0 }, a: { ret: o }, b: { ret: o }, o: { ret: o } }], aprobadas: [{ k: o }], podio: [{ k: o }] });
  assert.deepEqual(INV.resumenLab(lab(1)), INV.resumenLab(lab(-1)));
});

test("#572 · ⭐ lo muy bueno se marca: aviso al aprobar el examen nuevo y marcas en la app (🎓 demostrada, 🧊 cuarentena, 📐 posible ventaja real)", async () => {
  const LAB = await import("../runner/caza-lab.mjs"), A = EX.almacenMemoria(), t0 = Date.now() - 100 * DIA, avisos = [];
  const o = (ahora) => { const out = {}; Object.defineProperty(out, "__examen", { value: { T: horas(t0 - 20 * DIA, ahora), candidatos: [cand("a"), cand("b")], reconstruye: (c) => ({ huella: c.huella }), medir: (R) => (R.huella === "huella-a" ? BUENA : { ...BUENA, t: 0.3 }) } }); return out; };
  await LAB.rondaDeExamenes(o(t0), { almacen: A, publica: async () => {}, log: () => {}, ahora: t0, aviso: async (t) => avisos.push(t) }); assert.equal(avisos.length, 0, "congelar no avisa");
  await LAB.rondaDeExamenes(o(Date.now()), { almacen: A, publica: async () => {}, log: () => {}, ahora: Date.now(), aviso: async (t) => avisos.push(t) });
  assert.equal(avisos.length, 1); assert.match(avisos[0], /APROBADO el examen nuevo[^]*método a/); assert.doesNotMatch(avisos[0], /método b/, "el suspendido no se anuncia");
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const t of ["🎓 Demostrada", "🧊 Cuarentena superada", "📐 Posible ventaja real", "function demostradasHtml", "marcasMetodo(x,c)", 'memeGet("aprobaciones","aprobaciones.json")']) assert.ok(h.includes(t), t);
});

test("#573 · 2D · ejecución adversa: cada operación una hora más tarde (misma duración) y un registro antiguo se juzga con los criterios de hoy", async () => {
  const LAB = await import("../runner/caza-lab.mjs"), ops = [[10, "BTC", 1, 34], [50, "ETH", -1, 58, 0.05]], t = LAB.retrasa(ops);
  assert.deepEqual(t, [[11, "BTC", 1, 35], [51, "ETH", -1, 59, 0.05]]); assert.deepEqual(ops[0], [10, "BTC", 1, 34], "no toca las originales");
  // un congelado de la versión anterior sigue contando (no se pierde ni se duplica), pero su resultado sin la medida nueva no aprueba
  const viejo = EX.sella({ ...EX.congela({ ...cand(), ahora: Date.now() - 100 * DIA, datosHasta: Date.now() - 100 * DIA }), protocolo: "2A-v1" });
  assert.ok(EX.congeladoOk(viejo)); const e = EX.examina(viejo, { ahora: Date.now(), T: horas(Date.now() - 120 * DIA, Date.now()), medir: () => ({ ...BUENA, tardeRet: undefined }), reconstruye: (c) => ({ huella: c.huella }) });
  assert.equal(e.resultado.estado, EX.SU);
});

test("#574 · 2C · umbrales contra la suerte calibrados con controles (#653): t ≥ 1,5 en el examen, t ≥ 2,5 antes; el examen nuevo igual de exigente", async () => {
  const LAB = await import("../runner/caza-lab.mjs"); assert.ok(LAB.OOS_T >= 1.5 && LAB.IS_T >= 2.5 && LAB.OOS_N >= 30); assert.ok(EX.CRITERIOS.t >= LAB.OOS_T);
  assert.equal(LAB.significativo({ t: 2.4 }, { n: 40, t: 2.0 }), false); assert.equal(LAB.significativo({ t: 2.5 }, { n: 40, t: 1.4 }), false); assert.equal(LAB.significativo({ t: 2.5 }, { n: 40, t: 1.5 }), true);
});

test("#578 · auditoría #577 · el bot: clave no confirmada → no abre; ronda que va tarde → no abre; stop de propiedad no demostrada → no se cancela; tamaño que no cuadra → no recarga", async () => {
  const base = { lab: { aprobadas: [{ ...met, cuar: { ok: true } }], criptos: ["BTC", "ETH", "SOL"] }, quiere: [{ c: "BTC", dir: 1, atr: 0.03 }] };
  // clave
  { const W = mundo(base); conecta(W); HL.deps.metodo = null; const f0 = W.fetch; W.fetch = async (u, o) => { if (o && o.body && JSON.parse(o.body).type === "extraAgents") return { ok: true, status: 200, json: async () => [] }; return f0(u, o); }; HL.deps.fetch = W.fetch; globalThis.fetch = W.fetch;
    await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0, "clave no autorizada: no abre"); }
  { const W = mundo(base); conecta(W); HL.deps.metodo = null; const f0 = W.fetch; W.fetch = async (u, o) => { if (o && o.body && JSON.parse(o.body).type === "extraAgents") throw new Error("fetch failed"); return f0(u, o); }; HL.deps.fetch = W.fetch; globalThis.fetch = W.fetch;
    await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0, "no se puede consultar: no abre"); }
  // tarde
  { const W = mundo(base); conecta(W); HL.deps.metodo = null; HL.deps.limiteAbrir = -1; try { await silencio(() => HL.ronda()); } finally { delete HL.deps.limiteAbrir; } assert.equal(aperturas(W).length, 0, "ronda tarde: no abre"); }
  { const W = await ronda({}); assert.equal(aperturas(W).length, 1, "control: con todo en orden, abre"); }
});

test("#578 · auditoría #577 (hallazgo 2): si el tamaño de una posición del bot cambia sin que lo haga él, ya no la recarga", async () => {
  const pos = [{ c: "ETH", szi: 0.3 }], lab = { aprobadas: [{ ...met, cuar: { ok: true } }], criptos: ["BTC", "ETH", "SOL"] };
  const W = mundo({ lab, pos, quiere: [] }); W.estadoIni = { ...(W.estadoIni || {}), pm: { ETH: { h: 168, sl: 0.08, k: "m1", t0: Date.now() - 5 * 3600e3, sz: 2 } } }; conecta(W); HL.deps.metodo = null;
  await silencio(() => HL.ronda()); assert.equal(W.ordenes.filter((o) => !o.reduce && !o.stop).length, 0, "no recarga lo que otro ha reducido"); assert.ok(W.avisos.some((t) => /tamaño de una posición del bot ha cambiado/.test(t)));
  assert.deepEqual(abiertas(W).map((p) => p.c), ["ETH"], "y no la cierra por eso");
});

test("#578 · auditoría #577 (hallazgo 8): un registro que no se puede leer NO es un registro vacío (ni examina, ni congela, ni publica)", { timeout: 60000 }, async () => {
  const RG = await import("../runner/registro.mjs"), A = RG.almacenGit({ url: "/ruta/que/no/existe.git", espera: async () => {} });
  assert.equal((await A.lista()).ok, false);
  let pub = 0; await assert.rejects(EX.rondaExamenes({ almacen: A, ahora: Date.now(), T: [Date.now() - 3600e3], candidatos: [cand()], medir: () => BUENA, reconstruye: () => null }), /no he podido leer el registro/);
  const LAB = await import("../runner/caza-lab.mjs"), o = {}; Object.defineProperty(o, "__examen", { value: { T: [Date.now() - 3600e3], candidatos: [cand()], reconstruye: () => null, medir: () => BUENA } });
  await assert.rejects(LAB.rondaDeExamenes(o, { almacen: A, publica: async () => { pub++; return true; }, log: () => {}, aviso: async () => {} })); assert.equal(pub, 0, "no se publica una lista vacía");
  // un registro de verdad que aún no tiene la rama: sí se puede empezar de cero
  const dir = mkdtempSync(path.join(tmpdir(), "exa-")), bare = path.join(dir, "r.git"); execSync(`git init -q --bare "${bare}"`);
  const cwd = process.cwd(); process.chdir(dir); try { const B = RG.almacenGit({ url: bare, espera: async () => {} }); const L = await B.lista(); assert.equal(L.ok, true); assert.equal(L.congelados.length, 0); } finally { process.chdir(cwd); rmSync(dir, { recursive: true, force: true }); }
});

test("#578 · auditoría #577 (hallazgo 9): sin veredicto claro, como mucho 2 exámenes por estrategia, y cada congelado lleva su número de intento", async () => {
  const A = EX.almacenMemoria(); let t = Date.now() - 400 * DIA; const T = horas(t - 30 * DIA, Date.now()), poco = () => ({ ...BUENA, n: 5 });
  for (let k = 0; k < 5; k++) { await EX.rondaExamenes({ almacen: A, ahora: t, T: T.filter((x) => x < t), candidatos: [cand("a")], medir: poco, reconstruye: (c) => ({ huella: c.huella }) }); t += 92 * DIA; }
  const C = [...A.F].filter(([r]) => /congelados/.test(r)).map(([, v]) => JSON.parse(v)).sort((a, b) => a.intento - b.intento);
  assert.equal(C.length, EX.MAX_SIN_VEREDICTO, "dos exámenes con evidencia insuficiente y no más"); assert.deepEqual(C.map((c) => c.intento), [1, 2]);
});

test("#579 · 2.ª auditoría externa: si la ronda va tarde, tampoco RECARGA (mismo límite que las aperturas)", async () => {
  const lab = { aprobadas: [{ ...met, cuar: { ok: true } }], criptos: ["BTC", "ETH", "SOL"] }, hace = (lim) => { const W = mundo({ eq: 200, neto: 200, lab, pos: [{ c: "BTC", szi: 0.2, edadH: 2 }], stops: [{ c: "BTC", side: "A", sz: 0.2, trig: 92 }], quiere: [] }); conecta(W); HL.deps.metodo = null; if (lim != null) HL.deps.limiteAbrir = lim; return W; };
  const W1 = hace(null); await silencio(() => HL.ronda()); assert.equal(W1.ordenes.filter((o) => o.compra && !o.reduce && !o.stop).length, 1, "control: con tiempo, recarga");
  const W2 = hace(-1); try { await silencio(() => HL.ronda()); } finally { delete HL.deps.limiteAbrir; } assert.equal(W2.ordenes.filter((o) => o.compra && !o.reduce && !o.stop).length, 0, "tarde: no recarga");
});
