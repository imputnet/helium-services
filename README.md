# helium-services
Privacy-first cloud services for the
[Helium Browser](https://github.com/imputnet/helium).

This repo includes exactly what we use and host, down to Ansible playbooks.
All services are self-hostable.

## Services
- [caddy](svc/caddy) is a reverse proxy for all other services, and also serves
spellcheck dictionaries.
- [extension-proxy](svc/extension-proxy) proxies extension downloads from the
Chrome Web Store.
- [ubo](svc/ubo) mirrors uBlock Origin filter lists, along with
[Helium's own filters](filters).
- [bangs](svc/bangs) provides the list of !bangs used in Helium, generated
from [Kagi's bangs](https://github.com/kagisearch/bangs) with our own extras.
- [minidumpster](svc/minidumpster) handles and symbolicates crash reports.

## Utilities
- [sparkler](util/sparkler) generates the Sparkle appcast for macOS updates
from GitHub releases.
- [release-collector](util/release-collector) builds a manifest of the latest
Helium downloads for each platform, channel, and architecture.

## Self-hosting
Copy [`.env.example`](.env.example) to `.env`, fill it out and run
[`./setup.sh`](setup.sh). Caddy manages HTTPS automatically.
To manage certificates yourself, supply `private/certs/fullchain.pem`
and `private/certs/private.key` before starting the stack.

Upgrading from nginx? If acme.sh managed your certificates, move
`private/certs` aside first so Caddy can issue and renew its own.
Run `./setup.sh` to remove the old containers and free ports 80 and 443.

See [deploy](deploy) for the Ansible playbooks and Debian preseed file.

Everything else runs on its own:
- minidumpster has its own [compose.yml](svc/minidumpster/compose.yml) and
[example .env file](svc/minidumpster/.env.example), and runs alongside
Sentry's symbolicator.
- minipush has its own [compose.yml](svc/minipush/compose.yml) and
[example .env file](svc/minipush/.env.example).
- sparkler writes its output to disk every hour, or once with `--oneshot`.
release-collector runs once, so it's meant to be run on a schedule.
sparkler needs a GitHub repo, an Ed25519 signing key, and output dirs, as
shown in its [example .env file](util/sparkler/.env.example). release-collector
only needs `OUTPUT_JSON_PATH`. Both accept an optional `GITHUB_ACCESS_TOKEN`.

## License
All code in this repo is licensed under AGPL-3.0. See [LICENSE](LICENSE).
