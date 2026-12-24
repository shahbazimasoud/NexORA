#!/usr/bin/env bash
set -euo pipefail
if systemctl list-unit-files | grep -q basepanel.service; then
  sudo systemctl start basepanel
  echo "BasePanel service started."
else
  npm run start
fi
