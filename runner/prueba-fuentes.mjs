import { leeFuentesCripto } from "./fuentes-ideas.mjs"; import { lecturas } from "./dialogo.mjs";
const r = await leeFuentesCripto(); console.log("## " + JSON.stringify(r.porFuente)); for (const x of r.items) console.log("   - [" + x.fuente.slice(0, 22) + "] " + x.titulo + " || " + x.resumen.slice(0, 230)); console.log("## prompt " + lecturas(r.items).length);
