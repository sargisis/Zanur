#!/bin/bash
# Копия базы: .backup снимает её целой, даже если в это время кто-то отвечает. Храним 14 дней.
set -euo pipefail
umask 077
dir=/var/backups/zanur
mkdir -p "$dir"
file="$dir/zanur-$(date -u +%Y%m%d-%H%M%S).db"
sqlite3 -cmd ".timeout 10000" /var/lib/zanur/zanur.db ".backup '$file.part'"
[ "$(sqlite3 "$file.part" 'pragma integrity_check')" = ok ]
mv "$file.part" "$file"
find "$dir" -name 'zanur-*' -mmin +$((14 * 24 * 60)) -delete
echo "$file"
