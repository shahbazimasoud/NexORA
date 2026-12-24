#!/usr/bin/env bash
set -euo pipefail
SERVICE_NAME="basepanel"
INSTALL_DIR="${BASEPANEL_DIR:-/opt/basepanel}"

if [ "${EUID:-}" != "0" ] && [ "$(id -u 2>/dev/null || true)" != "0" ]; then
  echo "Please run as root (sudo bash uninstall.sh)"
  exit 1
fi

systemctl disable --now "${SERVICE_NAME}" 2>/dev/null || true
rm -f "/etc/systemd/system/${SERVICE_NAME}.service"
systemctl daemon-reload

rm -f /etc/nginx/sites-enabled/basepanel.conf /etc/nginx/sites-available/basepanel.conf
if command -v nginx >/dev/null 2>&1 && nginx -t >/dev/null 2>&1; then
  systemctl reload nginx >/dev/null 2>&1 || true
fi

echo "BasePanel service and Nginx configuration removed. Application files in ${INSTALL_DIR} and database were kept."
