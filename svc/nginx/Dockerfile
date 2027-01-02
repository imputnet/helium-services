FROM nginx:1.31-alpine3.24-slim@sha256:c293b28729906d97fa5302fce3bd79bd27a3ea9a5d9604e21c6ff0ebf14549fc

RUN apk add --no-cache inotify-tools curl

COPY nginx.conf.j2 *.sh /

HEALTHCHECK CMD \
    test -s /dev/shm/bangs/bangs.json && curl -f \
    --resolve "${SERVICES_HOSTNAME}:443:127.0.0.1" \
    -o /dev/null \
    "https://${SERVICES_HOSTNAME}/bangs.json"

ENTRYPOINT ["/entrypoint.sh"]
