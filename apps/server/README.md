# Parlour server

Build from the repository root with Node 26+, pnpm 10.30.3 and Go 1.25+.

```sh
pnpm install --frozen-lockfile
sh apps/server/build.sh
HTTP_ADDR=127.0.0.1:8080 DATABASE_PATH=./data/users.db ./apps/server/parlour
```

The script builds the web export and PWA manifest, replaces the generated
`apps/server/dist` with the complete export and compiles the production binary.
The executable serves the assets and `GET /health` on the same origin. Only
the SQLite directory needs writable storage. Node and pnpm are build tools.

The production tag requires the generated export. Run the build script after
changing the web app. The binary reads its frontend from the embedded files
even when `WEB_ROOT` is set.

## Development

To iterate on Go against an existing export without copying or embedding it,
run from the repository root.

```sh
cd apps/server
go test ./...
WEB_ROOT=../web/out HTTP_ADDR=127.0.0.1:8080 DATABASE_PATH=./data/users.db go run .
```

Use a trusted export directory for `WEB_ROOT`. With this variable unset, the
development build serves the health endpoint without an export. The Go unit
tests use in-memory file fixtures and temporary databases.

## Cat bot compatibility mode

The bot is off by default. To opt into the experimental compatibility client,
set `CAT_BOT_MODE=telegram-compatible`, supply `BOT_TOKEN` through the
environment and set `MINI_APP_URL` to the HTTPS launch URL. The HTTPS origin
`BOT_API_BASE_URL` defaults to `https://cr0.ir`. The client rejects Telegram
origins and does not follow redirects. Run one instance per bot token.

The [reference bot](https://github.com/mirzawho/cat-bugbot) describes
Telegram-compatible behavior. The owner's intended Cat origin is documented
in [#9](https://github.com/mirzawho/parlour/issues/9). Neither establishes
the actual Cat protocol. The Cat origin was unreachable during development
and no authoritative Cat specification or controlled client was available.

The local HTTPS fixtures exercise these assumptions:

- JSON POST to `/bot{token}/getUpdates` with a 25-second long poll and an
  integer offset. The response contains `ok` and an array of updates.
- A private `/start` message triggers JSON POST to `/bot{token}/sendMessage`
  with a Persian greeting and an inline `web_app` button. A successful reply
  includes a message ID. No menu button is configured.
- The poller advances its in-memory offset after successful handling. A lost
  acknowledgement or restart can repeat a welcome. Failed requests back off
  from one to thirty seconds. Logs omit request URLs and API error bodies.

Live polling, sending and Mini App launch remain unverified. Cat's WebView
bridge, signed launch fields, verification scheme, avatar and file endpoints
are unknown. A controlled launch or authoritative documentation is needed
before relying on them for account identity.
