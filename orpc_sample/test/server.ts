/** The made-up procedures of `sample/main.blood` on the real oRPC server, for both versions. */
import { z } from "zod";

const DAY = "2026-01-02T03:04:05.678Z";

const OLDER = "1999-12-31T23:59:59.000Z";

const dates = () => {
  const at = new Date(DAY);
  const old = new Date(OLDER);

  return {
    at,
    rows: [{ at: old, none: null }, { at: null }, [], {}, [at, null, old]],
    "a.b": { 0: at, "": old, 'é "q"': at },
    text: "}],{[,:",
    number: -1.5,
    yes: true,
  };
};

const book = z.object({
  title: z.string().min(2).max(5),
  note: z.string().trim().max(6).optional(),
  count: z.number().int().positive(),
  score: z.number().int().min(1).max(5),
  price: z.number().gt(0.5).lt(100),
  kind: z.enum(["a", "b"]),
  flag: z.boolean(),
  tags: z
    .array(z.object({ id: z.number().int(), name: z.string() }))
    .min(1)
    .max(3),
  day: z.string().refine((text) => /^.{4}-.{2}-.{2}$/.test(text), "Not a day"),
});

/** A value of JavaScript that the wire knows. */
export type Value =
  | string
  | number
  | boolean
  | null
  | undefined
  | Date
  | readonly Value[]
  | { readonly [key: string]: Value };

export interface Refusal {
  readonly message: string;
  readonly data?: Value;
}

/** A handler of one version of `@orpc/server`; what it is made of is that version's own. */
export type Procedure = object;

interface Builder {
  readonly handler: (run: (given: { readonly input: z.infer<typeof book> }) => Value) => Procedure;
}

/** What is used of `@orpc/server`, the same in both versions. */
export interface Server {
  readonly os: Builder & { readonly input: (schema: typeof book) => Builder };
  readonly ORPCError: new (code: string, options: Refusal) => Error;
}

export function routerOf(orpc: Server) {
  const { os, ORPCError } = orpc;
  const gives = (value: () => Value) => os.handler(value);

  const fails = (code: string, options: Refusal) =>
    os.handler(() => {
      throw new ORPCError(code, options);
    });

  return {
    echo: {
      dates: gives(dates),
      day: gives(() => new Date(DAY)),
      text: gives(() => "only a text"),
      empty: gives(() => ({ a: [], b: {}, c: [1, 2] })),
      nothing: gives(() => undefined),
    },
    form: {
      book: os.input(book).handler(({ input }) => ({
        title: input.title,
        note: input.note ?? "",
        count: input.count,
        score: input.score,
        price: input.price,
        kind: input.kind,
        flag: input.flag,
        tags: input.tags.map(({ id, name }) => ({ id, name })),
        day: input.day,
      })),
    },
    fail: {
      unauthorized: fails("UNAUTHORIZED", { message: "Unauthorized" }),
      forbidden: fails("FORBIDDEN", { message: "Not for you", data: { policy: "isKeeper" } }),
      notFound: fails("NOT_FOUND", { message: 'Gone "away"' }),
      conflict: fails("CONFLICT", {
        message: "Late",
        data: { since: new Date(DAY), tries: [new Date(OLDER)] },
      }),
      own: fails("OUT_OF_STOCK", { message: "Nothing left" }),
      crash: gives(() => {
        throw new Error("a secret of the program");
      }),
    },
  };
}
