# csv-stream-parser

[![npm version](https://img.shields.io/npm/v/csv-stream-parser.svg)](https://www.npmjs.com/package/csv-stream-parser)
[![CI](https://github.com/MasterCode-Applications/csv-stream-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/MasterCode-Applications/csv-stream-parser/actions/workflows/ci.yml)
[![codecov](https://codecov.io/github/MasterCode-Applications/csv-stream-parser/branch/main/graph/badge.svg)](https://app.codecov.io/github/MasterCode-Applications/csv-stream-parser)
[![Socket](https://badge.socket.dev/npm/package/csv-stream-parser)](https://socket.dev/npm/package/csv-stream-parser)
[![GitHub stars](https://img.shields.io/github/stars/MasterCode-Applications/csv-stream-parser.svg)](https://github.com/MasterCode-Applications/csv-stream-parser)
[![npm downloads](https://img.shields.io/npm/dm/csv-stream-parser.svg)](https://www.npmjs.com/package/csv-stream-parser)
[![bundle size](https://img.shields.io/badge/bundle%20size-1.36%20kB%20Brotli-blue)](https://github.com/MasterCode-Applications/csv-stream-parser#bundle-size)

[![Stand with Ukraine](https://raw.githubusercontent.com/vshymanskyy/StandWithUkraine/main/banner2.svg)](https://stand-with-ukraine.pp.ua)

> A zero-dependency streaming CSV parser for Web Streams.

Parse CSV in browsers, Web Workers, Cloudflare Workers, Deno, Bun, and Node.js
using the same ESM API.

The parser is inspired by [`csv-parser`](https://github.com/mafintosh/csv-parser),
but uses standard Web APIs instead of Node.js streams, `Buffer`, and
`EventEmitter`.

## Features

- Zero runtime dependencies
- Standard `TransformStream` input and output
- Accepts `string` and UTF-8 `Uint8Array` chunks
- Works with `fetch()` response bodies and file streams
- Quoted fields, escaped quotes, embedded line breaks, CRLF, LF, and UTF-8 BOM
- Header mapping, value mapping, comments, skipped lines, strict rows, and row limits
- Optional raw UTF-8 cell values and byte offsets
- ESM with TypeScript declarations

## Install

```sh
npm install csv-stream-parser
```

```sh
bun add csv-stream-parser
```

```sh
deno add npm:csv-stream-parser
```

## Usage

**[Documentation & API Reference](./API.md)** · **[Benchmarks](#benchmarks)** · **[Examples](./examples)**

### Parse a fetch response

```ts
import { parseCsv } from 'csv-stream-parser';

const response = await fetch('https://example.com/data.csv');

if (!response.body) {
    throw new Error('The response has no body');
}

const rows = response.body.pipeThrough(parseCsv());

for await (const row of rows) {
    console.log(row);
    // {name: 'Max', age: '28', city: 'Berlin'}
}
```

`parseCsv()` accepts a `ReadableStream<string | Uint8Array>` through
`pipeThrough()` and returns parsed rows through the readable side of a
`TransformStream`.

### Map headers and values

```ts
import { parseCsv } from 'csv-stream-parser';

type User = {
    name: string;
    age: number;
};

const parser = parseCsv<User>({
    separator: ';',
    mapHeaders: ({ header }) => header.trim().toLowerCase(),
    mapValues: ({ header, value }) => (header === 'age' ? Number(value) : value),
});

const rows = response.body!.pipeThrough(parser);
```

### Use explicit headers

```ts
const parser = parseCsv(['name', 'age', 'city']);
```

The first input row is treated as data when explicit headers are supplied.

### Read raw values and byte offsets

```ts
const stream = response.body!.pipeThrough(
    parseCsv({
        raw: true,
        outputByteOffset: true,
    }),
);

for await (const { row, byteOffset } of stream) {
    console.log(byteOffset, row);
    // row values are Uint8Array instances
}
```

## Integrations

Runnable examples for Bun, Node.js, Deno, browsers, and Cloudflare Workers are
available in [`examples/`](./examples/).

## API

See the [API reference](./API.md) for all options, types, output shapes, and
error behavior.

The main export is:

```ts
parseCsv<T>(
    options?: CsvParserOptions | readonly string[],
): TransformStream<string | Uint8Array, T>;
```

With `outputByteOffset: true`, each emitted value has this shape:

```ts
{
    row: T;
    byteOffset: number;
}
```

## Benchmarks

Streaming 100,000 rows (9.71 MB UTF-8 with quoted fields, escaped quotes, and embedded newlines):

| Parser                  |    Time     |      Rows / sec      |  Throughput   |        Speedup         |
| :---------------------- | :---------: | :------------------: | :-----------: | :--------------------: |
| **`csv-stream-parser`** | **99.4 ms** | **1,006,179 rows/s** | **97.7 MB/s** | **baseline (fastest)** |
| `papaparse`             |  120.4 ms   |    830,552 rows/s    |   80.6 MB/s   |      1.21× slower      |
| `csv-parser`            |  241.2 ms   |    414,533 rows/s    |   40.3 MB/s   |      2.43× slower      |
| `csv-parse`             |  415.3 ms   |    240,783 rows/s    |   23.4 MB/s   |      4.18× slower      |

Run `bun bench` to reproduce on your machine using Bun.

### Bundle size

This compares in-memory browser-target builds of each package entry point. The
compressed sizes use maximum-quality Brotli, Zstandard, and gzip compression.

| Parser              | Minified + Brotli | Minified + Zstandard | Minified + gzip |  Minified | Unminified |
| ------------------- | ----------------: | -------------------: | --------------: | --------: | ---------: |
| `csv-stream-parser` |           1,358 B |              1,499 B |         1,507 B |   3,496 B |    7,874 B |
| `papaparse`         |           6,366 B |              6,862 B |         6,981 B |  19,045 B |   26,933 B |
| `csv-parser`        |          34,828 B |             36,778 B |        39,036 B | 132,005 B |  259,922 B |
| `csv-parse`         |          40,800 B |             43,022 B |        45,711 B | 160,637 B |  309,217 B |

Run `bun bench` to reproduce. The bundle-size benchmark is implemented in
[`benchmark/size.ts`](./benchmark/size.ts).

## Differences from `csv-parser`

The option names and common CSV behavior are familiar to users of
`csv-parser`, but some differences are intentional:

- Empty lines are ignored instead of emitting empty objects.
- `mapHeaders` also applies to explicitly supplied headers.
- With `headers: false`, `mapValues` receives the numeric column key as a string
  (such as `'0'`) instead of `undefined`.
- Headers named `__proto__`, `constructor`, or `prototype` are preserved as
  safe own properties instead of being discarded.
- The integration uses Web `TransformStream` and `pipeThrough()` rather than
  Node.js `Transform` and `pipe()`.
- Raw values are `Uint8Array` rather than `Buffer`, and `onHeaders` is used
  instead of the Node.js `headers` event.
- Node.js stream events and the `csv-parser` CLI are not provided.

This package is a portable Web Streams implementation, not a drop-in
replacement for the Node.js package.

## Development

```sh
bun install
bun verify
```

`bun run test` checks formatting, lint, and types, builds the package, and runs
the runtime tests against the build. `bun verify` also runs the source tests,
prints coverage and uncovered lines, and checks `coverage/lcov.info`. Run `bun run test:coverage`
to run only the source tests and generate that report without a build. CI runs
the full runtime tests as well as this separate source coverage test; its browser
test runs on Windows because Bun.WebView is skipped on headless Linux CI.
Coverage measures the suite running against the source in Bun; the other runtime
tests verify the built package but do not contribute to that report.
Before the build, type-aware linting resolves built-package imports using source
types. After the build, the full type check also verifies the generated types.

Run the benchmarks in Bun:

```sh
bun bench
```

The benchmark is environment-dependent and should be used for relative
comparisons, not as a fixed performance guarantee.

### Releasing

The npm package uses trusted publishing from the `release.yml` GitHub Actions
workflow. Configure that workflow as a trusted publisher on npm and allow
`npm publish`; no npm publish token is needed.

Commit the package version and push a matching stable tag, for example
`v1.0.1` for version `1.0.1`. The release workflow runs CI, including the
Windows browser test, before building and publishing the package. Pre-release
tags and tags that do not match `package.json` are rejected.

## License

MIT
