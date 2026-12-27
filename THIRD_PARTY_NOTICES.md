# Third-party notices

## Referenced projects and specifications

These packages were written from scratch in Blood to match the wire behaviour and formats of the following upstream projects:

| Package | Project | Licence | What |
| --- | --- | --- | --- |
| `orpc` | [oRPC](https://github.com/unnoq/orpc) (`1.17.3`, `2.0.0-beta.48`) | MIT | HTTP JSON wire envelopes, `Date` meta marks, and `ORPCError` format |
| `orpc` | [Zod](https://github.com/colinhacks/zod) (`4.6.7`) | MIT | Input validation issue format and refusal structure |
| `orpc_session` | [Better Auth](https://github.com/better-auth/better-auth) (`better-call`) / [Hono](https://github.com/honojs/hono) | MIT | Signed session cookie format (`value.<base64(HMAC-SHA256)>`, percent-encoded) |

## Dynamically linked system libraries

No third-party C source code is vendored in this repository; FFI packages link against system libraries installed on the host.

| Package(s) | Library | Licence |
| --- | --- | --- |
| `os_crypto`, `orpc_session` | [OpenSSL 3](https://www.openssl.org/) (`libcrypto`) | Apache-2.0 |

## Blood standard library and first-party packages

Workspace packages depend on the Blood standard library (`std`) and (in `orpc_sample` only) first-party Blood packages (`http`, `schedule`, `tls`, `tls.io`) distributed with [Blood](https://github.com/anomalyco/blood).
