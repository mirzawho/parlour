# Parlour server

Build from the repository root with Node 26+, pnpm 10.30.3 and Go 1.25+.

```sh
pnpm install --frozen-lockfile
sh apps/server/build.sh
cp -n apps/server/.env.example apps/server/.env
./apps/server/parlour
```

The executable uses `apps/server/.env` from the repository root, falling back
to `.env` in the working directory. Use literal assignments, one per line.
Environment variables override file values. Relative database paths in the file
resolve from the file's directory. Keep the private file out of version control.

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

The owner confirmed bot launch, automatic authentication, the account name
and session reuse after reload in Cat through a temporary HTTPS tunnel.
Photo display still needs a focused live check.

## Cat account compatibility

Set `CAT_AUTH_MODE=telegram-compatible` to enable the [account API](openapi.yaml).
Supply the Cat `BOT_TOKEN`, the public HTTPS `MINI_APP_URL`, and a separate
`CAT_SESSION_SECRET` containing 32 random bytes encoded as 64 hex characters.
Keep the key private. Use one bot poller per token. The API can run without
polling by leaving `CAT_BOT_MODE` unset.

The client posts the original signed string as `text/plain` to
`/api/v1/auth/cat`. The server checks the exact launch origin and the
[Mini App HMAC contract](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)
before parsing identity or writing SQLite. The signed `auth_date` must be
within the preceding five minutes. Future timestamps are rejected. An
accepted launch replaces the cookie and returns the account. On reload,
`GET /api/v1/me` reads only the account bound to the cookie.

The HTTPS-only, host-scoped, HttpOnly session is signed and expires after
eight hours. A captured launch can be replayed within its freshness window.
Use HTTPS, avoid logging payloads and keep the launch window short. Stateless
sessions cannot be individually revoked. Rotating the session secret
invalidates all sessions. The service worker bypasses `/api/`.

Direct photo references must be signed HTTPS URLs on the configured Cat
origin. Explicit null or empty photo data clears the reference. If the field
is omitted, the server can check [Cat's game API](https://catroom.ir/bots/api)
with the verified user ID. Only authorized bots can use `getAppUser`.
The returned ID must match, and `getFile` must confirm the candidate photo ID
and safe file path. An unavailable lookup preserves the previous reference.

Only the server constructs the authenticated download URL. The avatar route
rejects redirects, oversized downloads and non-JPEG/PNG responses. Unavailable
photos use the illustrated fallback. The account API returns neither external
URLs nor bot credentials.

To exercise the API locally, use the development server with `WEB_ROOT`
pointing to the static export and the tunnel forwarding to that listener.
Keep `MINI_APP_URL` aligned with the tunnel's current HTTPS origin. The
controlled fixtures validate the compatibility contract only. Do not assume
the real Cat client uses it until the owner verifies a fresh signed launch.
