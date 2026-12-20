// #654 · 🔔 avisos por Telegram al entrar un método nuevo en el podio clásico o en el podio de trailing
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { avisoEntradaPodio } from "../runner/caza-lab.mjs";
import { textoAvisoPodioInv } from "../runner/investigador.mjs";

const m = (k, n, tr = 0, cuar = { dias: 0, dmin: tr ? 60 : 30, ok: false }) => ({
  k, n, g: tr ? { a: 0, h: 0, sl: 0, tr } : { a: 0, h: 24, sl: 0.02 },
  b: { ret: 0.185, opsDia: 0.9, dd: 0.124 }, cuar,
});

test("#654 · avisoEntradaPodio: avisa al entrar en podio clásico, en podio trailing o en ambos, sin repetir", () => {
  const c1 = m("c1", "Ruptura Asia 24 h");
  const t1 = m("t1", "Tendencia lenta 10/50 · trailing 3 ATR", 3);

  // sin cambios → null
  assert.equal(avisoEntradaPodio({ podio: [c1], podioTr: [t1] }, { podio: [c1], podioTr: [t1] }), null);
  assert.equal(avisoEntradaPodio({}, { podio: [], podioTr: [] }), null);

  // solo entra en podio clásico
  const msgC = avisoEntradaPodio({ podio: [], podioTr: [t1] }, { podio: [c1], podioTr: [t1] });
  assert.ok(msgC && msgC.includes("🏆 Podio clásico") && msgC.includes("Ruptura Asia 24 h") && msgC.includes("puesto 1.º"));
  assert.ok(!msgC.includes("🐢 Podio trailing"), "no repite el de trailing que ya estaba");
  assert.match(msgC, /Cuarentena: día 0 de 30/);

  // solo entra en podio trailing (antes NO avisaba)
  const msgT = avisoEntradaPodio({ podio: [c1], podioTr: [] }, { podio: [c1], podioTr: [t1] });
  assert.ok(msgT && msgT.includes("🐢 Podio trailing") && msgT.includes("Tendencia lenta 10/50") && msgT.includes("puesto 1.º"));
  assert.ok(!msgT.includes("🏆 Podio clásico"), "no repite el clásico que ya estaba");
  assert.match(msgT, /Cuarentena: día 0 de 60/);

  // entran ambos en la misma ronda
  const msgAmbos = avisoEntradaPodio({ podio: [], podioTr: [] }, { podio: [c1], podioTr: [t1] });
  assert.ok(msgAmbos.includes("🏆 Podio clásico") && msgAmbos.includes("🐢 Podio trailing"));
});

test("#654 · textoAvisoPodioInv: distingue podio trailing y podio clásico en el investigador autónomo", () => {
  assert.equal(textoAvisoPodioInv([]), null);
  const msg = textoAvisoPodioInv([
    { r: { f: ["z", ["s", "cierre"], 24], lado: 1, q: 6, dir: 1, tr: 3 } },
    { r: { f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: -1, h: 4, s: 2 } },
  ]);
  assert.ok(msg && msg.includes("🐢 Podio trailing") && msg.includes("60 días"));
  assert.ok(msg.includes("🏆 Podio clásico") && msg.includes("30 días"));
  assert.match(msg, /fiabilidad ≥ 1,5/);   /* #680 */
});

test("#654 · workflows de laboratorio e investigador pasan TELEGRAM_TOKEN y TELEGRAM_CHAT", () => {
  for (const wf of [".github/workflows/caza-lab.yml", ".github/workflows/investigador.yml"]) {
    const s = readFileSync(new URL("../" + wf, import.meta.url), "utf8");
    assert.match(s, /TELEGRAM_TOKEN:\s*\$\{\{\s*secrets\.TELEGRAM_TOKEN\s*\}\}/);
    assert.match(s, /TELEGRAM_CHAT:\s*\$\{\{\s*secrets\.TELEGRAM_CHAT\s*\}\}/);
  }
});
