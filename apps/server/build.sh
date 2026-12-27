#!/bin/sh
set -eu
cd "$(dirname "$0")"

# The embedded Cat build requires account verification. A standalone export remains available.
NEXT_PUBLIC_CAT_MODE="${NEXT_PUBLIC_CAT_MODE:-required}" pnpm --filter @parlour/web build "$@"
# Stage a fresh export, including dotfiles and _next, without stale chunks.
stage=$(mktemp -d ./dist.XXXXXX)
trap 'rm -rf "$stage"' EXIT
cp -R ../web/out/. "$stage/"
rm -rf dist
mv "$stage" dist
CGO_ENABLED=0 go build -tags production -o parlour .
