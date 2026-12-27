#!/bin/sh
# Runs all pure-Blood unit tests for orpc, os_crypto, and orpc_session.
# When orpc_sample/test/node_modules is installed alongside Bun, the TS/Blood parity suite runs too.
set -e
cd "$(dirname "$0")" || exit 2
[ "$(uname)" != Darwin ] || export LIBRARY_PATH="${LIBRARY_PATH:-$(brew --prefix openssl@3)/lib}"
BLOOD="${BLOOD:-blood}"

"$BLOOD" test --all-reaching orpc os_crypto orpc_session

if command -v bun >/dev/null 2>&1 && [ -d orpc_sample/test/node_modules/server-1 ]; then
  BLOOD="$BLOOD" bun test orpc_sample/test/orpc.test.ts
fi
