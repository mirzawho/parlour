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
