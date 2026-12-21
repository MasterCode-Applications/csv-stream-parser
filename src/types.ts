export interface MapHeaderArgs {
    header: string;
    index: number;
}

export interface MapValueArgs {
    header: string;
    index: number;
    value: string | Uint8Array;
}

export type ByteOffsetRow<T = Record<string, unknown>> = {
    row: T;
    byteOffset: number;
};

export interface CsvParserOptions {
    /**
     * Character used to separate fields.
     * @default ','
     */
    separator?: string;

    /**
     * Character used to quote fields containing separators or line breaks.
     * @default '"'
     */
    quote?: string;

    /**
     * Escape character used inside quoted fields.
     * Defaults to the `quote` character (RFC 4180 `""` escaping).
     */
    escape?: string;

    /**
     * Custom line break character. When omitted, both `\n` and `\r\n` are supported.
     */
    newline?: string;

    /**
     * - `true`: Use the first row as header keys (default).
     * - `false`: Emit rows as numeric-keyed objects (`{ '0': 'a', '1': 'b' }`).
     * - `readonly string[]`: Use explicit header names; treat the first row as data.
     * @default true
     */
    headers?: readonly string[] | boolean;

    /**
     * Throw a `RangeError` if a row's column count does not match the header count.
     * @default false
     */
    strict?: boolean;

    /**
     * Maximum allowed UTF-8 byte length for a single buffered row before throwing a `RangeError`.
     */
    maxRowBytes?: number;

    /**
     * Number of lines at the beginning of the stream to ignore.
     * @default 0
     */
    skipLines?: number;

    /**
     * Ignore lines starting with `#` (or the specified prefix).
     * @default false
     */
    skipComments?: boolean | string;

    /**
     * Emit individual cell values as raw UTF-8 `Uint8Array` bytes instead of decoded strings.
     * @default false
     */
    raw?: boolean;

    /**
     * Wrap emitted rows as `{ row, byteOffset }` with the starting UTF-8 byte offset in the stream.
     * @default false
     */
    outputByteOffset?: boolean;

    /**
     * Transform header names. Return `null` to omit a column from output objects.
     */
    mapHeaders?: (args: MapHeaderArgs) => string | null;

    /**
     * Transform individual cell values while parsing.
     */
    mapValues?: (args: MapValueArgs) => unknown;

    /**
     * Callback invoked once the active header names have been resolved.
     */
    onHeaders?: (headers: string[]) => void;
}

export type OutputRow = Record<string, unknown>;

export interface ResolvedConfig {
    separator: string;
    quote: string;
    escape: string;
    newline: string | null;
    headersOption: readonly string[] | boolean;
    strict: boolean;
    maxRowBytes: number;
    skipLines: number;
    commentPrefix: string | null;
    raw: boolean;
    outputByteOffset: boolean;
    mapHeaders: ((args: MapHeaderArgs) => string | null) | undefined;
    mapValues: ((args: MapValueArgs) => unknown) | undefined;
    onHeaders: ((headers: string[]) => void) | undefined;
}

export interface ParserState {
    buffer: string;
    isFirstChunk: boolean;
    linesSkipped: number;
    byteOffset: number;
    headers: (string | null)[] | null;
}
