#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# BasePanel Uninstaller
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/uninstall.sh | sudo bash
#   curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/uninstall.sh | sudo DROP_DB=true bash
# ==============================================================================

SERVICE_NAME="basepanel"
LEGACY_SERVICE_NAME="nettopology"
SCRIPT_DIR="$(pwd)"
if [ -f "${SCRIPT_DIR}/package.json" ] && grep -qiE '"name"\s*:\s*"(basepanel|nexora)"' "${SCRIPT_DIR}/package.json"; then
  DEFAULT_DIR="$SCRIPT_DIR"
else
  DEFAULT_DIR="/opt/basepanel"
fi
INSTALL_DIR="${BASEPANEL_DIR:-$DEFAULT_DIR}"

GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BOLD='\033[1m'
NC='\033[0m'

log_info()    { echo -e "${CYAN}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[OK]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error()   { echo -e "${RED}[ERROR]${NC} $1"; }

is_root() {
  if [ "${EUID:-}" = "0" ]; then
    return 0
  fi
  local uid_val
  uid_val="$(id -u 2>/dev/null || true)"
  [ "$uid_val" = "0" ]
}

if ! is_root; then
  log_error "This uninstaller must be run as root."
  echo -e "${YELLOW}Usage:${NC} curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/BasePanel/master/uninstall.sh | sudo bash"
  exit 1
fi

has_usable_tty() {
  (exec < /dev/tty) 2>/dev/null && (exec > /dev/tty) 2>/dev/null
}

prompt_yn() {
  local prompt_msg="$1"
  local default_ans="$2"
  local env_override="${3:-}"
  local reply=""

  if [ -n "$env_override" ]; then
    reply="$env_override"
  elif has_usable_tty; then
    printf "%b" "$prompt_msg" > /dev/tty
    read -r reply < /dev/tty || reply="$default_ans"
  elif [ -t 0 ]; then
    printf "%b" "$prompt_msg"
    read -r reply || reply="$default_ans"
  else
    reply="$default_ans"
  fi

  reply="$(printf '%s' "$reply" | tr '[:upper:]' '[:lower:]' | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
  case "$reply" in
    y|yes|true|1) return 0 ;;
    n|no|false|0) return 1 ;;
    "")
      case "$(printf '%s' "$default_ans" | tr '[:upper:]' '[:lower:]')" in
        y|yes|true|1) return 0 ;;
        *) return 1 ;;
      esac
      ;;
    *) return 1 ;;
  esac
}

read_env_val() {
  local key="$1"
  local env_file="$2"
  if [ -f "$env_file" ]; then
    grep -E "^${key}=" "$env_file" 2>/dev/null | head -n1 | cut -d'=' -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" || true
  fi
}

ENV_FILE="${INSTALL_DIR}/.env"
DB_NAME="$(read_env_val DB_NAME "$ENV_FILE")"
DB_USER="$(read_env_val DB_USER "$ENV_FILE")"
PUBLIC_PORT="$(read_env_val PANEL_SSL_PORT "$ENV_FILE")"
APP_PORT="$(read_env_val APP_PORT "$ENV_FILE")"
DB_NAME="${DB_NAME:-basepanel_db}"
DB_USER="${DB_USER:-basepanel_user}"

echo -e "\n${RED}${BOLD}======================================================================${NC}"
echo -e "${RED}${BOLD}  BasePanel Uninstaller${NC}"
echo -e "${RED}${BOLD}======================================================================${NC}"
log_info "Target install directory: ${INSTALL_DIR}"

# 1. Stop & Remove Systemd Services
for svc in "$SERVICE_NAME" "$LEGACY_SERVICE_NAME"; do
  if systemctl list-unit-files 2>/dev/null | grep -q "^${svc}\.service" || [ -f "/etc/systemd/system/${svc}.service" ]; then
    log_info "Stopping and removing systemd service: ${svc}..."
    systemctl disable --now "${svc}" 2>/dev/null || true
    rm -f "/etc/systemd/system/${svc}.service"
  fi
done
systemctl daemon-reload 2>/dev/null || true
log_success "Systemd services removed."

# 2. Remove Nginx Config & SSL Certificates
if [ -e /etc/nginx/sites-enabled/basepanel.conf ] || [ -e /etc/nginx/sites-available/basepanel.conf ]; then
  log_info "Removing BasePanel Nginx site & SSL certificates..."
  rm -f /etc/nginx/sites-enabled/basepanel.conf /etc/nginx/sites-available/basepanel.conf
  rm -f /etc/nginx/ssl/basepanel.crt /etc/nginx/ssl/basepanel.key
  if command -v nginx >/dev/null 2>&1 && nginx -t >/dev/null 2>&1; then
    systemctl reload nginx >/dev/null 2>&1 || true
  fi
  log_success "Nginx configuration removed."
fi

# 3. Remove UFW rule if present
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  for p in "$PUBLIC_PORT" "$APP_PORT"; do
    if [ -n "$p" ] && [[ "$p" =~ ^[0-9]+$ ]]; then
      ufw delete allow "${p}/tcp" >/dev/null 2>&1 || true
    fi
  done
fi

# 4. Remove Application Directory
if [ -d "$INSTALL_DIR" ]; then
  if prompt_yn "${BOLD}Remove application directory '${INSTALL_DIR}'? [Y/n]: ${NC}" "y" "${REMOVE_FILES:-}"; then
    case "$INSTALL_DIR" in
      "/"|"/root"|"/home"|"/etc"|"/usr"|"/var"|"/opt")
        log_warning "Refusing to delete unsafe path: ${INSTALL_DIR}"
        ;;
      *)
        if [ "$SCRIPT_DIR" = "$INSTALL_DIR" ]; then
          cd /tmp || cd /
        fi
        rm -rf "$INSTALL_DIR"
        log_success "Removed ${INSTALL_DIR}."
        ;;
    esac
  else
    log_info "Kept application directory ${INSTALL_DIR}."
  fi
fi

# 5. Optionally Drop PostgreSQL Database & User
if command -v psql >/dev/null 2>&1 && id postgres >/dev/null 2>&1; then
  if prompt_yn "${BOLD}Drop PostgreSQL database '${DB_NAME}' and user '${DB_USER}'? [y/N]: ${NC}" "n" "${DROP_DB:-}"; then
    if [[ "$DB_NAME" =~ ^[A-Za-z0-9_]+$ ]]; then
      sudo -u postgres psql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB_NAME}' AND pid <> pg_backend_pid();" >/dev/null 2>&1 || true
      sudo -u postgres psql -c "DROP DATABASE IF EXISTS \"${DB_NAME}\";" >/dev/null 2>&1 || true
      log_success "Dropped PostgreSQL database '${DB_NAME}'."
    fi
    if [[ "$DB_USER" =~ ^[A-Za-z0-9_]+$ ]] && [ "$DB_USER" != "postgres" ]; then
      sudo -u postgres psql -c "DROP USER IF EXISTS \"${DB_USER}\";" >/dev/null 2>&1 || true
      log_success "Dropped PostgreSQL user '${DB_USER}'."
    fi
  else
    log_info "Kept PostgreSQL database '${DB_NAME}'."
  fi
fi

echo -e "\n${GREEN}${BOLD}BasePanel uninstall completed.${NC}\n"
