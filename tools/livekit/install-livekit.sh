#!/usr/bin/env bash
# EchoChat LiveKit 一键部署脚本（Linux amd64）
# 用法：bash tools/livekit/install-livekit.sh
# 可用环境变量：LIVEKIT_VERSION(默认1.14.1) LIVEKIT_KEY(默认echochat) LIVEKIT_SECRET(默认随机48位) EXTERNAL_IP(可选固定公网IP)
set -euo pipefail

VERSION="${LIVEKIT_VERSION:-1.14.1}"
KEY="${LIVEKIT_KEY:-echochat}"
SECRET="${LIVEKIT_SECRET:-$(head -c 36 /dev/urandom | od -An -tx1 | tr -d ' \n' | cut -c1-48)}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONF="/etc/livekit.yaml"
BIN="/usr/local/bin/livekit-server"

if [ "$(id -u)" -ne 0 ]; then echo "请用 root 运行"; exit 1; fi
ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) LK_ARCH=amd64 ;;
  aarch64|arm64) LK_ARCH=arm64 ;;
  *) echo "不支持的架构: $ARCH"; exit 1 ;;
esac

if [ ! -x "$BIN" ] || ! "$BIN" --version 2>/dev/null | grep -q "$VERSION"; then
  echo "==> 下载 livekit-server v$VERSION (linux_$LK_ARCH)"
  curl -sSL --max-time 180 -o /tmp/livekit.tar.gz \
    "https://github.com/livekit/livekit/releases/download/v${VERSION}/livekit_${VERSION}_linux_${LK_ARCH}.tar.gz"
  tar xzf /tmp/livekit.tar.gz -C /usr/local/bin livekit-server
  chmod +x "$BIN"
fi
"$BIN" --version

echo "==> 写入配置 $CONF"
{
  echo "port: 7880"
  echo "bind_addresses:"
  echo '  - ""'
  echo "rtc:"
  echo "  tcp_port: 7881"
  echo "  port_range_start: 50000"
  echo "  port_range_end: 50020"
  if [ -n "${EXTERNAL_IP:-}" ]; then
    echo "  use_external_ip: false"
    echo "  node_ip: ${EXTERNAL_IP}"
  else
    echo "  use_external_ip: true"
  fi
  echo "keys:"
  echo "  ${KEY}: ${SECRET}"
} > "$CONF"
chmod 600 "$CONF"

echo "==> 安装 systemd 服务"
if [ -f "$SCRIPT_DIR/livekit.service" ]; then
  cp "$SCRIPT_DIR/livekit.service" /etc/systemd/system/livekit.service
else
  cat > /etc/systemd/system/livekit.service <<UNIT
[Unit]
Description=LiveKit Server (EchoChat RTC)
After=network.target
[Service]
ExecStart=$BIN --config $CONF
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
UNIT
fi
systemctl daemon-reload
systemctl enable livekit >/dev/null 2>&1 || true
systemctl restart livekit
sleep 2
systemctl is-active livekit

echo "==> 放行防火墙端口"
if command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld; then
  firewall-cmd --permanent --add-port=7880/tcp >/dev/null 2>&1 || true
  firewall-cmd --permanent --add-port=7881/tcp >/dev/null 2>&1 || true
  firewall-cmd --permanent --add-port=50000-50020/udp >/dev/null 2>&1 || true
  firewall-cmd --reload >/dev/null 2>&1 || true
elif command -v ufw >/dev/null 2>&1; then
  ufw allow 7880/tcp >/dev/null 2>&1 || true
  ufw allow 7881/tcp >/dev/null 2>&1 || true
  ufw allow 50000:50020/udp >/dev/null 2>&1 || true
fi

IP="${EXTERNAL_IP:-$(curl -s --max-time 5 https://api.ipify.org || hostname -I | awk '{print $1}')}"
echo ""
echo "=============================================="
echo " LiveKit 安装完成"
echo " LiveKit URL : ws://${IP}:7880"
echo " API Key     : ${KEY}"
echo " API Secret  : ${SECRET}"
echo " 后台配置：http://${IP}/admin/im-settings"
echo "=============================================="
