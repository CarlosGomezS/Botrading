// ============================================================================================
// #596 · auditoría #594 (MEDIO-01) · 🔒 TEXTO LIBRE CIFRADO EN LAS RAMAS PÚBLICAS
// Lo que sale de tu chat o escribe la IA en texto libre (su libro, lecciones, notas, las ideas que salen de tus mensajes) podía acabar en las
// ramas públicas «investigador» y «aportes» con datos tuyos (una dirección, un nombre…) que ningún filtro detecta. Ahora ese texto se publica
// CIFRADO con tu contraseña de la app (AES-256-GCM + PBKDF2): en abierto solo quedan números, fórmulas y un aviso «🔒».
// La app lo descifra al entrar con tu clave; los procesos que lo necesitan (investigador, chat, IAs del laboratorio) también.
// ============================================================================================
import { encrypt, decrypt } from "./real-cfg.mjs";
export const OCULTO = "🔒 (texto de tu chat o de la IA: se ve en la app con tu clave)";
const CAMPOS_TXT = ["idea", "titulo", "txt", "nombre"];   /* #725 · nombre de la familia que pone la directora */
const esChat = (o) => !!(o && typeof o === "object" && !Array.isArray(o) && (o.ap || o.apK || /^(📥|💬|🧭)/u.test(String(o.idea || ""))));
function recorre(x, f) { if (Array.isArray(x)) { for (const y of x) recorre(y, f); return; } if (!x || typeof x !== "object") return; f(x); for (const v of Object.values(x)) if (v && typeof v === "object") recorre(v, f); }

// pub = copia sin texto libre. campos: se mueven ENTEROS al bloque cifrado. todo: además, cualquier objeto con idea/título/texto (no solo los del chat)
export async function privatiza(obj, pass, { campos = [], todo = false, listas = [] } = {}) {   /* #748 · listas: de estas, el texto libre SIEMPRE cifrado (no solo lo que se reconoce como del chat) */
  if (!pass) throw new Error("sin contraseña para cifrar el texto libre: no publico nada (nunca en claro)");
  const pub = JSON.parse(JSON.stringify(obj || {})), P = { c: {}, tx: [] }; delete pub.priv;
  for (const k of campos) if (k in pub) { P.c[k] = pub[k]; delete pub[k]; }
  const del = new Set(); for (const k of listas) recorre(pub[k], (x) => del.add(x));
  recorre(pub, (x) => { if (!(todo || del.has(x) || esChat(x))) return; const t = {}; for (const f of CAMPOS_TXT) if (typeof x[f] === "string" && x[f] !== OCULTO) { t[f] = x[f]; x[f] = OCULTO; } if (Object.keys(t).length) { x.ip = P.tx.length; P.tx.push(t); } });
  pub.priv = await encrypt(JSON.stringify(P), pass); return pub; }

// lo contrario. ok = false si hay bloque cifrado y ninguna contraseña lo abre (entonces obj es la copia pública, con «🔒»)
export async function desprivatiza(pub, passes = []) {
  if (!pub || typeof pub !== "object") return { obj: pub, ok: true }; if (!pub.priv) return { obj: pub, ok: !JSON.stringify(pub).includes(OCULTO) };   /* #748 · hay textos tapados pero falta su bloque cifrado: está dañado, no se da por bueno */
  for (const p of (Array.isArray(passes) ? passes : [passes]).filter(Boolean)) { let P; try { P = JSON.parse(await decrypt(pub.priv, p)); } catch (e) { continue; }
    const o = JSON.parse(JSON.stringify(pub)); delete o.priv; Object.assign(o, (P && P.c) || {});
    recorre(o, (x) => { if (Number.isInteger(x.ip) && P.tx && P.tx[x.ip]) { Object.assign(x, P.tx[x.ip]); delete x.ip; } }); return { obj: o, ok: true }; }
  return { obj: pub, ok: false }; }
export const PRIV_INVESTIGADOR = ["saber", "saberHist", "lecciones", "lecT", "notasMercado", "notaMercado", "aportes", "realAnon", "dialogos", "directora" /* #726 · su memoria */];   /* #717 · 💬 lo que habla con las IA, cifrado */
export const LISTAS_INVESTIGADOR = ["familias", "archivo", "hipotesis", "cuaderno", "salon", "casi", "aprobadas"];   /* #748 · la idea y el nombre que escribe la IA */
export const PRIV_APORTES = ["saber"];
