#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# NEXORA Interactive Enterprise Installer (based on BasePanel v1.4.2)
# Repository: https://github.com/shahbazimasoud/NexORA.git
# ==============================================================================

PANEL_VERSION="1.4.2"
if [ -f "./package.json" ]; then
  DETECTED_VER="$(node -p "require('./package.json').version" 2>/dev/null || true)"
  [ -n "${DETECTED_VER}" ] && PANEL_VERSION="${DETECTED_VER}"
fi
REPO_URL="${BASEPANEL_REPO_URL:-https://github.com/shahbazimasoud/NexORA.git}"
REPO_BRANCH="${BASEPANEL_BRANCH:-main}"
SERVICE_NAME="basepanel"
DEFAULT_INSTALL_DIR="${BASEPANEL_DIR:-/opt/basepanel}"

# Ensure full root PATH so dpkg/grub/service tools work cleanly under sudo/pipe
export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:${PATH:-}"
export DEBIAN_FRONTEND=noninteractive

GREEN='\033[0;32m'
CYAN='\033[0;36m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BOLD='\033[1m'
NC='\033[0m'

log_step()    { echo -e "\n${CYAN}${BOLD}==>${NC} ${BOLD}$1${NC}"; }
log_info()    { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[OK]${NC} $1"; }
log_warning() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error()   { echo -e "${RED}[ERROR]${NC} $1"; }

# ------------------------------------------------------------------------------
# Strict Root Privilege Verification
# ------------------------------------------------------------------------------
is_root() {
  if [ "${EUID:-}" = "0" ]; then
    return 0
  fi
  local uid_val
  uid_val="$(id -u 2>/dev/null || true)"
  case "$uid_val" in
    0) return 0 ;;
    *) return 1 ;;
  esac
}

if ! is_root; then
  log_error "This installer must be run directly as root (UID 0)."
  echo -e "${YELLOW}Usage:${NC} sudo bash install.sh"
  echo -e "${YELLOW}Or:${NC}    curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/install.sh | sudo bash"
  exit 1
fi

# ------------------------------------------------------------------------------
# Safe TTY Prompt Helper (Works for both local run & curl | sudo bash)
# ------------------------------------------------------------------------------
has_usable_tty() {
  (exec < /dev/tty) 2>/dev/null && (exec > /dev/tty) 2>/dev/null
}

prompt_read() {
  local prompt_msg="$1"
  local var_name="$2"
  local default_val="$3"
  local is_secret="${4:-false}"
  local user_input=""

  eval "local existing_val=\"\${$var_name:-}\""
  if [ -n "$existing_val" ]; then
    if [ "$is_secret" = "true" ]; then
      log_info "Using pre-configured value for ${var_name}: (hidden)"
    else
      log_info "Using pre-configured value for ${var_name}: ${existing_val}"
    fi
    return 0
  fi

  if has_usable_tty; then
    printf "%b" "$prompt_msg" > /dev/tty
    if [ "$is_secret" = "true" ]; then
      read -r -s user_input < /dev/tty || user_input=""
      echo "" > /dev/tty 2>/dev/null || true
    else
      read -r user_input < /dev/tty || user_input=""
    fi
  elif [ -t 0 ]; then
    printf "%b" "$prompt_msg"
    if [ "$is_secret" = "true" ]; then
      read -r -s user_input || user_input=""
      echo ""
    else
      read -r user_input || user_input=""
    fi
  else
    printf "%b" "$prompt_msg"
    user_input="$default_val"
    if [ "$is_secret" = "true" ]; then
      echo -e " ${YELLOW}[Default applied]${NC}"
    else
      echo -e " ${YELLOW}[Automated default: ${default_val}]${NC}"
    fi
  fi

  user_input=$(printf '%s' "$user_input" | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')
  if [ -z "$user_input" ]; then
    printf -v "$var_name" '%s' "$default_val"
  else
    printf -v "$var_name" '%s' "$user_input"
  fi
}

# ------------------------------------------------------------------------------
# APT / DPKG Safety Guards (Prevents locks & unrelated kernel removal failures)
# ------------------------------------------------------------------------------
GRUB_POSTRM_ORIG="/etc/kernel/postrm.d/zz-update-grub"
GRUB_POSTRM_BACKUP="/root/.basepanel-zz-update-grub.bak"
UNLOCKED_SYSDIRS=()

restore_grub_postrm() {
  if [ -f "$GRUB_POSTRM_BACKUP" ] && [ ! -e "$GRUB_POSTRM_ORIG" ]; then
    mv -f "$GRUB_POSTRM_BACKUP" "$GRUB_POSTRM_ORIG" 2>/dev/null || true
    log_info "Restored ${GRUB_POSTRM_ORIG}."
  fi
}

restore_sysdir_immutable() {
  if [ "${#UNLOCKED_SYSDIRS[@]}" -gt 0 ] && command -v chattr >/dev/null 2>&1; then
    local dir
    for dir in "${UNLOCKED_SYSDIRS[@]}"; do
      chattr +i "$dir" 2>/dev/null || true
      log_info "Restored immutable flag (+i) on ${dir}."
    done
    UNLOCKED_SYSDIRS=()
  fi
}

cleanup_apt_timers() {
  restore_sysdir_immutable
  restore_grub_postrm
  systemctl start apt-daily.timer 2>/dev/null || true
  systemctl start apt-daily-upgrade.timer 2>/dev/null || true
}
trap cleanup_apt_timers EXIT INT TERM

# Run apt/dpkg with clean root environment variables
run_clean_root_apt() {
  env \
    HOME=/root \
    USER=root \
    LOGNAME=root \
    PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" \
    TERM="${TERM:-xterm}" \
    LANG="${LANG:-C.UTF-8}" \
    DEBIAN_FRONTEND=noninteractive \
    "$@"
}

wait_for_dpkg_lock() {
  local waited=0
  while fuser /var/lib/dpkg/lock /var/lib/dpkg/lock-frontend /var/lib/apt/lists/lock /var/cache/apt/archives/lock >/dev/null 2>&1; do
    if [ "$waited" -ge 60 ]; then
      log_warning "APT/DPKG lock is still held after 60s; attempting to continue..."
      break
    fi
    log_info "Waiting for another apt/dpkg process to finish... (${waited}s)"
    sleep 3
    waited=$((waited + 3))
  done
}

is_pkg_installed() {
  dpkg -s "$1" >/dev/null 2>&1 && dpkg -s "$1" 2>/dev/null | grep -q "Status: install ok installed"
}

safe_apt_update() {
  wait_for_dpkg_lock
  local retries=3
  local count=0
  until run_clean_root_apt apt-get update -y; do
    count=$((count + 1))
    if [ "$count" -ge "$retries" ]; then
      log_warning "apt-get update completed with warnings; continuing with existing package index."
      return 0
    fi
    log_warning "apt-get update busy or interrupted. Retrying (${count}/${retries})..."
    wait_for_dpkg_lock
    sleep 3
  done
}

safe_apt_install() {
  local missing=()
  for pkg in "$@"; do
    if ! is_pkg_installed "$pkg"; then
      missing+=("$pkg")
    fi
  done

  if [ "${#missing[@]}" -eq 0 ]; then
    log_info "Required packages already installed: $*"
    return 0
  fi

  wait_for_dpkg_lock
  local retries=3
  local count=0
  local apt_log="/tmp/basepanel_apt.log"
  local running_kernel
  running_kernel="$(uname -r 2>/dev/null || true)"
  local grub_bypass_attempted=false
  local fix_broken_attempted=false

  apt_run_with_flags() {
    run_clean_root_apt apt-get "$@" \
      -y \
      --no-install-recommends \
      -o Dpkg::Options::="--force-confdef" \
      -o Dpkg::Options::="--force-confold"
  }

  while true; do
    if apt_run_with_flags install "${missing[@]}" 2>&1 | tee "$apt_log"; then
      rm -f "$apt_log"
      return 0
    fi

    # Handle unmet dependencies left behind by an interrupted apt/dpkg run
    if [ "$fix_broken_attempted" = "false" ] \
      && grep -qE "Unmet dependencies|fix-broken install" "$apt_log" 2>/dev/null; then
      fix_broken_attempted=true
      log_warning "Detected unmet package dependencies; running 'apt-get install -f' to repair..."
      run_clean_root_apt dpkg --configure -a >/dev/null 2>&1 || true
      if ! apt_run_with_flags install -f 2>&1 | tee "$apt_log"; then
        if [ "$grub_bypass_attempted" = "false" ] \
          && grep -qE "zz-update-grub|grub-mkconfig: You must run this as root" "$apt_log" 2>/dev/null \
          && [ -f "$GRUB_POSTRM_ORIG" ] \
          && is_root; then
          if [ -n "$running_kernel" ] && grep -q "Removing linux-image-${running_kernel}" "$apt_log" 2>/dev/null; then
            log_error "Refusing to bypass grub postrm for the currently running kernel (${running_kernel})."
            rm -f "$apt_log"
            return 1
          fi
          grub_bypass_attempted=true
          log_warning "Temporarily bypassing ${GRUB_POSTRM_ORIG} so 'apt-get install -f' can finish..."
          mv -f "$GRUB_POSTRM_ORIG" "$GRUB_POSTRM_BACKUP"
          run_clean_root_apt dpkg --configure -a >/dev/null 2>&1 || true
          apt_run_with_flags install -f 2>&1 | tee "$apt_log" || true
          restore_grub_postrm
          run_clean_root_apt update-grub >/dev/null 2>&1 || true
        fi
      fi
      # Recompute remaining missing packages after fix-broken
      local still_missing=()
      for pkg in "${missing[@]}"; do
        if ! is_pkg_installed "$pkg"; then
          still_missing+=("$pkg")
        fi
      done
      if [ "${#still_missing[@]}" -eq 0 ]; then
        log_success "All required packages are now installed after repairing dependencies."
        rm -f "$apt_log"
        return 0
      fi
      missing=("${still_missing[@]}")
      continue
    fi

    # If a pre-existing NON-RUNNING kernel removal is stuck specifically on
    # zz-update-grub ("grub-mkconfig: You must run this as root"), temporarily
    # move zz-update-grub aside for this dpkg run, restore it immediately, and retry.
    if [ "$grub_bypass_attempted" = "false" ] \
      && grep -qE "zz-update-grub|grub-mkconfig: You must run this as root" "$apt_log" 2>/dev/null \
      && [ -f "$GRUB_POSTRM_ORIG" ] \
      && is_root; then
      if [ -n "$running_kernel" ] && grep -q "Removing linux-image-${running_kernel}" "$apt_log" 2>/dev/null; then
        log_error "Refusing to bypass grub postrm for the currently running kernel (${running_kernel})."
        rm -f "$apt_log"
        return 1
      fi

      grub_bypass_attempted=true
      log_warning "Detected a stuck non-running kernel removal failing on zz-update-grub/grub-mkconfig."
      log_warning "Temporarily bypassing ${GRUB_POSTRM_ORIG} to clear the queue and install BasePanel packages..."
      mv -f "$GRUB_POSTRM_ORIG" "$GRUB_POSTRM_BACKUP"

      run_clean_root_apt dpkg --configure -a >/dev/null 2>&1 || true
      apt_run_with_flags install -f >/dev/null 2>&1 || true
      if apt_run_with_flags install "${missing[@]}" 2>&1 | tee "$apt_log"; then
        restore_grub_postrm
        log_info "Running update-grub best-effort after restoring postrm hook..."
        run_clean_root_apt update-grub >/dev/null 2>&1 || log_warning "update-grub reported a notice; BasePanel packages installed successfully."
        rm -f "$apt_log"
        return 0
      fi

      restore_grub_postrm
      continue
    fi

    # Fail fast with actionable diagnostics when the OS blocks writes to /usr/bin or /usr/sbin
    if grep -qE "Operation not permitted" "$apt_log" 2>/dev/null \
      && grep -qE "/usr/(s?bin|lib)" "$apt_log" 2>/dev/null; then
      log_error "The OS blocked dpkg from writing to /usr/bin or /usr/sbin (Operation not permitted)."
      echo -e "${YELLOW}This is a server-level OS restriction (NOT a GitHub token or BasePanel license check).${NC}"

      local lsattr_bin=""
      if command -v lsattr >/dev/null 2>&1; then
        lsattr_bin="$(command -v lsattr)"
      elif [ -x /usr/bin/lsattr ]; then
        lsattr_bin="/usr/bin/lsattr"
      fi

      local immutable_dirs=()
      if [ -n "$lsattr_bin" ]; then
        log_info "Directory attributes:"
        "$lsattr_bin" -d /usr/bin /usr/sbin /usr/local/bin 2>&1 || true
        while IFS= read -r imm_dir; do
          [ -n "$imm_dir" ] && immutable_dirs+=("$imm_dir")
        done < <("$lsattr_bin" -d /usr/bin /usr/sbin /usr/local/bin 2>/dev/null | awk '$1 ~ /i/ {print $2}')
      else
        log_warning "lsattr command is not available on this server."
      fi

      log_info "id binary & root mount check:"
      ls -la /usr/bin/id 2>&1 || true
      mount | grep -E ' on / | on /usr ' 2>&1 || true

      if [ "${#immutable_dirs[@]}" -gt 0 ] && command -v chattr >/dev/null 2>&1; then
        local do_unlock="n"
        if [ "${ALLOW_UNLOCK_SYSDIRS:-false}" = "true" ]; then
          do_unlock="y"
        elif has_usable_tty || [ -t 0 ]; then
          echo ""
          log_warning "Detected immutable flag (+i) on: ${immutable_dirs[*]}"
          prompt_read "${BOLD}Temporarily unlock (+i -> -i), install packages, and restore +i afterwards? (y/N): ${NC}" UNLOCK_CONFIRM "n"
          case "$(printf '%s' "$UNLOCK_CONFIRM" | tr '[:upper:]' '[:lower:]')" in
            y|yes) do_unlock="y" ;;
            *)     do_unlock="n" ;;
          esac
        fi

        if [ "$do_unlock" = "y" ]; then
          local unlocked_any=false
          local d
          for d in "${immutable_dirs[@]}"; do
            if chattr -i "$d" 2>/dev/null; then
              UNLOCKED_SYSDIRS+=("$d")
              unlocked_any=true
              log_info "Temporarily removed immutable flag from ${d}."
            else
              log_error "Failed to remove immutable flag from ${d}."
            fi
          done

          if [ "$unlocked_any" = "true" ]; then
            local install_ok=false
            run_clean_root_apt dpkg --configure -a >/dev/null 2>&1 || true
            apt_run_with_flags install -f >/dev/null 2>&1 || true
            if apt_run_with_flags install "${missing[@]}" 2>&1 | tee "$apt_log"; then
              install_ok=true
            fi
            restore_sysdir_immutable
            if [ "$install_ok" = "true" ]; then
              rm -f "$apt_log"
              return 0
            fi
          else
            restore_sysdir_immutable
          fi
        else
          echo -e "${YELLOW}To unlock manually (only if authorized on this server), run:${NC}"
          echo -e "  chattr -i ${immutable_dirs[*]}"
          echo -e "${YELLOW}Or re-run with:${NC}"
          echo -e "  curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/install.sh | sudo ALLOW_UNLOCK_SYSDIRS=true bash"
        fi
      else
        echo -e "${YELLOW}If no 'i' flag is shown above, check AppArmor/SELinux/EDR/VPS hardening or run inside a clean Ubuntu container/VM.${NC}"
      fi

      rm -f "$apt_log"
      return 2
    fi

    count=$((count + 1))
    if [ "$count" -ge "$retries" ]; then
      log_error "apt-get install failed for: ${missing[*]}"
      rm -f "$apt_log"
      return 1
    fi
    log_warning "APT install failed (attempt ${count}/${retries}); retrying in 5s..."
    wait_for_dpkg_lock
    sleep 5
  done
}

# ------------------------------------------------------------------------------
# Detect Install Directory & Existing .env Defaults
# ------------------------------------------------------------------------------
SCRIPT_DIR="$(pwd)"
if [ -f "${SCRIPT_DIR}/package.json" ] && grep -qiE '"name"\s*:\s*"basepanel"' "${SCRIPT_DIR}/package.json"; then
  INSTALL_DIR="$SCRIPT_DIR"
else
  INSTALL_DIR="$DEFAULT_INSTALL_DIR"
fi

# Banner
echo -e "${CYAN}${BOLD}"
cat <<EOF
======================================================================
   ____                 ____                  _
  | __ )  __ _ ___  ___|  _ \ __ _ _ __   ___| |
  |  _ \ / _\` / __|/ _ \ |_) / _\` | '_ \ / _ \ |
  | |_) | (_| \__ \  __/  __/ (_| | | | |  __/ |
  |____/ \__,_|___/\___|_|   \__,_|_| |_|\___|_|

        Enterprise Base Management Panel Installer
        Version: ${PANEL_VERSION}
        Repository: ${REPO_URL}
======================================================================
EOF
echo -e "${NC}"

# Auto-detect Server IP
DETECTED_IP=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
[ -z "$DETECTED_IP" ] && DETECTED_IP="127.0.0.1"

# Load existing values if upgrading and env var isn't already explicitly passed
if [ -f "${INSTALL_DIR}/.env" ]; then
  log_info "Existing configuration found at ${INSTALL_DIR}/.env (used as defaults)."
  read_env_val() {
    grep -E "^$1=" "${INSTALL_DIR}/.env" 2>/dev/null | head -n1 | cut -d'=' -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" || true
  }
  DEF_DOMAIN="$(read_env_val PANEL_DOMAIN)"
  DEF_USE_SSL="$(read_env_val USE_SSL)"
  DEF_SSL_PORT="$(read_env_val PANEL_SSL_PORT)"
  DEF_APP_PORT="$(read_env_val FRONTEND_PORT)"
  DEF_DB_NAME="$(read_env_val DB_NAME)"
  DEF_DB_USER="$(read_env_val DB_USER)"
  DEF_DB_PASS="$(read_env_val DB_PASSWORD)"
  DEF_DB_PORT="$(read_env_val DB_PORT)"
  DEF_ADMIN_USER="$(read_env_val ADMIN_USERNAME)"
  DEF_ADMIN_EMAIL="$(read_env_val ADMIN_EMAIL)"
  DEF_ADMIN_PASS="$(read_env_val ADMIN_INITIAL_PASSWORD)"
else
  DEF_DOMAIN=""
  DEF_USE_SSL=""
  DEF_SSL_PORT=""
  DEF_APP_PORT=""
  DEF_DB_NAME=""
  DEF_DB_USER=""
  DEF_DB_PASS=""
  DEF_DB_PORT=""
  DEF_ADMIN_USER=""
  DEF_ADMIN_EMAIL=""
  DEF_ADMIN_PASS=""
fi

# ------------------------------------------------------------------------------
# STEP 1: Network & Port Configuration
# ------------------------------------------------------------------------------
echo -e "\n${CYAN}${BOLD}╔══════════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}${BOLD}║         🌐  STEP 1: NETWORK, PORT & HTTPS CONFIGURATION              ║${NC}"
echo -e "${CYAN}${BOLD}╚══════════════════════════════════════════════════════════════════════╝${NC}\n"

prompt_read "${BOLD}Enter Server IP or Domain Name [Default: ${DEF_DOMAIN:-$DETECTED_IP}]: ${NC}" PANEL_DOMAIN "${DEF_DOMAIN:-$DETECTED_IP}"
prompt_read "${BOLD}Enable Nginx Reverse Proxy with HTTPS/SSL? (y/n) [Default: ${DEF_USE_SSL:-y}]: ${NC}" USE_SSL_INPUT "${DEF_USE_SSL:-y}"
case "$(printf '%s' "$USE_SSL_INPUT" | tr '[:upper:]' '[:lower:]')" in
  n|no|false|0) USE_SSL="false" ;;
  *)            USE_SSL="true" ;;
esac

if [ "$USE_SSL" = "true" ]; then
  while true; do
    prompt_read "${BOLD}Enter Public HTTPS / SSL Port [Default: ${DEF_SSL_PORT:-8443}]: ${NC}" PANEL_SSL_PORT "${DEF_SSL_PORT:-8443}"
    if [[ "$PANEL_SSL_PORT" =~ ^[0-9]+$ ]] && [ "$PANEL_SSL_PORT" -ge 1 ] && [ "$PANEL_SSL_PORT" -le 65535 ]; then
      break
    fi
    log_error "Invalid port number (must be 1-65535)."
    PANEL_SSL_PORT=""
  done
  INTERNAL_NODE_PORT="${APP_PORT:-3000}"
  if [ "$PANEL_SSL_PORT" -eq "$INTERNAL_NODE_PORT" ]; then
    INTERNAL_NODE_PORT="13000"
  fi
  PUBLIC_PORT="$PANEL_SSL_PORT"
  PUBLIC_SCHEME="https"
else
  while true; do
    prompt_read "${BOLD}Enter Panel HTTP Port [Default: ${DEF_APP_PORT:-3000}]: ${NC}" PANEL_HTTP_PORT "${DEF_APP_PORT:-3000}"
    if [[ "$PANEL_HTTP_PORT" =~ ^[0-9]+$ ]] && [ "$PANEL_HTTP_PORT" -ge 1 ] && [ "$PANEL_HTTP_PORT" -le 65535 ]; then
      break
    fi
    log_error "Invalid port number (must be 1-65535)."
    PANEL_HTTP_PORT=""
  done
  PANEL_SSL_PORT="$PANEL_HTTP_PORT"
  INTERNAL_NODE_PORT="$PANEL_HTTP_PORT"
  PUBLIC_PORT="$PANEL_HTTP_PORT"
  PUBLIC_SCHEME="http"
fi

# ------------------------------------------------------------------------------
# STEP 2: PostgreSQL Database Configuration
# ------------------------------------------------------------------------------
echo -e "\n${PURPLE}${BOLD}╔══════════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${PURPLE}${BOLD}║         🐘  STEP 2: POSTGRESQL DATABASE CONFIGURATION                ║${NC}"
echo -e "${PURPLE}${BOLD}╚══════════════════════════════════════════════════════════════════════╝${NC}\n"

prompt_read "${BOLD}Enter PostgreSQL Database Name [Default: ${DEF_DB_NAME:-basepanel_db}]: ${NC}" DB_NAME "${DEF_DB_NAME:-basepanel_db}"
prompt_read "${BOLD}Enter PostgreSQL Database Username [Default: ${DEF_DB_USER:-basepanel_user}]: ${NC}" DB_USER "${DEF_DB_USER:-basepanel_user}"

if [ -n "$DEF_DB_PASS" ]; then
  prompt_read "${BOLD}Enter PostgreSQL Database Password [ENTER to keep existing]: ${NC}" DB_PASSWORD_INPUT "" "true"
  DB_PASSWORD="${DB_PASSWORD_INPUT:-$DEF_DB_PASS}"
else
  prompt_read "${BOLD}Enter PostgreSQL Database Password [ENTER to auto-generate]: ${NC}" DB_PASSWORD_INPUT "" "true"
  if [ -z "$DB_PASSWORD_INPUT" ]; then
    DB_PASSWORD=$(openssl rand -base64 18 2>/dev/null | tr -dc 'a-zA-Z0-9' | head -c 20 || echo "BpDbPass_$(date +%s)")
    log_success "Generated secure random database password."
  else
    DB_PASSWORD="$DB_PASSWORD_INPUT"
  fi
fi

while true; do
  prompt_read "${BOLD}Enter PostgreSQL Port [Default: ${DEF_DB_PORT:-5432}]: ${NC}" DB_PORT "${DEF_DB_PORT:-5432}"
  if [[ "$DB_PORT" =~ ^[0-9]+$ ]] && [ "$DB_PORT" -ge 1 ] && [ "$DB_PORT" -le 65535 ]; then
    break
  fi
  log_error "Invalid port number (must be 1-65535)."
  DB_PORT=""
done
DB_HOST="${DB_HOST:-127.0.0.1}"

# ------------------------------------------------------------------------------
# STEP 3: Super Administrator Account Configuration
# ------------------------------------------------------------------------------
echo -e "\n${GREEN}${BOLD}╔══════════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}${BOLD}║         👤  STEP 3: SUPER ADMINISTRATOR ACCOUNT                      ║${NC}"
echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════════════════════════════════╝${NC}\n"

prompt_read "${BOLD}Enter Super Admin Username [Default: ${DEF_ADMIN_USER:-admin}]: ${NC}" ADMIN_USERNAME "${DEF_ADMIN_USER:-admin}"
prompt_read "${BOLD}Enter Super Admin Email [Default: ${DEF_ADMIN_EMAIL:-admin@basepanel.internal}]: ${NC}" ADMIN_EMAIL "${DEF_ADMIN_EMAIL:-admin@basepanel.internal}"
ADMIN_FULL_NAME="${ADMIN_FULL_NAME:-مدیر ارشد سیستم (Super Administrator)}"
prompt_read "${BOLD}Enter Super Admin Password [Default: ${DEF_ADMIN_PASS:-admin123}]: ${NC}" ADMIN_INITIAL_PASSWORD "${DEF_ADMIN_PASS:-admin123}" "false"

echo ""
log_info "Installation Summary:"
log_info "  • Install Directory : ${INSTALL_DIR}"
log_info "  • Panel URL         : ${PUBLIC_SCHEME}://${PANEL_DOMAIN}:${PUBLIC_PORT}"
if [ "$USE_SSL" = "true" ]; then
  log_info "  • Mode              : Nginx Reverse Proxy + Self-Signed HTTPS (Internal Node Port: ${INTERNAL_NODE_PORT})"
else
  log_info "  • Mode              : Direct HTTP on Node.js Port ${INTERNAL_NODE_PORT}"
fi
log_info "  • PostgreSQL        : ${DB_NAME} (user: ${DB_USER}, host: ${DB_HOST}:${DB_PORT})"
log_info "  • Super Admin       : ${ADMIN_USERNAME} (${ADMIN_EMAIL})"
echo ""

# ------------------------------------------------------------------------------
# 4. System Dependencies (Safe APT — Never Upgrades Unrelated Kernels)
# ------------------------------------------------------------------------------
log_step "Installing required system packages..."
if command -v apt-get >/dev/null 2>&1; then
  systemctl stop unattended-upgrades 2>/dev/null || true
  systemctl stop apt-daily.timer 2>/dev/null || true
  systemctl stop apt-daily-upgrade.timer 2>/dev/null || true

  wait_for_dpkg_lock
  # Attempt to finalize any interrupted installs without triggering unrelated removals
  if dpkg --audit 2>/dev/null | grep -q .; then
    log_warning "Found partially configured dpkg packages; attempting dpkg --configure -a..."
    run_clean_root_apt dpkg --configure -a 2>/dev/null || log_warning "dpkg --configure -a reported warnings; continuing..."
  fi

  safe_apt_update

  PKGS=(curl git ca-certificates gnupg openssl ssl-cert postgresql-client-common postgresql-common postgresql postgresql-contrib postgresql-client)
  if [ "$USE_SSL" = "true" ]; then
    PKGS+=(nginx)
  fi

  apt_rc=0
  safe_apt_install "${PKGS[@]}" || apt_rc=$?
  if [ "$apt_rc" -eq 2 ]; then
    exit 1
  elif [ "$apt_rc" -ne 0 ]; then
    log_error "Could not install required packages via apt-get."
    echo -e "${YELLOW}Fix any broken system packages (e.g. linux-image-*) and re-run install.sh as root.${NC}"
    exit 1
  fi
elif command -v dnf >/dev/null 2>&1; then
  dnf install -y curl git ca-certificates openssl postgresql-server postgresql-contrib $([ "$USE_SSL" = "true" ] && echo "nginx")
else
  log_warning "Unsupported package manager. Ensure Node.js 20+, git, openssl, and PostgreSQL are installed."
fi

# ------------------------------------------------------------------------------
# 5. Node.js 20/22 LTS Installation (with Prebuilt Binary Fallback)
# ------------------------------------------------------------------------------
NODE_MAJOR=$(node -v 2>/dev/null | cut -d. -f1 | tr -d 'v' || echo "0")
NODE_MAJOR=${NODE_MAJOR:-0}
if [ "$NODE_MAJOR" -lt 20 ]; then
  log_step "Installing Node.js 22 LTS..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null 2>&1 || true
    safe_apt_install nodejs || true
  fi

  NODE_MAJOR=$(node -v 2>/dev/null | cut -d. -f1 | tr -d 'v' || echo "0")
  NODE_MAJOR=${NODE_MAJOR:-0}
  if [ "$NODE_MAJOR" -lt 20 ]; then
    log_warning "Falling back to official Node.js 22 LTS binary tarball..."
    ARCH=$(uname -m)
    case "$ARCH" in
      x86_64) NODE_ARCH="x64" ;;
      aarch64|arm64) NODE_ARCH="arm64" ;;
      *) NODE_ARCH="x64" ;;
    esac
    NODE_DIST="node-v22.14.0-linux-${NODE_ARCH}"
    rm -rf "/tmp/${NODE_DIST}" "/tmp/${NODE_DIST}.tar.xz"
    curl -fsSL "https://nodejs.org/dist/v22.14.0/${NODE_DIST}.tar.xz" -o "/tmp/${NODE_DIST}.tar.xz"
    tar -xJf "/tmp/${NODE_DIST}.tar.xz" -C /usr/local --strip-components=1
    rm -f "/tmp/${NODE_DIST}.tar.xz"
  fi
fi
log_success "Node.js $(node -v) ready."

# ------------------------------------------------------------------------------
# 6. Clone or Update BasePanel Repository
# ------------------------------------------------------------------------------
log_step "Fetching NEXORA repository (${REPO_URL}) into ${INSTALL_DIR}..."
if [ -d "${INSTALL_DIR}/.git" ]; then
  git -C "${INSTALL_DIR}" remote set-url origin "${REPO_URL}" 2>/dev/null || true
  if git -C "${INSTALL_DIR}" fetch --force origin "${REPO_BRANCH}"; then
    # Backup runtime .env and database_store.json before hard sync
    if [ -f "${INSTALL_DIR}/.env" ]; then cp -f "${INSTALL_DIR}/.env" "/tmp/.nexora_env.bak"; fi
    if [ -f "${INSTALL_DIR}/backend/database_store.json" ]; then cp -f "${INSTALL_DIR}/backend/database_store.json" "/tmp/.nexora_db.bak"; fi
    git -C "${INSTALL_DIR}" reset --hard FETCH_HEAD
    if [ -f "/tmp/.nexora_env.bak" ]; then mv -f "/tmp/.nexora_env.bak" "${INSTALL_DIR}/.env"; fi
    if [ -f "/tmp/.nexora_db.bak" ]; then mv -f "/tmp/.nexora_db.bak" "${INSTALL_DIR}/backend/database_store.json"; fi
  else
    log_warning "Could not fetch origin/${REPO_BRANCH}; keeping existing files."
  fi
else
  mkdir -p "$(dirname "${INSTALL_DIR}")"
  git clone -b "${REPO_BRANCH}" "${REPO_URL}" "${INSTALL_DIR}"
fi

# ------------------------------------------------------------------------------
# 7. PostgreSQL Service & Database Provisioning
# ------------------------------------------------------------------------------
log_step "Configuring PostgreSQL database '${DB_NAME}' and user '${DB_USER}'..."
if systemctl list-unit-files | grep -q postgresql; then
  systemctl enable --now postgresql 2>/dev/null || service postgresql start 2>/dev/null || true
  PG_READY=false
  for _ in $(seq 1 12); do
    if sudo -u postgres psql -p "$DB_PORT" -c "SELECT 1;" >/dev/null 2>&1 || sudo -u postgres psql -c "SELECT 1;" >/dev/null 2>&1; then
      PG_READY=true
      break
    fi
    sleep 1
  done

  if [ "$PG_READY" = "true" ]; then
    DB_PASS_SQL="${DB_PASSWORD//\'/\'\'}"
    sudo -u postgres psql -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '${DB_USER}') THEN CREATE USER \"${DB_USER}\" WITH PASSWORD '${DB_PASS_SQL}'; END IF; END \$\$;"
    sudo -u postgres psql -c "ALTER USER \"${DB_USER}\" WITH PASSWORD '${DB_PASS_SQL}';"
    if ! sudo -u postgres psql -lqt | cut -d \| -f 1 | awk '{$1=$1};1' | grep -qx "${DB_NAME}"; then
      sudo -u postgres psql -c "CREATE DATABASE \"${DB_NAME}\" OWNER \"${DB_USER}\";"
      log_success "Created PostgreSQL database '${DB_NAME}'."
    else
      sudo -u postgres psql -c "ALTER DATABASE \"${DB_NAME}\" OWNER TO \"${DB_USER}\";" || true
    fi
    sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE \"${DB_NAME}\" TO \"${DB_USER}\";"
    sudo -u postgres psql -d "${DB_NAME}" -c "GRANT ALL ON SCHEMA public TO \"${DB_USER}\";" >/dev/null 2>&1 || true

    if [ -f "${INSTALL_DIR}/backend/schema.sql" ]; then
      sudo -u postgres psql -d "${DB_NAME}" -f "${INSTALL_DIR}/backend/schema.sql" >/dev/null 2>&1 || \
        PGPASSWORD="${DB_PASSWORD}" psql -h "${DB_HOST}" -p "${DB_PORT}" -U "${DB_USER}" -d "${DB_NAME}" -f "${INSTALL_DIR}/backend/schema.sql" >/dev/null 2>&1 || \
        log_warning "Schema auto-apply had warnings (server will finish initialization on boot)."
      sudo -u postgres psql -d "${DB_NAME}" -c "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO \"${DB_USER}\";" >/dev/null 2>&1 || true
      sudo -u postgres psql -d "${DB_NAME}" -c "GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO \"${DB_USER}\";" >/dev/null 2>&1 || true
      sudo -u postgres psql -d "${DB_NAME}" -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO \"${DB_USER}\";" >/dev/null 2>&1 || true
      sudo -u postgres psql -d "${DB_NAME}" -c "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO \"${DB_USER}\";" >/dev/null 2>&1 || true
      log_success "Database schema applied and ownership assigned to '${DB_USER}'."
    fi
  else
    log_warning "PostgreSQL did not respond yet; continuing (BasePanel can initialize on boot)."
  fi
fi

# ------------------------------------------------------------------------------
# 8. Write Environment Configuration (.env)
# ------------------------------------------------------------------------------
log_step "Writing environment configuration (${INSTALL_DIR}/.env)..."
EXISTING_JWT=""
EXISTING_VAULT=""
if [ -f "${INSTALL_DIR}/.env" ]; then
  EXISTING_JWT=$(grep -E "^JWT_SECRET=" "${INSTALL_DIR}/.env" 2>/dev/null | head -n1 | cut -d'=' -f2- || true)
  EXISTING_VAULT=$(grep -E "^VAULT_SECRET=" "${INSTALL_DIR}/.env" 2>/dev/null | head -n1 | cut -d'=' -f2- || true)
fi
JWT_SECRET="${EXISTING_JWT:-$(openssl rand -hex 32)}"
VAULT_SECRET="${EXISTING_VAULT:-$(openssl rand -hex 32)}"

cat > "${INSTALL_DIR}/.env" <<EOF
NODE_ENV=production
HOST=0.0.0.0
PANEL_DOMAIN=${PANEL_DOMAIN}
USE_SSL=${USE_SSL}
PANEL_SSL_PORT=${PANEL_SSL_PORT}
APP_PORT=${INTERNAL_NODE_PORT}
FRONTEND_PORT=${INTERNAL_NODE_PORT}
PORT=${INTERNAL_NODE_PORT}

DB_HOST=${DB_HOST}
DB_PORT=${DB_PORT}
DB_NAME=${DB_NAME}
DB_USER=${DB_USER}
DB_PASSWORD=${DB_PASSWORD}

ADMIN_USERNAME=${ADMIN_USERNAME}
ADMIN_EMAIL=${ADMIN_EMAIL}
ADMIN_FULL_NAME="${ADMIN_FULL_NAME}"
ADMIN_INITIAL_PASSWORD=${ADMIN_INITIAL_PASSWORD}

JWT_SECRET=${JWT_SECRET}
VAULT_SECRET=${VAULT_SECRET}

GITHUB_REPO=shahbazimasoud/BasePanel
GITHUB_BRANCH=${REPO_BRANCH}
GITHUB_TOKEN=
EOF
chmod 600 "${INSTALL_DIR}/.env"
log_success "Saved ${INSTALL_DIR}/.env"

# ------------------------------------------------------------------------------
# 9. Install Dependencies & Build Production Bundle
# ------------------------------------------------------------------------------
log_step "Installing Node.js dependencies and building BasePanel..."
npm --prefix "${INSTALL_DIR}" install --no-audit --no-fund
npm --prefix "${INSTALL_DIR}" run build
chmod +x "${INSTALL_DIR}"/*.sh 2>/dev/null || true
log_success "Production build completed."

# ------------------------------------------------------------------------------
# 10. Systemd Service
# ------------------------------------------------------------------------------
log_step "Configuring systemd service (${SERVICE_NAME})..."
cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=BasePanel Enterprise Management Panel
After=network.target postgresql.service

[Service]
Type=simple
WorkingDirectory=${INSTALL_DIR}
EnvironmentFile=${INSTALL_DIR}/.env
Environment=NODE_ENV=production
ExecStart=$(command -v node) ${INSTALL_DIR}/dist/server.cjs
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable "${SERVICE_NAME}"
systemctl restart "${SERVICE_NAME}"
log_success "Service ${SERVICE_NAME} started/restarted."

# ------------------------------------------------------------------------------
# 11. Optional Nginx Reverse Proxy + Self-Signed HTTPS SSL
# ------------------------------------------------------------------------------
if [ "$USE_SSL" = "true" ] && command -v nginx >/dev/null 2>&1; then
  log_step "Configuring Nginx Reverse Proxy with HTTPS/SSL on port ${PANEL_SSL_PORT}..."
  SSL_DIR="/etc/nginx/ssl"
  SSL_CERT="${SSL_DIR}/basepanel.crt"
  SSL_KEY="${SSL_DIR}/basepanel.key"
  mkdir -p "${SSL_DIR}"

  if [ ! -f "${SSL_CERT}" ] || [ ! -f "${SSL_KEY}" ]; then
    CN_VAL="${PANEL_DOMAIN}"
    if [[ "${PANEL_DOMAIN}" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      SAN="IP:${PANEL_DOMAIN}"
    else
      SAN="DNS:${PANEL_DOMAIN}"
    fi
    openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
      -keyout "${SSL_KEY}" \
      -out "${SSL_CERT}" \
      -subj "/CN=${CN_VAL}/O=BasePanel" \
      -addext "subjectAltName=${SAN}" >/dev/null 2>&1 || \
    openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
      -keyout "${SSL_KEY}" \
      -out "${SSL_CERT}" \
      -subj "/CN=${CN_VAL}/O=BasePanel" >/dev/null 2>&1
    chmod 600 "${SSL_KEY}"
  fi

  NGINX_CONF="/etc/nginx/sites-available/basepanel.conf"
  cat > "${NGINX_CONF}" <<EOF
server {
    listen ${PANEL_SSL_PORT} ssl http2;
    listen [::]:${PANEL_SSL_PORT} ssl http2;
    server_name ${PANEL_DOMAIN} _;

    ssl_certificate ${SSL_CERT};
    ssl_certificate_key ${SSL_KEY};
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    error_page 497 301 =301 https://\$host:${PANEL_SSL_PORT}\$request_uri;
    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:${INTERNAL_NODE_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
EOF
  mkdir -p /etc/nginx/sites-enabled
  ln -sf "${NGINX_CONF}" /etc/nginx/sites-enabled/basepanel.conf
  if nginx -t >/dev/null 2>&1; then
    systemctl enable nginx >/dev/null 2>&1 || true
    systemctl reload nginx >/dev/null 2>&1 || systemctl restart nginx >/dev/null 2>&1 || true
    log_success "Nginx HTTPS configured on port ${PANEL_SSL_PORT}."
  else
    log_warning "nginx -t reported a configuration issue; check /etc/nginx/sites-available/basepanel.conf."
  fi
fi

# Firewall rule (UFW if active)
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow "${PUBLIC_PORT}/tcp" comment 'BasePanel Web Access' >/dev/null 2>&1 || true
  log_success "UFW rule allowed for TCP port ${PUBLIC_PORT}."
fi

# ------------------------------------------------------------------------------
# 12. Health Check & Final Summary
# ------------------------------------------------------------------------------
log_step "Verifying BasePanel health..."
HEALTH_OK=false
for _ in $(seq 1 15); do
  if curl -fsS --connect-timeout 2 "http://127.0.0.1:${INTERNAL_NODE_PORT}/api/health" >/dev/null 2>&1; then
    HEALTH_OK=true
    break
  fi
  sleep 1
done

if [ "$HEALTH_OK" = "true" ]; then
  log_success "BasePanel v${PANEL_VERSION} is healthy and responding!"
else
  log_warning "Health check timed out. Check logs with: journalctl -u ${SERVICE_NAME} -n 50 --no-pager"
fi

echo -e "\n${GREEN}${BOLD}======================================================================${NC}"
echo -e "${GREEN}${BOLD}  BasePanel v${PANEL_VERSION} Installation Complete!${NC}"
echo -e "${GREEN}${BOLD}======================================================================${NC}"
echo -e "  • ${BOLD}Access URL:${NC}       ${CYAN}${PUBLIC_SCHEME}://${PANEL_DOMAIN}:${PUBLIC_PORT}${NC}"
echo -e "  • ${BOLD}Internal Port:${NC}    ${INTERNAL_NODE_PORT} (127.0.0.1)"
echo -e "  • ${BOLD}PostgreSQL:${NC}       DB: ${DB_NAME} | User: ${DB_USER} | Port: ${DB_PORT}"
echo -e "  • ${BOLD}DB Password:${NC}      ${DB_PASSWORD}"
echo -e "  • ${BOLD}Super Admin User:${NC} ${YELLOW}${ADMIN_USERNAME}${NC} (${ADMIN_EMAIL})"
echo -e "  • ${BOLD}Admin Password:${NC}   ${YELLOW}${ADMIN_INITIAL_PASSWORD}${NC}"
echo -e "  • ${BOLD}Install Path:${NC}     ${INSTALL_DIR}"
echo -e "  • ${BOLD}Restart Command:${NC}  systemctl restart ${SERVICE_NAME}$([ "$USE_SSL" = "true" ] && echo " && systemctl restart nginx")"
echo -e "  • ${BOLD}Logs Command:${NC}     journalctl -u ${SERVICE_NAME} -f"
echo -e "  • ${BOLD}Uninstall Panel:${NC}  ${YELLOW}curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/uninstall.sh | sudo bash${NC}"
echo -e "  • ${BOLD}Uninstall (+DB):${NC}  ${YELLOW}curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/uninstall.sh | sudo DROP_DB=true bash${NC}"
echo -e "${GREEN}${BOLD}======================================================================${NC}\n"
