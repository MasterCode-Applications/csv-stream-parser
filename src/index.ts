import { applyHeaderMapping, parseBuffer } from './parser.ts';
import type {
    ByteOffsetRow,
    CsvParserOptions,
    MapHeaderArgs,
    MapValueArgs,
    OutputRow,
    ParserState,
    ResolvedConfig,
} from './types.ts';

export type { ByteOffsetRow, CsvParserOptions, MapHeaderArgs, MapValueArgs };

function isHeaderArray(value: unknown): value is readonly string[] {
    return Array.isArray(value);
}

export function parseCsv<T extends Record<string, unknown> = Record<string, string>>(
    options: CsvParserOptions & { outputByteOffset: true },
): TransformStream<string | Uint8Array, ByteOffsetRow<T>>;

export function parseCsv<T extends Record<string, unknown> = Record<string, string>>(
    options?: CsvParserOptions | readonly string[],
): TransformStream<string | Uint8Array, T>;

export function parseCsv(
    options?: CsvParserOptions | readonly string[],
): TransformStream<string | Uint8Array, OutputRow | ByteOffsetRow> {
    const normalizedOptions: CsvParserOptions = isHeaderArray(options)
        ? { headers: options }
        : (options ?? {});

    const quote = normalizedOptions.quote ?? '"';
    const headersOption = normalizedOptions.headers ?? true;
    const commentPrefix =
        normalizedOptions.skipComments === true
            ? '#'
            : typeof normalizedOptions.skipComments === 'string'
              ? normalizedOptions.skipComments
              : null;

    const config: ResolvedConfig = {
        separator: normalizedOptions.separator ?? ',',
        quote,
        escape: normalizedOptions.escape ?? quote,
        newline: normalizedOptions.newline ?? null,
        headersOption,
        strict: normalizedOptions.strict ?? false,
        maxRowBytes: normalizedOptions.maxRowBytes ?? Number.POSITIVE_INFINITY,
        skipLines: normalizedOptions.skipLines ?? 0,
        commentPrefix,
        raw: normalizedOptions.raw ?? false,
        outputByteOffset: normalizedOptions.outputByteOffset ?? false,
        mapHeaders: normalizedOptions.mapHeaders,
        mapValues: normalizedOptions.mapValues,
        onHeaders: normalizedOptions.onHeaders,
    };

    const initialHeaders = Array.isArray(headersOption)
        ? applyHeaderMapping(headersOption, normalizedOptions.mapHeaders)
        : null;

    if (initialHeaders !== null && normalizedOptions.onHeaders) {
        normalizedOptions.onHeaders(
            initialHeaders.filter((header): header is string => header !== null),
        );
    }

    const state: ParserState = {
        buffer: '',
        isFirstChunk: true,
        linesSkipped: 0,
        byteOffset: 0,
        headers: initialHeaders,
    };

    // Preserve the BOM so its bytes can be included in row offsets.
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

    return new TransformStream<string | Uint8Array, OutputRow | ByteOffsetRow>({
        transform(chunk, controller) {
            let text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });

            if (state.isFirstChunk && text.length > 0) {
                state.isFirstChunk = false;
                if (text.startsWith('\uFEFF')) {
                    text = text.slice(1);
                    state.byteOffset += 3;
                }
            }

            state.buffer += text;
            parseBuffer(state, config, false, controller);
        },

        flush(controller) {
            state.buffer += decoder.decode();
            parseBuffer(state, config, true, controller);
        },
    });
}
