#!/bin/sh
set -ae
. ./.env
set +a

docker compose build \
  && docker compose up -d

alias acme="docker compose exec acme.sh"

# Caddy needs a certificate before it can serve the first HTTP challenge.
if [ ! -s private/certs/fullchain.pem ] && [ ! -s private/certs/private.key ]; then
    acme openssl req -x509 -newkey rsa:2048 -nodes -days 7 \
        -subj "/CN=$SERVICES_HOSTNAME" -addext "subjectAltName=DNS:$SERVICES_HOSTNAME" \
        -keyout /certs/private.key -out /certs/fullchain.pem
fi

acme --set-default-ca --server letsencrypt
acme --register-account -m "$SSL_CERT_EMAIL"

acme \
    --issue -w /webroot/ \
    --keylength ec-384 \
    --server letsencrypt \
    -d "$SERVICES_HOSTNAME"

acme \
    --install-cert \
    --fullchain-file /certs/fullchain.pem \
    --key-file /certs/private.key \
    -d "$SERVICES_HOSTNAME"

echo "done!"
