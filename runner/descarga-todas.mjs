// #695 · 📥 DESCARGA DE GOLPE: baja el historial de TODAS las criptos de Hyperliquid que aún no están en la copia de datos del laboratorio
//   (sin buscar métodos) y guarda la copia. Mismo código que el laboratorio (datos + guardaCache), sin límite de 20 por ronda.
//   Solo datos públicos de mercado: no toca dinero ni claves. Va en el mismo grupo que el laboratorio, así nunca pisan la copia a la vez.
process.env.LAB_NUEVAS = process.env.LAB_NUEVAS || "1000"; process.env.LAB_NUEVAS_MIN = process.env.LAB_NUEVAS_MIN || "260";
const { datos } = await import("./caza-hl.mjs"), { guardaCache } = await import("./caza-lab.mjs");
const D = await datos((m) => console.log(m));
console.log(`📥 Criptos con datos válidos: ${D.U.length}`);
if (!D.cache) { console.log("Sin copia que guardar"); process.exit(1); }
const ok = await guardaCache(D.cache, (m) => console.log(m)); console.log(ok ? "✅ Copia de datos guardada" : "❌ No se pudo guardar la copia"); process.exit(ok ? 0 : 1);
