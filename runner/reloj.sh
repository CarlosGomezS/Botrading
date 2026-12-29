#!/usr/bin/env bash
# v1.0 · ⏰ RELOJ: lo lanza cron-job.org cada 5 min (flujo reloj.yml). Decide qué toca según la hora. Solo mira fechas y estados.
R="repos/${GITHUB_REPOSITORY}"
M=$((10#$(date -u +%M)))
vivo() { for s in in_progress queued pending waiting requested; do n=$(gh api "$R/actions/workflows/$1/runs?status=$s&per_page=1" -q .total_count 2>/dev/null || echo 0); [ "${n:-0}" -gt 0 ] && return 0; done; return 1; }
lanza() { if vivo "$1"; then echo "$1 ya está en marcha."; else gh api -X POST "$R/actions/workflows/$1/dispatches" -f ref=main >/dev/null && echo "Lanzado: $1"; fi; }
# 1) bot de cripto (Bitvavo, OKX y la ronda de la hora de Hyperliquid): cada 15 min
if [ $((M % 15)) -lt 5 ]; then lanza meme.yml; fi
# #788 · 👂 a menos cinco se enciende la escucha de velas: hace la ronda unos segundos después de la hora. Si no arranca o falla, la vuelta de y uno la hace como siempre
if [ "$M" -ge 55 ]; then if vivo hl-real.yml; then echo "hl-real.yml ya está en marcha."; else gh api -X POST "$R/actions/workflows/hl-real.yml/dispatches" -f ref=main -f 'inputs[accion]=directo' >/dev/null && echo "Lanzado: hl-real.yml (directo)"; fi; fi
# #728 · 📡 foto del mercado (datos públicos), una por hora
if [ "$M" -ge 20 ] && [ "$M" -lt 25 ]; then lanza datos-mercado.yml; fi
# #738 · 🕵️ el agente: dos vueltas por hora, cuando el bot ya ha hecho su ronda. Solo mira y avisa
if { [ "$M" -ge 25 ] && [ "$M" -lt 30 ]; } || [ "$M" -ge 55 ]; then lanza agente.yml; fi
# 2) vigilante: cada hora (lanza los laboratorios y lo que lleve demasiado sin hacerse)
# v1.0 · #491 · 🧪 más rondas del laboratorio de Hyperliquid: cada 4 h (y la del ayudante IA cada 6 h), si no están ya en marcha
H=$((10#$(date -u +%H)))
if [ "$M" -lt 5 ] && [ $((H % 4)) -eq 3 ]; then lanza caza-lab.yml; fi
if [ "$M" -lt 5 ] && [ $((H % 6)) -eq 5 ]; then lanza ia-lab.yml; fi
# #768 · ⚡ motor rápido: recoger lo de Tokio y la guía de la IA (dos veces por hora) y el inventor (cada 3 h). El horario propio de GitHub no los lanzaba nunca
if { [ "$M" -ge 10 ] && [ "$M" -lt 15 ]; } || { [ "$M" -ge 40 ] && [ "$M" -lt 45 ]; }; then lanza rapido.yml; fi
if [ "$M" -ge 20 ] && [ "$M" -lt 25 ] && [ $((H % 3)) -eq 1 ]; then lanza rapido-inventa.yml; fi
if [ "$M" -ge 45 ] && [ "$M" -lt 50 ]; then lanza rapido-trader.yml; fi   # #771 · 🧠 el trader, cada hora
# #769 · 💀 precios de las criptos retiradas: los domingos a las 09:20 UTC
if [ "$(date -u +%u)" = "7" ] && [ "$H" -eq 9 ] && [ "$M" -ge 20 ] && [ "$M" -lt 25 ]; then lanza datos-muertas.yml; fi
# v1.0 · #505/#511 · 🧠 el investigador (inventa fórmulas y aprende): cada 2 h, en las horas impares (UTC)
if [ "$M" -lt 5 ] && [ $((H % 2)) -eq 1 ]; then lanza investigador.yml; fi
# v1.0 · #539 · 📥 mensajes del chat que no contestó ninguna IA (saturadas): se reintentan cada 20 min
if [ $((M % 20)) -lt 5 ]; then n=$(gh api "$R/contents/reintentos?ref=aportes" -q 'length' 2>/dev/null || echo 0); if [ "${n:-0}" -gt 0 ] && ! vivo aporta.yml; then gh api -X POST "$R/actions/workflows/aporta.yml/dispatches" -f ref=main -f 'inputs[id]=reintentos' -f 'inputs[k]=0' -f 'inputs[n]=1' -f 'inputs[trozo]=-' >/dev/null && echo "Lanzado: aporta.yml (reintentos)"; fi; fi
# v1.0 · #545 · 🔎 comprobar que todas tus claves funcionan: una vez al día (06:00 UTC); también desde Ajustes al momento
if [ "$M" -lt 5 ] && [ "$H" -eq 6 ]; then lanza comprueba-claves.yml; fi
if [ "$M" -lt 5 ]; then timeout 110 bash runner/vigia.sh || true; fi
exit 0
