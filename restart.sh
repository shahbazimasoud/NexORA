#!/usr/bin/env bash
set -euo pipefail
if systemctl list-unit-files | grep -q basepanel.service; then
  sudo systemctl restart basepanel
  echo "BasePanel service restarted."
else
  bash "$(dirname "$0")/stop.sh"
  bash "$(dirname "$0")/start.sh"
fi
