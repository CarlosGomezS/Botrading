#!/bin/bash
# #807 · ⏰ ¿sigue vivo el reloj externo (cron-job.org)? GitHub lanza sus horarios solo unas pocas veces al día, así que lo miran varias tareas distintas: la primera que arranca, avisa.
# Solo lee cuándo fue el último turno y manda un Telegram. No toca nada más.
t=$(gh api "repos/$R/actions/workflows/reloj.yml/runs?per_page=1" -q '.workflow_runs[0].created_at' 2>/dev/null || echo ""); [ -n "$t" ] || exit 0
m=$(( ( $(date -u +%s) - $(date -u -d "$t" +%s) ) / 60 )); echo "reloj: último turno hace $m min"
[ "$m" -gt 30 ] || exit 0
[ -n "$TELEGRAM_TOKEN" ] && [ -n "$TELEGRAM_CHAT" ] || exit 0
curl -s -m 20 -o /dev/null --data-urlencode "chat_id=$TELEGRAM_CHAT" --data-urlencode "text=⏰ CriptoBot: el reloj que lanza las tareas lleva $m minutos parado. Sin él, el bot solo revisa unas pocas veces al día. Entra en cron-job.org y mira que la tarea siga activa. Tus stops siguen puestos en Hyperliquid." "https://api.telegram.org/bot$TELEGRAM_TOKEN/sendMessage" || true
