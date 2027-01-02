# orpc-blood

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> [!WARNING]
> **Experimental AI slop — not production software.**
> This is an AI-generated experiment put online as-is in case anyone wants to waste some tokens exploring or building on it. Expect rough edges and no maintenance guarantees.

Pure-[Blood](https://github.com/anomalyco/blood) (`0.0.30`) implementation of the [oRPC](https://github.com/unnoq/orpc) v1 & v2 HTTP wire protocol, [Zod](https://github.com/colinhacks/zod) 4 input validation refusals, and HMAC-SHA256 signed session cookies.

A Blood server using `orpc-blood` speaks the same byte-for-byte JSON wire format as a TypeScript `@orpc/server` so an existing `@orpc/client` cannot tell them apart.

## Packages

| Package | Folder | Dependencies | What it does |
| --- | --- | --- | --- |
| `orpc` | `orpc/` | None (pure Blood) | oRPC **1.17.3** (`Version.V1`) & **2.0.0-beta.48** (`Version.V2`) envelopes, `Date` meta marks, `ORPCError` responses, and Zod **4.6.7** input refusals |
| `orpc.session` | `orpc_session/` | `os.crypto` (OpenSSL 3) | Reads and verifies HMAC-SHA256 signed session cookies (`better-call` / Better Auth / Hono format) |
| `os.crypto` | `os_crypto/` | OpenSSL 3 (`libcrypto`) | Constant-time/audited SHA-256, HMAC-SHA256, AES-256-GCM, and CSPRNG via OpenSSL 3 |
| `orpc.sample` | `orpc_sample/` | `http` (Blood) | Example server and TypeScript/Bun differential parity suite against real `@orpc/client` & `@orpc/server` |

## Install

Blood `0.0.30`. Add the `Dep` entries to your `package.blood` (and `grants` to your `workspace.blood` or `package.blood`), then run `blood pkg lock && blood check`.

### `orpc` (zero dependencies, pure Blood)

```blood
deps: [
    Dep {
        name: "orpc"
        source: .Git { url: "https://github.com/RockITFuel/orpc-blood", tag: "v0.1.0", path: "orpc" }
    }
]
```

### `orpc.session` (optional signed session cookies via OpenSSL 3)

```blood
deps: [
    Dep {
        name: "orpc.session"
        source: .Git { url: "https://github.com/RockITFuel/orpc-blood", tag: "v0.1.0", path: "orpc_session" }
        allow_ffi: true
    }
]
```

Grant `os.crypto` FFI access (unless `os.crypto` is already in your own `deps`):

```blood
grants: [
    Grant { via: ["orpc.session", "os.crypto"], source: .Git { url: "https://github.com/RockITFuel/orpc-blood", path: "os_crypto" }, allow_ffi: true }
]
```

On macOS, point the linker at Homebrew's OpenSSL 3 when building or testing `orpc.session` / `os.crypto`:

```sh
export LIBRARY_PATH="$(brew --prefix openssl@3)/lib"
```

## Quick example

```blood
// Validate JSON input with Zod 4-compatible issue formatting
let found = orpc.Issues.new()
let title = ""
if orpc.Field.of(body)?.object(mut found) is .Some(o) {
    title = o.get("title").text(mut found, [.Trim, .Min(2), .Max(5)])
}
found.done()? // fails with orpc.BadInput -> err.reply(.V1)

// Build wire responses with automatic Date meta-mark paths
let ok = orpc.answer(.V1, "{\"title\":\"${title}\",\"at\":${orpc.date(iso)}}")
let denied = orpc.error(.V1, "FORBIDDEN", "Not for you", "")

// Verify a signed session cookie (e.g. Better Auth / better-call / Hono)
let session_token = orpc.session.signed_cookie(cookie_header, "__Secure-app.session", secret)
```

Notes:
- Match `Version.V1` (oRPC 1.17.3) or `Version.V2` (oRPC 2.0.0-beta.48) to your client: a mismatched version produces no error, leaving dates as plain strings.
- Validate fields in the same order as the Zod object and checks in declaration order so refusal issues match in order.
- `.positive()` corresponds to `.Gt(0.0)` and `.min(1)` to `.Gte(1.0)`.
- Pass the full cookie name, including any `__Secure-` prefix.

## Supported features

- **oRPC v1 (`1.17.3`) & v2 (`2.0.0-beta.48`):** JSON request/response envelopes, `Date` meta marks with nested paths, `nothing` / empty replies, `ORPCError` with and without custom HTTP `status`, and `internal` errors.
- **Zod 4 (`4.6.7`) input refusals:** `object`, `text` (`Trim`, `Min`, `Max`), `number` (`Int`, `Gt`, `Gte`, `Lt`, `Lte`), `boolean`, `one_of`, `list` (`AtLeast`, `AtMost`), and custom `refine` checks via `Issues.add`.
- **Signed session cookies (`orpc.session`):** Constant-time HMAC-SHA256 verification of percent-encoded `value.<base64-mac>` cookies.

## Honest limitations

Not yet supported:
- Request batches, live streams / event iterators, files, and binary payloads.
- Meta marks other than `Date`, and input meta marks (input dates stay strings).
- Writing `Set-Cookie` headers (`orpc.session` is verify/read-only for now).
- Objects containing a `length` key.
- `z.union`, `z.record`, `z.number().multipleOf`, and string format validators (`email`, `uuid`, etc.).

## Tests

```sh
blood check --all-errors
blood lint
./test.sh
```

To also run the optional TypeScript/Bun differential parity suite against real `@orpc/client`, `@orpc/server` (`1.17.3` & `2.0.0-beta.48`), and `zod` (`4.6.7`):

```sh
cp orpc_sample/test/package.json /tmp/orpc-parity-deps && (cd /tmp/orpc-parity-deps && bun install --ignore-scripts)
ln -s /tmp/orpc-parity-deps/node_modules orpc_sample/test/node_modules
./test.sh
```

## Credits & Upstream Attribution

`orpc-blood` is an independent pure-Blood implementation inspired by and tested for wire compatibility against the following open-source projects:

- **[oRPC](https://github.com/unnoq/orpc)** — original RPC wire protocol, envelope format, `Date` meta marks, and `ORPCError` specification (MIT).
- **[Zod](https://github.com/colinhacks/zod)** — original TypeScript schema validation library and Zod 4 refusal issue format (MIT).
- **[Better Auth](https://github.com/better-auth/better-auth)** (`better-call`) and **[Hono](https://github.com/honojs/hono)** — signed session cookie format verified by `orpc.session` (MIT).
- **[Blood](https://github.com/anomalyco/blood)** — compiler, language runtime, and standard library.
- **[OpenSSL 3](https://www.openssl.org/)** (`libcrypto`) — dynamically linked system cryptography library used by `os.crypto` and `orpc.session` (Apache-2.0).

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for full notices.

## License

MIT — see [LICENSE](LICENSE).
