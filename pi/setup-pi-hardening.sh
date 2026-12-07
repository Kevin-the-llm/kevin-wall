#!/usr/bin/env bash
# setup-pi-hardening.sh -- safer defaults for a Raspberry Pi that only shows
# the wall. Idempotent. Run ON the Pi:
#
#   sudo ./setup-pi-hardening.sh               # apply the settings
#   sudo ./setup-pi-hardening.sh --upgrade-now # ...then install every pending
#                                              # update once (reboot after)
#
# What it does:
#   1. unattended-upgrades also takes the Raspberry Pi archive (kernel,
#      firmware, Wi-Fi firmware, the kiosk's Chromium). The stock config
#      allows Debian origins only, so these are never patched.
#   2. rpcbind / NFS client off. A wall mounts nothing over NFS.
set -euo pipefail

log() { printf '[pi-hardening] %s\n' "$*"; }
die() { printf '[pi-hardening] ERROR: %s\n' "$*" >&2; exit 1; }

require_root() {
  [[ $EUID -eq 0 ]] || die "must run as root: sudo $0"
}

allow_raspberry_pi_updates() {
  cat > /etc/apt/apt.conf.d/52unattended-upgrades-local <<'CONF'
// Managed by setup-pi-hardening.sh -- edit there, not here.
Unattended-Upgrade::Origins-Pattern {
        "origin=Raspberry Pi Foundation,codename=${distro_codename}";
};
CONF
  log "unattended-upgrades: Raspberry Pi Foundation origin added"
}

turn_off_rpcbind() {
  local unit
  for unit in rpcbind.socket rpcbind.service nfs-client.target; do
    systemctl disable --now "$unit" >/dev/null 2>&1 || true
  done
  systemctl mask rpcbind.socket rpcbind.service >/dev/null 2>&1 || true
  if ss -ltn | grep -q ':111 '; then
    die "something still listens on :111"
  fi
  log "rpcbind: off and masked"
}

upgrade_everything_now() {
  log "installing all pending updates (this takes a while)"
  apt-get update -qq
  # confold: keep the local version of a changed config file instead of
  # stopping to ask.
  DEBIAN_FRONTEND=noninteractive apt-get -y \
    -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold full-upgrade
  log "done -- reboot now: sudo reboot"
}

main() {
  require_root
  allow_raspberry_pi_updates
  turn_off_rpcbind
  if [[ "${1:-}" == "--upgrade-now" ]]; then
    upgrade_everything_now
  fi
  log "all steps done"
}

main "$@"
