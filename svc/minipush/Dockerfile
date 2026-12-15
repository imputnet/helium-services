FROM denoland/deno:alpine-2.9.9@sha256:745ae2e79e43783b1847e2ab2af42d1ce86ae16ac8c48957ced7c227483b4ff4 AS base
RUN apk add --no-cache curl
USER deno
WORKDIR /app
COPY . .
RUN deno cache --frozen main.ts

HEALTHCHECK --start-period=3s --start-interval=5s --interval=5m --timeout=10s \
        CMD curl -f ${MINIPUSH_UNIX_SOCKET:+--unix-socket "$MINIPUSH_UNIX_SOCKET"} \
            "http://localhost:${MINIPUSH_PORT:-10001}/healthcheck"

CMD ["deno", "task", "start"]
