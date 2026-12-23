import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import * as F from "../runner/fuentes-ideas.mjs"; import * as I from "../runner/investigador.mjs"; import * as D from "../runner/director.mjs";
const hoy = Date.parse("2026-12-23T07:00:00Z");
const rss = (L) => `<rss>${L.map(([t, d]) => `<item><title>${t}</title><description>${d}</description></item>`).join("")}</rss>`;
const falsa = (m) => async (u) => { for (const [k, v] of Object.entries(m)) if (u.includes(k)) return { ok: true, status: 200, text: async () => v }; return { ok: false, status: 429, text: async () => "" }; };
test("🪙 solo cripto: ninguna fuente de bolsa, y los laboratorios siguen sin leer internet", () => {
  const u = F.FUENTES_CRIPTO.map((x) => x[1]).join(); assert.doesNotMatch(u, /quantpedia|alphaarchitect|allocatesmartly|quantocracy|cxoadvisory/); assert.match(u, /hyperliquid/); assert.equal(F.LEE_INTERNET, false);
  assert.match(fs.readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8"), /leeFn = leeFuentesCripto/); });
test("🙈 no se cuela lo que ha hecho el precio ni lo reciente", async () => {
  for (const t of ["HYPE surges 11%", "Bitcoin drops to $80,000", "BTC hits all-time high", "ETH fell 7.5% on Monday", "Returns during 2026", "What happened last week", "withdrawals suspended"]) assert.ok(F.chivatazo(t, hoy), t);
  for (const t of ["Funding is paid every hour", "Order-book imbalance predicts returns at 5 minutes", "We use data from 2020 to 2023"]) assert.ok(!F.chivatazo(t, hoy), t);
  const r = await F.leeFuentesCripto(falsa({ unravel: rss([["Funding and crypto perps momentum", "Funding predicts reversals. Bitcoin rallied 20% last month."], ["Bitcoin surges 25%", "momentum"], ["Hyperliquid referral code SAVE", "crypto perpetual trading"]]) }), { hoy });
  assert.ok(r.items.some((x) => x.titulo.startsWith("Funding") && x.resumen === "Funding predicts reversals.")); assert.ok(!r.items.some((x) => /surges|referral/.test(x.titulo))); });
test("📄 entiende documentos, canal oficial y estudios; una fuente caída no para nada", async () => {
  const r = await F.leeFuentesCripto(falsa({ "trading/funding.md": "> indice\n# Funding\nThe funding rate is paid [every hour](https://x).\n", "t.me": '<div class="tgme_widget_message_text js">Validators will vote on whether to delist PNUT. If delisted the perps settle to the oracle price.</div>', openalex: JSON.stringify({ results: [{ title: "Funding rates in crypto perpetual futures", abstract_inverted_index: { Funding: [0], drives: [1], momentum: [2] }, publication_date: "2024-01-01" }] }) }), { hoy });
  const t = r.items.map((x) => x.titulo + "|" + x.resumen).join("\n"); assert.match(t, /Cómo funciona Hyperliquid: Funding\|The funding rate is paid every hour/); assert.match(t, /Aviso de Hyperliquid\|Validators/); assert.match(t, /Funding drives momentum/); assert.equal(r.porFuente["arXiv (cripto)"].error, "HTTP 429"); });
test("🔒 lo que lee no lleva palabras prohibidas para las IA, y al buscar se le pide solo cripto", () => {
  for (const w of ["validación", "examen", "oculto", "aprobado", "cuarentena", "suspended", "podio"]) assert.equal(I.FRASE_PROHIBIDA_IA.test(w), F.chivatazo(w, hoy), w);
  const p = D.promptPregunta("q", "t", "", true); assert.match(p, /solo fuentes de criptomonedas/); assert.doesNotMatch(p, I.FRASE_PROHIBIDA_IA); assert.doesNotMatch(D.promptPregunta("q", "t", ""), /solo fuentes de/); });
