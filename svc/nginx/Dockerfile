FROM nginx:1.31-alpine3.24-slim@sha256:16e1ee2677b0d3bd86f318c5d92e53e77fd84ee60a51313f712b805367059865

RUN apk add --no-cache inotify-tools curl

COPY nginx.conf.j2 *.sh /

HEALTHCHECK CMD \
    test -s /dev/shm/bangs/bangs.json && curl -f \
    --resolve "${SERVICES_HOSTNAME}:443:127.0.0.1" \
    -o /dev/null \
    "https://${SERVICES_HOSTNAME}/bangs.json"

ENTRYPOINT ["/entrypoint.sh"]
