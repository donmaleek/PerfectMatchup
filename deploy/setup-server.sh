#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu server (for example a Contabo VPS). Run as root from the project folder:
#   sudo bash deploy/setup-server.sh yourdomain.com you@yourdomain.com
# The website is served on yourdomain.com (and www), the app and API on app.yourdomain.com.
set -euo pipefail
SITE_DOMAIN="${1:?usage: setup-server.sh <your-domain.com> <email>}"
SITE_DOMAIN="${SITE_DOMAIN#www.}"
DOMAIN="app.$SITE_DOMAIN"
EMAIL="${2:?usage: setup-server.sh <your-domain.com> <email>}"
cd "$(dirname "$0")/.."

echo "==> Installing Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

echo "==> Firewall: allow SSH, HTTP, HTTPS and the call relay"
if command -v ufw >/dev/null; then
  ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
  ufw allow 3478 >/dev/null; ufw allow 49160:49200/udp >/dev/null
  ufw --force enable >/dev/null
fi

echo "==> Swap (the web build needs memory on small servers)"
if [ "$(swapon --show | wc -l)" -eq 0 ]; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Creating .env"
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s|^SITE_DOMAIN=.*|SITE_DOMAIN=$SITE_DOMAIN|; s|^DOMAIN=.*|DOMAIN=$DOMAIN|; s|^ACME_EMAIL=.*|ACME_EMAIL=$EMAIL|; s|^ADMIN_EMAILS=.*|ADMIN_EMAILS=$EMAIL|" .env
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|; s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 48)|; s|^TURN_SECRET=.*|TURN_SECRET=$(openssl rand -hex 32)|" .env
  chmod 600 .env
  echo "    Wrote .env. Add your SMTP settings to it so password reset emails are sent."
else
  echo "    .env already exists, leaving it alone."
  if ! grep -q '^TURN_SECRET=' .env || grep -q '^TURN_SECRET=change-me' .env; then
    sed -i '/^TURN_SECRET=/d' .env; echo "TURN_SECRET=$(openssl rand -hex 32)" >> .env
    echo "    Added TURN_SECRET for voice and video calls."
  fi
fi

echo "==> Building and starting (first build takes several minutes)"
docker compose up -d --build

echo "==> Nightly backups at 03:15"
chmod +x deploy/backup.sh
( crontab -l 2>/dev/null | grep -v 'deploy/backup.sh'; echo "15 3 * * * cd $(pwd) && ./deploy/backup.sh >> /var/log/perfectmatch-backup.log 2>&1" ) | crontab -

echo
echo "Done. Once DNS for $SITE_DOMAIN, www.$SITE_DOMAIN and $DOMAIN points at this server:"
echo "  Website: https://$SITE_DOMAIN"
echo "  App:     https://$DOMAIN"
echo "Sign up with $EMAIL to get the admin tools."
