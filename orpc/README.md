# orpc for Blood

A server in Blood that an oRPC client cannot tell from the one in TypeScript. For oRPC **1.17.3** and **2.0.0-beta.48**,
with Blood **0.0.30**.

| Package        | Folder         | What it does                                                                                                   |
| -------------- | -------------- | -------------------------------------------------------------------------------------------------------------- |
| `orpc`         | `orpc`         | The envelope, the date marks, errors with and without `status`, and the refusals of a zod input. No dependency |
| `orpc.session` | `orpc_session` | Cookies and signed session cookies (HMAC-SHA256 through `os.crypto`)                                           |
| `orpc.sample`  | `orpc_sample`  | Example server with made-up procedures and `orpc_sample/test/` parity suite against the real TS client/server  |

## Install

```blood
// Pure wire + Zod input validation (no dependencies, no grants):
Dep { name: "orpc", source: .Git { url: "https://github.com/RockITFuel/orpc-blood", tag: "v0.1.0", path: "orpc" } }

// Optional signed session cookie verification (uses os.crypto / OpenSSL):
Dep { name: "orpc.session", source: .Git { url: "https://github.com/RockITFuel/orpc-blood", tag: "v0.1.0", path: "orpc_session" }, allow_ffi: true }
```

When using `orpc.session`, add its FFI grant (unless `os.crypto` is already in your own `deps`):

```blood
grants: [
    Grant { via: ["orpc.session", "os.crypto"], source: .Git { url: "https://github.com/RockITFuel/orpc-blood", path: "os_crypto" }, allow_ffi: true }
]
```

## Use

```blood
let found = orpc.Issues.new()
if orpc.Field.of(body)?.object(mut found) is .Some(o) {
    title = o.get("title").text(mut found, [.Min(2), .Max(5)])
}
found.done()?                                   // fails orpc.BadInput: e.reply(.V1)

orpc.answer(.V1, "{\"at\":${orpc.date(iso)}}")  // the mark and its path are made from where `date` stands
orpc.error(.V1, "FORBIDDEN", "Not for you", "")
orpc.session.signed_cookie(header, "app.session", secret)
```

- **The version has to be the client's.** A wrong one gives no error: a date stays a text.
- Ask the fields in the order of the zod object, and the checks in the order in which they are written: the issues come
  in that order.
- `.positive()` is `.Gt(0.0)` and `.min(1)` is `.Gte(1.0)`: zod says `>0` and `>=1`.
- A `refine` is the app's own: check `is_text()` first, then `found.add(field, message)`.
- The name of a cookie is given whole, also with a `__Secure-` prefix.

## What zod does that nobody guesses (4.6.7, found against the real server)

- A length is also asked of a value of the wrong kind that has one: a list where a text belongs gets two issues.
- The items of a list that is too long are not asked.
- A length counts characters, not UTF-16 units.

## Scope and limitations

Supported:
- oRPC **1.17.3** (`Version.V1`) and oRPC **2.0.0-beta.48** (`Version.V2`) JSON wire envelopes, `Date` meta marks, `nothing`, `ORPCError` with and without `status`, and `internal`
- Zod 4.6.7 input refusal formatting (`object`, `text` with `Trim`/`Min`/`Max`, `number` with `Int`/`Gt`/`Gte`/`Lt`/`Lte`, `boolean`, `one_of`, `list` with `AtLeast`/`AtMost`, and custom `refine` via `Issues.add`)
- Reading and verifying HMAC-SHA256 signed cookies (`orpc.session`)

Not yet covered:
- Batches, live streams / event iterators, files / binary payloads
- Meta marks other than `Date`, or input meta marks (input dates stay strings)
- Writing `Set-Cookie` headers
- Objects with a `length` key
- `z.union`, `z.record`, `z.number().multipleOf`, and string formats such as `email` or `uuid`

## Tests

Pure-Blood unit tests run as part of `./test.sh` (no npm or Bun required):

```sh
blood test --all-reaching orpc orpc_session
blood lint orpc
blood lint orpc_session
```

Optional cross-check harness against the real `@orpc/client`, `@orpc/server` (1.17.3 & 2.0.0-beta.48), and `zod` (4.6.7):

```sh
cp orpc_sample/test/package.json <an empty folder> && (cd <it> && bun install --ignore-scripts)
ln -s <it>/node_modules orpc_sample/test/node_modules
bun test orpc_sample/test/orpc.test.ts    # BLOOD=<compiler 0.0.30>; needs LIBRARY_PATH to hold libcrypto
```

Without `orpc_sample/test/node_modules` or the compiler, the Bun parity tests are skipped cleanly.
