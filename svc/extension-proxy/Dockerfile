FROM rust:1.101.0-alpine3.24@sha256:35e1d77c3d3b5ba76e45a220f399bb331f6fdec5542b902bbbf76f4cd5c925ac AS builder
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked && cp target/release/extension-proxy /

FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e
RUN apk add --no-cache ca-certificates curl
COPY --from=builder /extension-proxy /usr/local/bin/
USER nobody

HEALTHCHECK --start-period=3s --start-interval=5s --interval=5m --timeout=10s \
        CMD curl -f "http://localhost:8000/health"

CMD ["extension-proxy"]
