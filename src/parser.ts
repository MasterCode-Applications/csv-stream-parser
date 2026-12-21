import type {
    ByteOffsetRow,
    MapHeaderArgs,
    OutputRow,
    ParserState,
    ResolvedConfig,
} from './types.ts';

const encoder = new TextEncoder();

export function applyHeaderMapping(
    headers: readonly string[],
    mapHeaders?: (args: MapHeaderArgs) => string | null,
): (string | null)[] {
    if (!mapHeaders) {
        return [...headers];
    }
    return headers.map((header, index) => mapHeaders({ header, index }));
}

function setSafeProperty(target: Record<string, unknown>, key: string, value: unknown): void {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        Object.defineProperty(target, key, {
            value,
            writable: true,
            enumerable: true,
            configurable: true,
        });
        return;
    }

    target[key] = value;
}

function emitRow(
    state: ParserState,
    config: ResolvedConfig,
    fields: string[],
    rowByteOffset: number,
    controller: TransformStreamDefaultController<OutputRow | ByteOffsetRow>,
): void {
    // Ignore empty lines (e.g. trailing newline at end of file)
    if (fields.length === 1 && fields[0] === '') {
        return;
    }

    // Ignore comment lines
    if (config.commentPrefix !== null && fields[0]?.startsWith(config.commentPrefix)) {
        return;
    }

    // Skip initial lines if configured
    if (state.linesSkipped < config.skipLines) {
        state.linesSkipped++;
        return;
    }

    // Mode: headers: false -> emit numeric-keyed objects ({ '0': 'a', '1': 'b' })
    if (config.headersOption === false) {
        const row: OutputRow = {};
        for (let i = 0; i < fields.length; i++) {
            const key = String(i);
            const rawValue = fields[i]!;
            const cellInput = config.raw ? encoder.encode(rawValue) : rawValue;
            const value = config.mapValues
                ? config.mapValues({ header: key, index: i, value: cellInput })
                : cellInput;
            setSafeProperty(row, key, value);
        }

        controller.enqueue(config.outputByteOffset ? { row, byteOffset: rowByteOffset } : row);
        return;
    }

    // Capture first relevant row as headers
    if (state.headers === null) {
        const mapped = applyHeaderMapping(fields, config.mapHeaders);
        state.headers = mapped;

        if (config.onHeaders) {
            config.onHeaders(mapped.filter((header): header is string => header !== null));
        }
        return;
    }

    // Strict mode: verify column count matches header count
    if (config.strict && fields.length !== state.headers.length) {
        throw new RangeError(
            `Row length (${fields.length}) does not match header length (${state.headers.length})`,
        );
    }

    // Convert data row to object (omitting missing trailing fields, naming extra fields _N)
    const row: OutputRow = {};
    for (let i = 0; i < fields.length; i++) {
        const headerName = i < state.headers.length ? state.headers[i] : `_${i}`;
        if (headerName === null || headerName === undefined) {
            continue;
        }

        const rawValue = fields[i]!;
        const cellInput = config.raw ? encoder.encode(rawValue) : rawValue;
        const value = config.mapValues
            ? config.mapValues({ header: headerName, index: i, value: cellInput })
            : cellInput;
        setSafeProperty(row, headerName, value);
    }

    controller.enqueue(config.outputByteOffset ? { row, byteOffset: rowByteOffset } : row);
}

function assertRowByteLimit(slice: string, maxRowBytes: number): void {
    if (!Number.isFinite(maxRowBytes)) {
        return;
    }

    // Fast path: UTF-8 byte length is at most 3x UTF-16 code unit length
    if (slice.length * 3 <= maxRowBytes) {
        return;
    }

    if (encoder.encode(slice).byteLength > maxRowBytes) {
        throw new RangeError(`Row exceeds maximum allowed length of ${maxRowBytes} bytes`);
    }
}

export function parseBuffer(
    state: ParserState,
    config: ResolvedConfig,
    isFinal: boolean,
    controller: TransformStreamDefaultController<OutputRow | ByteOffsetRow>,
): void {
    const { buffer } = state;
    const { escape, maxRowBytes, newline, quote, separator } = config;
    const hasRowLimit = Number.isFinite(maxRowBytes);

    let inQuotes = false;
    let field = '';
    let row: string[] = [];
    let rowStart = 0;
    let i = 0;

    while (i < buffer.length) {
        if (inQuotes) {
            const quoteIndex = quote ? buffer.indexOf(quote, i) : -1;
            const escapeIndex = escape && escape !== quote ? buffer.indexOf(escape, i) : quoteIndex;
            const nextSpecial = Math.min(
                quoteIndex < 0 ? buffer.length : quoteIndex,
                escapeIndex < 0 ? buffer.length : escapeIndex,
            );

            if (nextSpecial > i) {
                field += buffer.slice(i, nextSpecial);
                i = nextSpecial;
                continue;
            }

            const char = buffer[i]!;
            if (char === escape && buffer[i + 1] === quote) {
                field += quote;
                i += 2;
                continue;
            }

            if (char === quote) {
                inQuotes = false;
                i++;
                continue;
            }

            field += char;
            i++;
            continue;
        }

        const char = buffer[i]!;
        if (char === quote) {
            inQuotes = true;
            i++;
            continue;
        }

        if (char === separator) {
            row.push(field);
            field = '';
            i++;
            continue;
        }

        if (newline !== null) {
            if (char === newline) {
                const rawLine = buffer.slice(rowStart, i);
                if (hasRowLimit) {
                    assertRowByteLimit(rawLine, maxRowBytes);
                }

                const rowByteOffset = state.byteOffset;

                row.push(field);
                emitRow(state, config, row, rowByteOffset, controller);

                if (config.outputByteOffset) {
                    state.byteOffset += encoder.encode(buffer.slice(rowStart, i + 1)).byteLength;
                }
                field = '';
                row = [];
                i++;
                rowStart = i;
                continue;
            }
        } else if (char === '\r' || char === '\n') {
            // Wait for potential \n in next chunk if \r sits at chunk boundary
            if (char === '\r' && i + 1 === buffer.length && !isFinal) {
                break;
            }

            const rawLine = buffer.slice(rowStart, i);
            if (hasRowLimit) {
                assertRowByteLimit(rawLine, maxRowBytes);
            }

            if (char === '\r' && buffer[i + 1] === '\n') {
                i++;
            }

            const rowByteOffset = state.byteOffset;

            row.push(field);
            emitRow(state, config, row, rowByteOffset, controller);

            if (config.outputByteOffset) {
                state.byteOffset += encoder.encode(buffer.slice(rowStart, i + 1)).byteLength;
            }
            field = '';
            row = [];
            i++;
            rowStart = i;
            continue;
        }

        field += char;
        i++;
    }

    const trailingSlice = buffer.slice(rowStart);
    if (hasRowLimit) {
        assertRowByteLimit(trailingSlice, maxRowBytes);
    }

    if (isFinal) {
        if (field.length > 0 || row.length > 0) {
            row.push(field);
            emitRow(state, config, row, state.byteOffset, controller);
            if (config.outputByteOffset) {
                state.byteOffset += encoder.encode(trailingSlice).byteLength;
            }
        }
        state.buffer = '';
    } else {
        // Keep only the incomplete trailing line for the next chunk
        state.buffer = trailingSlice;
    }
}
