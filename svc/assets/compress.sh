#!/bin/sh
set -eu

# Caddy reads a separate validator for each representation.
for file do
    gzip -n9c "$file" > "$file.gz"
    brotli -q 11 -c "$file" > "$file.br"
    for variant in "$file" "$file.gz" "$file.br"; do
        digest=$(sha256sum "$variant")
        printf '"%s"\n' "${digest%% *}" > "$variant.etag"
    done
done
