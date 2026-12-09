// v2.0 · #578 · resume los controles del EXAMEN NUEVO completo (líneas «RESULTADO_EXAMEN {…}»). Unidad = UNA simulación (mercado + búsqueda distintos).
//   Falso positivo = en un mercado SIN ventaja, el examen aprueba algún candidato del laboratorio (o H1/H2, que se cuentan aparte).
//   Cotas: Clopper-Pearson exacto, una cola, 95 % (mismo método que resumen-controles.mjs).
import { readFileSync } from "node:fs";
import { clopper } from "./resumen-controles.mjs";
export function resumeExamen(lineas) { const R = lineas.map((l) => { try { return JSON.parse(l.replace(/^.*?RESULTADO_EXAMEN /, "")); } catch (e) { return null; } }).filter((x) => x && x.tipo);
  const sin = R.filter((x) => x.grupo === "sin ventaja"), con = R.filter((x) => x.grupo === "con ventaja"), apH = (x) => (x.hip || []).some(([, e]) => e === "APROBADO");
  const fp = sin.filter((x) => x.aprobadosLab > 0).length, fpH = sin.filter(apH).length, conCand = con.filter((x) => x.delLab > 0);
  return { n: R.length, sinVentaja: sin.length, falsosPositivosLab: { k: fp, n: sin.length, cota: clopper(fp, sin.length).hi1 }, falsosPositivosHipotesis: { k: fpH, n: sin.length, cota: clopper(fpH, sin.length).hi1 },
    conVentaja: con.length, conCandidatos: conCand.length, aprueban: { k: conCand.filter((x) => x.aprobadosLab > 0).length, n: conCand.length, cotaInferior: conCand.length ? clopper(conCand.filter((x) => x.aprobadosLab > 0).length, conCand.length).lo1 : null },
    estadosLab: R.reduce((o, x) => { for (const [k, v] of Object.entries(x.lab || {})) o[k] = (o[k] || 0) + v; return o; }, {}) }; }
if (process.argv[1] && process.argv[1].endsWith("resumen-examen.mjs")) { const L = process.argv.slice(2).flatMap((f) => readFileSync(f, "utf8").split("\n")).filter((l) => l.includes("RESULTADO_EXAMEN")); console.log(JSON.stringify(resumeExamen(L), null, 1)); }
