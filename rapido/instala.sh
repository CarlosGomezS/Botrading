#!/usr/bin/env bash
# #760 · ⚡ instala el motor rápido (modo fantasma) en un Ubuntu recién creado. No pide ni guarda ninguna clave. Repetirlo no estropea nada.
set -euo pipefail
REPO="https://github.com/CarlosGomezS/Botrading.git"; DIR=/opt/botrading-rapido; NODE=v22.12.0
[ "$(id -u)" = 0 ] || { echo "Ejecútalo con sudo"; exit 1; }
export DEBIAN_FRONTEND=noninteractive; apt-get update -qq; apt-get install -y -qq git curl xz-utils ca-certificates >/dev/null
case "$(uname -m)" in x86_64) A=x64;; aarch64) A=arm64;; *) echo "Procesador no compatible"; exit 1;; esac
if [ "$(/opt/node/bin/node -v 2>/dev/null || true)" != "$NODE" ]; then T=$(mktemp -d); cd "$T"; F="node-$NODE-linux-$A.tar.xz"; curl -fsSLO "https://nodejs.org/dist/$NODE/$F"; curl -fsSL "https://nodejs.org/dist/$NODE/SHASUMS256.txt" | grep " $F\$" | sha256sum -c -; rm -rf /opt/node; mkdir -p /opt/node; tar -xJf "$F" -C /opt/node --strip-components=1; cd /; rm -rf "$T"; fi
if [ ! -d "$DIR/.git" ]; then git clone -q --depth 1 --filter=blob:none --sparse -b main "$REPO" "$DIR"; git -C "$DIR" sparse-checkout set rapido; fi
cat > /etc/systemd/system/botrading-rapido.service <<S
[Unit]
Description=Motor rapido de Botrading (fantasma, sin claves)
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0
[Service]
ExecStart=/opt/node/bin/node --max-old-space-size=300 $DIR/rapido/motor.mjs
Environment=PUERTO=80
DynamicUser=yes
StateDirectory=botrading-rapido
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=always
RestartSec=10
[Install]
WantedBy=multi-user.target
S
cat > /usr/local/bin/botrading-rapido-al-dia <<S
#!/usr/bin/env bash
# se pone al día solo: si ha cambiado el motor en GitHub, lo baja y lo reinicia
set -e; cd $DIR; A=\$(git rev-parse HEAD:rapido); git fetch -q --depth 1 origin main; git reset -q --hard origin/main; [ "\$A" = "\$(git rev-parse HEAD:rapido)" ] || systemctl restart botrading-rapido
S
chmod 755 /usr/local/bin/botrading-rapido-al-dia
printf '[Unit]\nDescription=Pone al dia el motor rapido\n[Service]\nType=oneshot\nExecStart=/usr/local/bin/botrading-rapido-al-dia\n' > /etc/systemd/system/botrading-rapido-al-dia.service
printf '[Unit]\nDescription=Pone al dia el motor rapido cada hora\n[Timer]\nOnBootSec=15min\nOnUnitActiveSec=1h\nRandomizedDelaySec=5min\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/botrading-rapido-al-dia.timer
systemctl daemon-reload; systemctl enable -q --now botrading-rapido-al-dia.timer; systemctl enable -q botrading-rapido; systemctl restart botrading-rapido
echo "✅ Motor rápido instalado. En unos 2 minutos enseña sus resultados."
