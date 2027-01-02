#!/bin/sh

BANG_SOURCE="https://raw.githubusercontent.com/imputnet/helium-services/refs/heads/main/svc/bangs/bangs.json"
TMPFILE_PATH="/dev/shm/bangs/temp.txt"
OUTFILE_PATH="/dev/shm/bangs/bangs.json"

mkdir -p "$(dirname "$OUTFILE_PATH")"
while :; do
    set --
    if [ -s "$OUTFILE_PATH" ]; then
        set -- -z "$OUTFILE_PATH"
    fi

    rm -f "$TMPFILE_PATH" "$TMPFILE_PATH.gz"
    if curl --fail -m 5 "$@" -o "$TMPFILE_PATH" "$BANG_SOURCE" \
        && [ -s "$TMPFILE_PATH" ] \
        && ! cmp -s "$TMPFILE_PATH" "$OUTFILE_PATH"; then
        gzip -9c "$TMPFILE_PATH" > "$TMPFILE_PATH.gz" \
        && mv "$TMPFILE_PATH" "$OUTFILE_PATH" \
        && mv "$TMPFILE_PATH.gz" "$OUTFILE_PATH.gz"
    fi

    if [ -s "$OUTFILE_PATH" ]; then
        sleep 3600
    else
        sleep 10
    fi
done
