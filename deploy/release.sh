#!/bin/bash
# Работает на сервере, запускает её deploy.mjs: собирает присланное и включает. Не поднялось - возвращает прошлую версию.
set -euo pipefail
src=$(cd "$(dirname "$0")/.." && pwd)
id=$(date -u +%Y%m%d-%H%M%S)
new=/opt/zanur/releases/$id
old=$(readlink -f /opt/zanur/current || true)

mkdir "$new"
trap 'rm -rf "$new"' ERR
# Собирает не root: чужому коду из зависимостей права администратора ни к чему.
sudo -u "$SUDO_USER" env -C "$src/backend" /usr/local/go/bin/go build -trimpath -o "$src/zanur" .
install -m 755 "$src/zanur" "$new/zanur"
cp -r "$src/backend/content" "$new/content"
cp -r "$src/frontend/dist" "$new/site"
cp -r "$src/mobile/dist" "$new/app"
chown -R root:root "$new"
chmod -R u=rwX,go=rX "$new"

install -m 755 "$src/deploy/zanur-backup.sh" /usr/local/sbin/zanur-backup
install -m 644 "$src"/deploy/zanur.service "$src"/deploy/zanur-backup.service "$src"/deploy/zanur-backup.timer /etc/systemd/system/
caddy validate --adapter caddyfile --config "$src/deploy/Caddyfile"
install -m 644 "$src/deploy/Caddyfile" /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable zanur
systemctl enable --now zanur-backup.timer
if [ -f /var/lib/zanur/zanur.db ]; then /usr/local/sbin/zanur-backup; fi # до миграций

trap - ERR
ln -sfn "$new" /opt/zanur/current
systemctl restart zanur
alive() {
  for _ in $(seq 20); do
    # Гостю сервер отвечает 401: значит, и программа, и база живы.
    [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/api/me)" = 401 ] && return 0
    sleep 0.5
  done
  return 1
}
if ! alive; then
  journalctl -u zanur -n 20 --no-pager
  if [ -n "$old" ] && [ -d "$old" ] && [ "$old" != "$new" ]; then
    ln -sfn "$old" /opt/zanur/current
    systemctl restart zanur
    echo "НЕ ПОДНЯЛОСЬ, вернул прошлую версию"
  else
    echo "НЕ ПОДНЯЛОСЬ"
  fi
  exit 1
fi
systemctl reload-or-restart caddy
ls -1d /opt/zanur/releases/* | sort | head -n -3 | xargs -r rm -rf # храним три последние
echo "ВЫЛОЖЕНО $id"
