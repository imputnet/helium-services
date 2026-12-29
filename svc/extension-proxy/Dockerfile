FROM rust:1.100.1-alpine3.24@sha256:8dff9d92dbf2ec89a5f1dca2cc9f1e8fff245268023e8697a1c219c5c175f31d AS builder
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
