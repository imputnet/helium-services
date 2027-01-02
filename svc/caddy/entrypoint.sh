#!/bin/sh
set -eu

: "${SERVICES_HOSTNAME:?}"

if [ "${EXTERNAL_TLS:-false}" = false ] && [ ! -e /certs/fullchain.pem ] && [ ! -e /certs/private.key ]; then
    exec caddy run --config /etc/caddy/Caddyfile
fi

export AUTO_HTTPS=off
export TLS_FILES="/certs/fullchain.pem /certs/private.key"
until [ -s /certs/fullchain.pem ] && [ -s /certs/private.key ]; do
    sleep 1
done

# Watch the directory so atomic replacements also trigger a reload.
# Caddy keeps the previous config if the new pair doesn't validate.
inotifywait -mq -e close_write,moved_to --format '%f' /certs |
while read -r file; do
    case "$file" in
        fullchain.pem|private.key) kill -USR1 "$$" ;;
    esac
done &

exec caddy run --config /etc/caddy/Caddyfile
