FROM denoland/deno:alpine-2.9.9@sha256:745ae2e79e43783b1847e2ab2af42d1ce86ae16ac8c48957ced7c227483b4ff4 AS base
USER deno

FROM base AS builder

WORKDIR /app
COPY . .
RUN deno cache main.ts

ENTRYPOINT ["deno", "run", "-A", "main.ts"]
