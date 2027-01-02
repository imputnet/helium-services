#!/bin/sh
set -eu

# Switch the file, its encodings and their etags together.
publish() {
    ln -sfn "$1" "$2.next"
    mv -Tf "$2.next" "$2"
}

bangs() {
    cmp -s "$1" bangs/bangs.json && return 0

    # mkbangs emits comments and trailing commas in trigger lists.
    # Only normalize the copy being checked.
    sed '/^\/\//d' "$1" | jq -Rse '
        gsub(",\\s*]"; "]") | fromjson | type == "array" and length > 0
    ' >/dev/null || {
        echo "invalid bangs list, keeping the previous copy" >&2
        test -s bangs/bangs.json
        return
    }

    old=$(readlink bangs || true)
    next=$(mktemp -d bangs.XXXXXX)
    cp "$1" "$next/bangs.json"
    /compress.sh "$next/bangs.json"
    publish "$next" bangs
    case "$old" in bangs.??????) rm -r "$old" ;; esac
}

dictionaries() {
    revision=eb106bd524eea61487644fffeec0d229fa41791a
    dir="dict-$revision"
    test "$(readlink dict || true)" != "$dir" || return 0

    url="https://chromium.googlesource.com/chromium/deps/hunspell_dictionaries/+archive"
    until curl -fsS --max-time 300 "$url/$revision.tar.gz" -o dict.tar.gz; do
        sleep 60
    done
    mkdir -p "$dir"
    tar xzf dict.tar.gz -C "$dir"
    rm dict.tar.gz
    printf '%s\0' "$dir"/*.bdic | nice -n 15 xargs -0 -P 2 -n 1 /compress.sh
    publish "$dir" dict
}

# A cold start shouldn't depend on GitHub being reachable.
if [ ! -s bangs/bangs.json ]; then
    bangs /seed/bangs.json
fi

# Dictionary downloads can retry indefinitely.
url=https://raw.githubusercontent.com/imputnet/helium-services/refs/heads/main/svc/bangs/bangs.json
while :; do
    if curl -fsS --max-time 30 "$url" -o download; then
        bangs download
    fi
    sleep 3600
done &
worker=$!

dictionaries
wait "$worker"
