// v1.0 · #500 · 📦 copia de claves (exportar / importar): cifrada, lista cerrada de nombres, nunca en claro
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"), app = H.slice(H.indexOf('<script id="hl-app"'));
test("#500 · la copia de claves va cifrada (AES-GCM + PBKDF2 600.000) y solo con nombres de una lista cerrada", () => {
  assert.match(app, /const KCOP=\["HL_WALLET","HL_AGENT_KEY","TELEGRAM_TOKEN","TELEGRAM_CHAT","BITVAVO_KEY","BITVAVO_SECRET","OKX_KEY","OKX_SECRET","OKX_PASSPHRASE"\]/);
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
