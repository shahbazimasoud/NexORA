#!/usr/bin/env bash
set -euo pipefail
if systemctl list-unit-files | grep -q basepanel.service; then
  sudo systemctl stop basepanel
  echo "BasePanel service stopped."
else
  pkill -f "dist/server.cjs" || true
fi
