#!/bin/sh
set -eu

: "${SERVICES_HOSTNAME:?}"
until [ -s /certs/fullchain.pem ] && [ -s /certs/private.key ]; do
    sleep 1
done

# acme.sh writes in place, ansible renames files into the directory.
# Caddy keeps the previous config if the new pair doesn't validate.
inotifywait -mq -e close_write,moved_to --format '%f' /certs |
while read -r file; do
    case "$file" in
        fullchain.pem|private.key) kill -USR1 "$$" ;;
    esac
done &

exec caddy run --config /etc/caddy/Caddyfile
