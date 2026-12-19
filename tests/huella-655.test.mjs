// #655 · 👆 entrada directa con huella (WebAuthn), PIN rápido (respaldo WebView) y PWA instalable
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";

const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("#655 · PWA instalable: manifest.json e icon.svg válidos y enlazados en index.html", () => {
  const m = JSON.parse(leer("manifest.json"));
  assert.equal(m.display, "standalone");
  assert.equal(m.short_name, "CriptoBot");
  assert.ok(Array.isArray(m.icons) && m.icons.some((i) => i.src === "icon.svg"));
  const svg = leer("icon.svg");
  assert.match(svg, /^<svg\b[^>]*viewBox="0 0 40 40"/);
  const html = leer("index.html");
  assert.match(html, /<link rel="manifest" href="manifest\.json">/);
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="icon\.svg">/);
});

test("#655 · bloqueo por inactividad conserva rlpw2 con rllock=1 si hay huella/PIN y no descarga datos ni autodesbloquea", () => {
  const html = leer("index.html");
  assert.match(html, /var rapido=!!\((?:localStorage\.getItem\("rlhuella"\)\|\|localStorage\.getItem\("rlpin"\))\)/);
  assert.match(html, /if\(rapido&&localStorage\.getItem\("rlpw2"\)\)localStorage\.setItem\("rllock","1"\)/);
  assert.match(html, /var bloq=localStorage\.getItem\("rllock"\)==="1";tienePw=!bloq&&/);
  assert.match(html, /async function remLoad0\(\)\{if\(RL\.noAuto\)return;try\{if\(localStorage\.getItem\("rllock"\)==="1"\)return;/);
  assert.match(html, /window\.remUnlock=remUnlock/);
});

test("#655 · pantalla de entrada (#gate) tiene botón «Entrar con huella», PIN rápido, guía WebView y gestión en Ajustes", () => {
  const html = leer("index.html");
  assert.match(html, /id="gate-bio" type="button">👆 Entrar con huella<\/button>/);
  assert.match(html, /id="gate-pin-box"/);
  assert.match(html, /iterations:200000,hash:"SHA-256"/);
  assert.match(html, /if\(o\.f>=5\)\{localStorage\.removeItem\(PK\)/);
  assert.match(html, /Añadir a pantalla de inicio/);
  assert.match(html, /id="aj-bio-b"/);
  assert.match(html, /id="aj-pin-b"/);
  assert.match(html, /id="aj-olv-b"/);
  assert.match(html, /id="hx-bio-b"/);
  assert.match(html, /id="hx-pin1"/);
  assert.match(html, /id="hx-pin-save"/);
  assert.match(html, /id="hx-lock-b"/);
  assert.match(html, /window\.FreeApp&&typeof window\.FreeApp\.biometric==="function"/);
  assert.match(html, /window\.FreeApp\.biometric\("Entrar en CriptoBot"\)/);
});

test("#655 · criptografía del PIN rápido (PBKDF2-SHA256 200k + AES-GCM): abre con PIN bueno y rechaza malo", async () => {
  const subtle = webcrypto.subtle;
  const enc = (s) => new TextEncoder().encode(s);
  const dec = (b) => new TextDecoder().decode(b);
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const derive = async (pin) => {
    const base = await subtle.importKey("raw", enc(pin + "|cb-pin-v1"), "PBKDF2", false, ["deriveKey"]);
    return subtle.deriveKey({ name: "PBKDF2", salt, iterations: 200000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  };
  const master = "MiClaveMaestraSuperSegura2026!";
  const kOk = await derive("4829");
  const ct = await subtle.encrypt({ name: "AES-GCM", iv }, kOk, enc(master));
  const pt = await subtle.decrypt({ name: "AES-GCM", iv }, await derive("4829"), ct);
  assert.equal(dec(pt), master);
  await assert.rejects(() => subtle.decrypt({ name: "AES-GCM", iv }, derive("0000").then((k) => k), ct));
});
