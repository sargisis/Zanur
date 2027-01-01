#!/bin/bash
# Готовит чистую Ubuntu 24.04 к работе Zanur. Запускают один раз, повторный запуск ничего не портит.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
go=go1.27.5
go_sum=174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91

# Подкачка: памяти меньше гигабайта, SQLite без неё собирается впритык.
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get -y upgrade
apt-get -y install gcc libc6-dev sqlite3 curl gnupg debian-keyring debian-archive-keyring apt-transport-https unattended-upgrades

# Caddy из его официального хранилища: в Ubuntu лежит старый.
if [ ! -f /etc/apt/sources.list.d/caddy-stable.list ]; then
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update
fi
apt-get -y install caddy

if [ "$(/usr/local/go/bin/go env GOVERSION 2>/dev/null || true)" != "$go" ]; then
  curl -fsSL "https://go.dev/dl/$go.linux-amd64.tar.gz" -o /tmp/go.tar.gz
  echo "$go_sum  /tmp/go.tar.gz" | sha256sum -c
  rm -rf /usr/local/go
  tar -C /usr/local -xzf /tmp/go.tar.gz
  rm /tmp/go.tar.gz
fi

# Обновления безопасности ставятся сами. Если нужна перезагрузка, она будет ночью.
cat > /etc/apt/apt.conf.d/52zanur <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Origins-Pattern { "site=dl.cloudsmith.io"; };
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "01:30";
CONF

id zanur-app >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zanur-app
install -d -o zanur-app -g zanur-app -m 700 /var/lib/zanur
install -d -m 700 /var/backups/zanur
install -d /opt/zanur/releases
echo "СЕРВЕР ГОТОВ"
