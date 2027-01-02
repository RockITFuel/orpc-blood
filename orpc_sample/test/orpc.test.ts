/**
 * `orpc` against the real client and server, for oRPC 1.17.3 and 2: the same made-up requests to both, held byte for byte
 * as JSON, and by what the client makes of them. It needs `bun install --ignore-scripts` in this folder (in a copy, with
 * `node_modules` linked back) and Blood; without those it is skipped. `BLOOD=<binary>` names the compiler.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { Value } from "./server.ts";

const BLOOD = [
  process.env["BLOOD"],
  Bun.which("blood") ?? undefined,
  join(homedir(), ".cache/blood-exp/blood-0.0.30/blood"),
].find((path) => path !== undefined && existsSync(path));

const IS_READY = BLOOD !== undefined && existsSync(join(import.meta.dir, "node_modules/server-1"));

const PORTS = { 1: 8791, 2: 8792 } as const;

const OUT = mkdtempSync(join(tmpdir(), "orpc-sample-"));

const running: { kill: () => void }[] = [];

type Version = 1 | 2;

interface Wire {
  readonly call: (path: string, input: Value, cookie?: string) => Promise<string>;
  readonly raw: (path: string, body: string) => Promise<string>;
}

/** One after the other: both servers are asked the same in the same order. */
const inOrder = <Item>(items: readonly Item[], run: (item: Item) => Promise<void>): Promise<void> =>
  items.reduce<Promise<void>>((before, item) => before.then(() => run(item)), Promise.resolve());

/** Asks again, a moment later, until the server listens. */
async function listening(url: string, tried = 0): Promise<void> {
  const isUp = await fetch(url, { method: "POST" }).then(
    () => true,
    () => false,
  );

  if (isUp || tried === 100) return;
  await Bun.sleep(50);

  return listening(url, tried + 1);
}

interface Client {
  readonly [name: string]: Client & ((input: Value) => Promise<Value>);
}

const sorted = (value: Value): string =>
  JSON.stringify(value, function (this: Record<string, Value>, key, inner) {
    const own = this[key];

    if (own instanceof Date) return { Date: own.toISOString() };

    if (own === undefined) return { undefined: true };

    return Array.isArray(inner) || inner instanceof Object === false
      ? inner
      : Object.fromEntries(Object.entries(inner).toSorted(([a], [b]) => (a < b ? -1 : 1)));
  });

/** Status, whether there is a body with a type, and the body as JSON with its keys in one order. */
async function seen(response: Response) {
  const text = await response.text();
  const type = response.headers.get("content-type")?.split(";")[0] ?? "none";

  return `${response.status} ${type} ${text === "" ? "" : sorted(JSON.parse(text))}`;
}

async function wires(version: Version) {
  const [{ createORPCClient }, { RPCLink }, server, { RPCHandler }, { routerOf }] =
    await Promise.all([
      import(`client-${version}`),
      import(`client-${version}/fetch`),
      import(`server-${version}`),
      import(`server-${version}/fetch`),
      import("./server.ts"),
    ]);

  const handler = new RPCHandler(routerOf(server));

  const real = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      const { response } = await handler.handle(request, { prefix: "/rpc", context: {} });

      return response ?? new Response("{}", { status: 404 });
    },
  });

  const program = Bun.spawn([join(OUT, "sample")], {
    env: { PORT: String(PORTS[version]), ORPC_VERSION: String(version) },
    stderr: "inherit",
  });

  running.push(program, { kill: () => real.stop(true) });

  const wireTo = (base: string): Wire => ({
    async call(path, input, cookie) {
      let raw = "";

      const link = new RPCLink({
        ...(version === 1 ? { url: `${base}/rpc` } : { origin: base, url: "/rpc" }),
        headers: () => (cookie === undefined ? {} : { cookie }),
        fetch: async (request: Request, init: RequestInit) => {
          const response = await fetch(request, init);
          raw = await seen(response.clone());

          return response;
        },
      });

      const client = createORPCClient(link);
      const [group = "", name = ""] = path.split("/");
      // SAFETY: the client is a proxy that answers every name with a procedure.
      const procedure = (client as Client)[group]?.[name];
      let made: string;

      try {
        made = sorted({ gave: await procedure?.(input) });
      } catch (error) {
        // SAFETY: whatever was thrown, these keys are read and compared; a missing one reads as undefined on both sides.
        const { code, status, message, data, defined } = error as Record<string, Value>;
        made = sorted({ threw: { code, status, message, data, defined } });
      }

      return `${raw}\n${made}`;
    },
    raw: async (path, body) =>
      seen(
        await fetch(`${base}/rpc/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
        }),
      ),
  });

  const blood = `http://127.0.0.1:${PORTS[version]}`;

  await listening(`${blood}/rpc/echo/text`);

  return { real: wireTo(`http://127.0.0.1:${real.port}`), blood: wireTo(blood) };
}

const GOOD = {
  title: "abc",
  note: " hi ",
  count: 2,
  score: 3,
  price: 9.5,
  kind: "a",
  flag: true,
  tags: [{ id: 1, name: "n" }],
  day: "2026-01-02",
};

const ODD: readonly Value[] = [
  undefined,
  null,
  "",
  "a",
  "  ",
  " \u00a0ab\ufeff ",
  "abcdef",
  "😀😀😀",
  "😀😀😀😀😀😀",
  "éé",
  "2026-13-99",
  "c",
  "b",
  0,
  1,
  -1,
  2.5,
  0.5,
  0.6,
  5,
  6,
  100,
  101,
  -0.0001,
  true,
  false,
  [],
  [1],
  {},
  { id: 1 },
  [{ id: 1, name: "n" }],
  [{ id: 1.5, name: 2 }],
  [null, 3, { name: "x" }],
  [1, 2, 3, 4],
  [
    { id: 1, name: "a" },
    { id: 2, name: "b" },
    { id: 3, name: "c" },
    { id: 4, name: "d" },
  ],
];

/** Numbers that are the same on every run. */
function drawn(seed: number) {
  let state = seed;

  return (below: number) => {
    state = (state * 48_271) % 2_147_483_647;

    return state % below;
  };
}

function inputs(): readonly Value[] {
  const fields = Object.keys(GOOD);
  const oneWrong = fields.flatMap((field) => ODD.map((odd) => ({ ...GOOD, [field]: odd })));
  const next = drawn(7);

  const mixed = Array.from({ length: 600 }, () => {
    const made = new Map<string, Value>(Object.entries(GOOD));

    for (let left = 2 + next(4); left > 0; left -= 1)
      made.set(fields[next(fields.length)] ?? "title", ODD[next(ODD.length)]);

    return Object.fromEntries(made);
  });

  return [GOOD, undefined, null, 1, "text", [], {}, { ...GOOD, extra: 1 }, ...oneWrong, ...mixed];
}

const signed = (value: string, secret = "made-up-secret") =>
  encodeURIComponent(`${value}.${createHmac("sha256", secret).update(value).digest("base64")}`);

const COOKIES: readonly (string | undefined)[] = [
  undefined,
  `sample.session=${signed("tok-1")}`,
  `other=1; sample.session=${signed("a.b.c")}; more=2`,
  `sample.session=${signed("tok-1", "another-secret")}`,
  `sample.session=${signed("tok-1").replace("tok-1", "tok-2")}`,
  `sample.session=tok-1`,
  `sample.sessions=${signed("tok-1")}`,
  `sample.session=`,
  `sample.session=${signed("é ü ; =")}`,
];

beforeAll(async () => {
  if (IS_READY === false) return;

  const libPath =
    process.env["LIBRARY_PATH"] ??
    (process.platform === "linux" ? "/usr/lib/x86_64-linux-gnu" : undefined);

  const built = Bun.spawnSync(
    [BLOOD ?? "", "build", "orpc.sample.main", "-o", join(OUT, "sample")],
    {
      cwd: join(import.meta.dir, "../.."),
      env: libPath === undefined ? { ...process.env } : { ...process.env, LIBRARY_PATH: libPath },
      stderr: "pipe",
    },
  );

  if (built.success === false) throw new Error(built.stderr.toString());
}, 600_000);

afterAll(() => {
  for (const one of running) one.kill();
  rmSync(OUT, { recursive: true, force: true });
});

for (const version of [1, 2] as const) {
  test.skipIf(IS_READY === false)(
    `oRPC ${version}: every request gets the same from Blood as from the real server`,
    async () => {
      const { real, blood } = await wires(version);
      const differing: string[] = [];
      let asked = 0;

      const held = async (words: string, ask: (wire: Wire) => Promise<string>) => {
        const [one, other] = [await ask(real), await ask(blood)];
        asked += 1;

        if (one !== other)
          differing.push(`${words}\n  real  ${one.slice(0, 700)}\n  blood ${other.slice(0, 700)}`);
      };

      const plain = [
        ...["dates", "day", "text", "empty", "nothing"].map((name) => `echo/${name}`),
        ...["unauthorized", "forbidden", "notFound", "conflict", "own", "crash"].map(
          (name) => `fail/${name}`,
        ),
      ];

      const bodies = ["", "{}", '{"json":null}', '{"meta":[]}', "[1]", '"x"', "{"];

      await inOrder(plain, (path) => held(path, (wire) => wire.call(path, undefined)));
      await inOrder(inputs(), (input) =>
        held(sorted(input), (wire) => wire.call("form/book", input)),
      );
      await inOrder(bodies, (body) => held(body, (wire) => wire.raw("form/book", body)));
      console.log(`oRPC ${version}: ${asked} requests, ${differing.length} differ`);

      expect(differing.slice(0, 8)).toEqual([]);
      expect(asked).toBeGreaterThan(900);
    },
    600_000,
  );
}

test.skipIf(IS_READY === false)(
  "a signed cookie is read only when its signature fits",
  async () => {
    const program = Bun.spawn([join(OUT, "sample")], { env: { PORT: "8793" }, stderr: "inherit" });
    running.push(program);
    const url = "http://127.0.0.1:8793/rpc";
    const answers: string[] = [];
    await listening(`${url}/echo/text`);

    await inOrder(COOKIES, async (cookie) => {
      const headers: Record<string, string> = cookie === undefined ? {} : { cookie };
      const response = await fetch(`${url}/session/who`, { method: "POST", headers });
      // SAFETY: the envelope of the answer that was just made has `json`; a wrong one fails the comparison below.
      const { json } = (await response.json()) as { json: Value };
      answers.push(response.status === 200 ? String(json) : String(response.status));
    });

    expect(answers).toEqual([
      "401",
      "tok-1",
      "a.b.c",
      "401",
      "401",
      "401",
      "401",
      "401",
      "é ü ; =",
    ]);
  },
  60_000,
);
