# csv-stream-parser

[![npm version](https://img.shields.io/npm/v/csv-stream-parser.svg)](https://www.npmjs.com/package/csv-stream-parser)
[![CI](https://github.com/MasterCode-Applications/csv-stream-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/MasterCode-Applications/csv-stream-parser/actions/workflows/ci.yml)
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

The benchmark data below is from local Bun and Node.js runs. Results vary with
runtime version, CPU, background load, and garbage collection. Use the included
commands to reproduce the measurements on your machine.

### Throughput

The workload contains 100,000 rows (9.71 MB UTF-8) with quoted fields, escaped
quotes, Unicode text, and embedded line breaks. The benchmark uses five
measured runs after one warmup run and reports the best time for each parser.

| Runtime     |                   `csv-stream-parser` |                          `csv-parser` | Relative result |
| ----------- | ------------------------------------: | ------------------------------------: | --------------: |
| Bun v1.5    | 114.7 ms · 871,956 rows/s · 84.7 MB/s | 315.9 ms · 316,522 rows/s · 30.7 MB/s |    2.75x faster |
| Node.js v26 | 170.6 ms · 586,072 rows/s · 56.9 MB/s | 360.4 ms · 277,479 rows/s · 26.9 MB/s |    2.11x faster |

Run the throughput benchmarks with:

```sh
bun bench
bun bench:node
bun bench:size
```

### Bundle size

This compares in-memory browser-target builds of each entry point. The
compressed sizes use maximum-quality Brotli, Zstandard, and gzip compression.

| Format               | `csv-stream-parser` | `csv-parser` |     Reduction |
| -------------------- | ------------------: | -----------: | ------------: |
| Minified + Brotli    |             1,358 B |     34,828 B | 25.6x smaller |
| Minified + Zstandard |             1,499 B |     36,778 B | 24.5x smaller |
| Minified + gzip      |             1,507 B |     39,036 B | 25.9x smaller |
| Minified             |             3,496 B |    132,005 B | 37.8x smaller |
| Unminified           |             7,874 B |    259,912 B | 33.0x smaller |

The bundle-size benchmark was inspired by the original benchmark proposal for
this project. It is implemented in [`benchmark/size.ts`](./benchmark/size.ts).

## Compatibility with `csv-parser`

The CSV options and row semantics are intentionally familiar to users of
`csv-parser`. The integration API is deliberately different:

- Web `TransformStream` and `pipeThrough()` instead of Node.js `Transform` and
  `pipe()`
- `Uint8Array` instead of `Buffer` when `raw` is enabled
- `onHeaders` callback instead of the Node.js `headers` event
- No Node.js stream events or CLI

This package is a portable Web Streams implementation, not a drop-in
replacement for the Node.js package.

## Development

```sh
bun install
bun verify
```

Run the benchmark in Bun or Node.js:

```sh
bun bench
bun bench:node
```

The benchmark is environment-dependent and should be used for relative
comparisons, not as a fixed performance guarantee.

## License

MIT
