// v1.0 · #500 · 📦 copia de claves (exportar / importar): cifrada, lista cerrada de nombres, nunca en claro
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"), app = H.slice(H.indexOf('<script id="hl-app"'));
test("#500 · la copia de claves va cifrada (AES-GCM + PBKDF2 600.000) y solo con nombres de una lista cerrada", () => {
  assert.match(app, /const KCOP=\["HL_WALLET","HL_AGENT_KEY","TELEGRAM_TOKEN","TELEGRAM_CHAT","BITVAVO_KEY","BITVAVO_SECRET","OKX_KEY","OKX_SECRET","OKX_PASSPHRASE","TELEGRAM_USER","GROQ_KEY","OPENROUTER_KEY","NVIDIA_KEY","ZAI_KEY","GEMINI_KEY","CF_ACCOUNT_ID","CF_AI_TOKEN","SAMBANOVA_KEY"\]/);
  assert.match(app, /name:"PBKDF2",salt,iterations:it,hash:"SHA-256"/); assert.match(app, /cifra\(txt,p\)\{[^}]*600000/);
  assert.match(app, /enc:await cifra\(JSON\.stringify\(k\),p\)/, "el archivo exportado va cifrado");
  assert.match(app, /localStorage\.setItem\(BOV,JSON\.stringify\(await cifra\(/, "la copia del móvil va cifrada");
  assert.doesNotMatch(app, /localStorage\.setItem\(BOV,JSON\.stringify\(o\)\)/);
  assert.match(app, /for\(const n of \[\.\.\.KCOP,"GH_TOKEN"\]\)/, "al importar solo se aceptan nombres conocidos");
  assert.match(app, /c\.sec\.REAL_VIEW_PASS===false/, "la contraseña del estado solo se pone si el repositorio no la tiene");
});
test("#500 · Ajustes tiene exportar/importar y la puesta en marcha permite importar una copia", () => {
  assert.match(app, /id="hx-exp"/); assert.match(app, /id="hx-imp"/); assert.match(app, /id="hx-impf"/);
  assert.match(H, /data-x="imp">📥 Importar mi copia/); assert.match(H, /p==="importar"/); assert.match(H, /if\(p==="token"&&D\.imp\)return aplicaImp\(\)/);
});
test("#501 · la copia también se puede COPIAR como código y PEGAR (apps generadas que no dejan elegir archivos)", () => {
  assert.match(app, /id="hx-expc"/); assert.match(app, /id="hx-impt"/); assert.match(app, /typeof file==="string"\?file\.trim\(\)/); assert.match(H, /id="ob_it"/);
});
test("#502 · en la puesta en marcha se puede seguir SIN copia (botón «No tengo copia» y «Atrás» quita el paso de importar)", () => {
  assert.match(H, /data-x="noimp">No tengo copia/); assert.match(H, /a==="noimp"\)\{guardaCampos\(\);D\.imp=null;const vino=PASOS\[paso-1\];PASOS\.splice\(paso,1\)/);
  assert.match(H, /a==="ant"\)\{guardaCampos\(\);if\(PASOS\[paso\]==="importar"\)PASOS\.splice\(paso,1\)/);
});
test("#502 · en otra app de la misma web (sin permiso) solo se ofrece el permiso o importar, no el asistente entero", () => {
  assert.match(H, /branches\/hl-real",\{cache:"no-store"\}\);ya=r\.status===200/); assert.match(H, /abre\(ya\?"solo":""\)/);
});
test("#502 · «Guardar claves» sin permiso de GitHub ya no se queda en «Primero entra con tu clave»: las guarda cifradas en el móvil para exportarlas", () => {
  assert.doesNotMatch(app, /st\.textContent="Primero entra con tu clave\.";return\}/); assert.match(app, /await c\.unlock\(pw\(\)\)/); assert.match(app, /try\{await bovPon\(n,v\);i\.value="";loc\.push\(n\)\}/);
});
test("#503 · Ajustes tiene «Permiso de GitHub»: enlace para crearlo, se comprueba contra el repositorio y se guarda cifrado con la clave de la app", () => {
  assert.match(app, /id="hx-savetok"/); assert.match(app, /expires_in=none&actions=write&secrets=write&contents=read/);
  assert.match(app, /actions\/secrets\/public-key",\{headers:\{Authorization:"Bearer "\+t/); assert.match(app, /await c\.setTok\(t,pw\(\)\)/);
});
test("#503 · las claves ya puestas salen marcadas (✓ puesta) aunque falte el permiso: por el bot o por estar guardadas en el móvil", () => {
  assert.match(app, /n==="HL_WALLET"&&R0\.w/); assert.match(app, /\(X\.bovK\|\|\[\]\)\.includes\(n\)\?"movil"/); assert.match(app, /mk\(n\)\+t\+chip\(n\)/); assert.match(app, /placeholder="'\+tx\(n\)\+'"/);
});
