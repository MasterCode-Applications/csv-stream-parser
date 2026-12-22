# API reference

## `parseCsv(options?)`

Creates a Web Standards `TransformStream` that parses CSV data from
`string` or UTF-8 `Uint8Array` chunks.

```ts
import { parseCsv } from 'csv-stream-parser';
```

### Signatures

```ts
function parseCsv<T extends Record<string, unknown> = Record<string, string>>(
    options?: CsvParserOptions | readonly string[],
): TransformStream<string | Uint8Array, T>;
```

When `outputByteOffset` is enabled, the output type is wrapped:

```ts
function parseCsv<T extends Record<string, unknown> = Record<string, string>>(
    options: CsvParserOptions & { outputByteOffset: true },
): TransformStream<string | Uint8Array, ByteOffsetRow<T>>;
```

### Input

The writable side accepts `string | Uint8Array` chunks. `Uint8Array` chunks are
decoded as UTF-8.

```ts
const rows = readable.pipeThrough(parseCsv());

for await (const row of rows) {
    console.log(row);
}
```

### Header shorthand

An array is equivalent to passing the same array as `headers`:

```ts
parseCsv(['name', 'age']);
// equivalent to:
parseCsv({ headers: ['name', 'age'] });
```

## Options

### `separator`

```ts
separator?: string
```

Default: `','`

Single-character field separator.

### `quote`

```ts
quote?: string
```

Default: `'"'`

Single-character quote delimiter for fields containing separators, line breaks,
or quote characters.

### `escape`

```ts
escape?: string
```

Default: `quote`

Single-character escape prefix inside quoted fields. With the defaults, doubled
quotes use RFC 4180-style escaping:

```csv
"She said ""hello"""
```

Use `'\\'` for backslash-escaped quotes such as `\"`.

### `newline`

```ts
newline?: string
```

Default: automatic LF and CRLF handling

Custom single-character record delimiter. When omitted, LF, CRLF, and CR are
recognized, including when a CRLF sequence crosses a chunk boundary.

### `headers`

```ts
headers?: readonly string[] | boolean
```

Default: `true`

- `true`: Use the first non-skipped, non-comment row as header names.
- `false`: Emit objects with numeric string keys such as
  `{ '0': 'a', '1': 'b' }`.
- `readonly string[]`: Use the supplied names and treat the first row as data.

### `strict`

```ts
strict?: boolean
```

Default: `false`

When enabled, a data row must have exactly as many fields as the active header
row. Otherwise a `RangeError` is thrown.

When disabled:

- Extra fields receive `_N` keys, for example `_2` and `_3`.
- Missing trailing fields are omitted.

### `maxRowBytes`

```ts
maxRowBytes?: number
```

Default: `Infinity`

Maximum UTF-8 byte length of one buffered row. A `RangeError` is thrown when the
limit is exceeded.

### `skipLines`

```ts
skipLines?: number
```

Default: `0`

Number of non-empty, non-comment rows to skip before parsing headers or data.

### `skipComments`

```ts
skipComments?: boolean | string
```

Default: `false`

- `true`: Skip rows starting with `'#'`.
- `string`: Skip rows starting with the supplied prefix.
- `false`: Do not treat any row as a comment.

### `raw`

```ts
raw?: boolean
```

Default: `false`

Emit each parsed cell value as a UTF-8 `Uint8Array` instead of a string.
Quotes and escape sequences have already been processed; these are parsed cell
bytes, not the original source slice.

When `mapValues` is also supplied, `args.value` is a `Uint8Array`.

### `outputByteOffset`

```ts
outputByteOffset?: boolean
```

Default: `false`

Wrap each emitted data row as:

```ts
{
	row,
	byteOffset,
}
```

`byteOffset` is the zero-based UTF-8 byte position where the row began in the
input stream, including the bytes of a leading UTF-8 BOM if present. The header
row is not emitted.

### `mapHeaders`

```ts
mapHeaders?: (args: MapHeaderArgs) => string | null
```

Transforms each active header:

```ts
type MapHeaderArgs = {
    header: string;
    index: number;
};
```

Return `null` to omit the column from emitted objects.

### `mapValues`

```ts
mapValues?: (args: MapValueArgs) => unknown
```

Transforms each parsed cell:

```ts
type MapValueArgs = {
    header: string;
    index: number;
    value: string | Uint8Array;
};
```

`value` is a `Uint8Array` only when `raw: true` is enabled.

### `onHeaders`

```ts
onHeaders?: (headers: string[]) => void
```

Called once with the active headers after `mapHeaders` has been applied.
It is called immediately for explicit headers and is not called when
`headers: false`.

## Exported types

```ts
export type {
    ByteOffsetRow,
    CsvParserOptions,
    MapHeaderArgs,
    MapValueArgs,
} from 'csv-stream-parser';
```

### `ByteOffsetRow`

```ts
type ByteOffsetRow<T = Record<string, unknown>> = {
    row: T;
    byteOffset: number;
};
```

### `CsvParserOptions`

The options interface containing all parser configuration described above.

## Errors and security

Parsing errors propagate through the readable side of the `TransformStream` and
reject `for await...of` loops or `pipeTo()` promises.

The parser throws `RangeError` when:

- `strict: true` detects a row-length mismatch
- `maxRowBytes` is exceeded

Header keys named `__proto__`, `constructor`, or `prototype` are defined as
normal enumerable own properties and do not mutate `Object.prototype`.

A leading UTF-8 BOM is removed automatically.

## Runtime model

The package uses standard ESM and Web APIs only. The same parser can be used in
browsers, Web Workers, Cloudflare Workers, Deno, Bun, and modern Node.js
versions with Web Streams support.

It does not provide the Node.js `stream.Transform` API, `EventEmitter` events,
CommonJS exports, or a CLI.
