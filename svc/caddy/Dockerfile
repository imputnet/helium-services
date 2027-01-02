FROM caddy:2.11.9-builder-alpine@sha256:9b3b78b3c3217d80a9c3b1ed0bef225f88a08b13b6ab49d2acb9c25236ce2d8b AS builder
RUN xcaddy build v2.11.9 \
    --with github.com/caddyserver/replace-response@80962887e4c680abfd1b11ce1403fa8cc0fdd3d6

FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
RUN apk add --no-cache curl inotify-tools
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
COPY entrypoint.sh /

HEALTHCHECK --start-period=30s --start-interval=3s CMD \
    curl -fsS --resolve "$SERVICES_HOSTNAME:443:127.0.0.1" \
    -o /dev/null "https://$SERVICES_HOSTNAME/bangs.json"

ENTRYPOINT ["/entrypoint.sh"]
