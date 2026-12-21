import { type ByteOffsetRow, type CsvParserOptions, parseCsv } from '../dist/index.js';

export interface MiniTestApi {
    test: (name: string, fn: () => Promise<void> | void) => void;
    deepEqual: (actual: unknown, expected: unknown) => void;
    rejectsRangeError: (fn: () => Promise<unknown>) => Promise<void>;
}

async function collect<T extends Record<string, unknown> = Record<string, string>>(
    input: string | Uint8Array,
    options?: CsvParserOptions | readonly string[],
    chunkSize = 8,
): Promise<T[]> {
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;

    const source = new ReadableStream<Uint8Array>({
        start(controller) {
            for (let i = 0; i < bytes.length; i += chunkSize) {
                controller.enqueue(bytes.subarray(i, i + chunkSize));
            }
            controller.close();
        },
    });

    const results: T[] = [];
    const stream = source.pipeThrough(parseCsv<T>(options));

    for await (const row of stream) {
        results.push(row);
    }

    return results;
}

export function registerCsvTests({ test, deepEqual, rejectsRangeError }: MiniTestApi): void {
    test('parses basic CSV with header row', async () => {
        const rows = await collect('name,age,city\nMax,28,Berlin\nAnna,34,Munich');
        deepEqual(rows, [
            { name: 'Max', age: '28', city: 'Berlin' },
            { name: 'Anna', age: '34', city: 'Munich' },
        ]);
    });

    test('handles Windows line endings (CRLF) and trailing newline', async () => {
        const rows = await collect('a,b\r\n1,2\r\n3,4\r\n');
        deepEqual(rows, [
            { a: '1', b: '2' },
            { a: '3', b: '4' },
        ]);
    });

    test('ignores empty lines before headers and between data rows', async () => {
        const rows = await collect(
            '\r\nname,age\r\n\r\nMax,28\r\n\r\nAnna,34\r\n\r\n',
            undefined,
            1,
        );
        deepEqual(rows, [
            { name: 'Max', age: '28' },
            { name: 'Anna', age: '34' },
        ]);
    });

    test('strips UTF-8 BOM at the start of the stream', async () => {
        const rows = await collect('\uFEFFname,value\nTest,42');
        deepEqual(rows, [{ name: 'Test', value: '42' }]);
    });

    test('handles commas, newlines, and escaped quotes inside quoted fields', async () => {
        const csv = [
            'name,description',
            '"Smith, John","Line 1\nLine 2"',
            '"Jane ""The Boss""","Plain text"',
        ].join('\n');

        const rows = await collect(csv, undefined, 3);
        deepEqual(rows, [
            { name: 'Smith, John', description: 'Line 1\nLine 2' },
            { name: 'Jane "The Boss"', description: 'Plain text' },
        ]);
    });

    test('supports custom field separators', async () => {
        const rows = await collect('product;price\nCoffee;3,50\nTea;2,80', { separator: ';' });
        deepEqual(rows, [
            { product: 'Coffee', price: '3,50' },
            { product: 'Tea', price: '2,80' },
        ]);
    });

    test('supports custom escape characters', async () => {
        const rows = await collect('name,quote\nMax,"He said \\"Hello\\" today"', { escape: '\\' });
        deepEqual(rows, [{ name: 'Max', quote: 'He said "Hello" today' }]);
    });

    test('supports custom newline characters', async () => {
        const rows = await collect('a,b|1,2|3,4', { newline: '|' });
        deepEqual(rows, [
            { a: '1', b: '2' },
            { a: '3', b: '4' },
        ]);
    });

    test('returns numeric-keyed objects when headers is false', async () => {
        const rows = await collect('a,b,c\n1,2,3', { headers: false });
        deepEqual(rows, [
            { '0': 'a', '1': 'b', '2': 'c' },
            { '0': '1', '1': '2', '2': '3' },
        ]);
    });

    test('passes numeric string headers to mapValues when headers is false', async () => {
        const calls: { header: string; index: number; value: string | Uint8Array }[] = [];
        const rows = await collect('Ada,36\nGrace,28', {
            headers: false,
            mapValues: (args) => {
                calls.push(args);
                return args.value;
            },
        });
        deepEqual(rows, [
            { '0': 'Ada', '1': '36' },
            { '0': 'Grace', '1': '28' },
        ]);
        deepEqual(calls, [
            { header: '0', index: 0, value: 'Ada' },
            { header: '1', index: 1, value: '36' },
            { header: '0', index: 0, value: 'Grace' },
            { header: '1', index: 1, value: '28' },
        ]);
    });

    test('uses explicitly provided header names and shorthand array', async () => {
        const expected = [
            { name: 'Max', age: '28' },
            { name: 'Anna', age: '34' },
        ];
        deepEqual(await collect('Max,28\nAnna,34', { headers: ['name', 'age'] }), expected);
        deepEqual(await collect('Max,28\nAnna,34', ['name', 'age']), expected);
    });

    test('maps explicitly supplied headers before parsing data', async () => {
        const mappedHeaders: { header: string; index: number }[] = [];
        let seenHeaders: string[] = [];
        const rows = await collect('Max,28,secret', {
            headers: ['Name', 'Age', 'Ignore'],
            mapHeaders: (args) => {
                mappedHeaders.push(args);
                return args.header === 'Ignore' ? null : args.header.toLowerCase();
            },
            onHeaders: (headers) => {
                seenHeaders = headers;
            },
        });
        deepEqual(mappedHeaders, [
            { header: 'Name', index: 0 },
            { header: 'Age', index: 1 },
            { header: 'Ignore', index: 2 },
        ]);
        deepEqual(seenHeaders, ['name', 'age']);
        deepEqual(rows, [{ name: 'Max', age: '28' }]);
    });

    test('assigns _N keys for extra columns and omits missing trailing columns', async () => {
        deepEqual(await collect('name,age\nMax,28,Berlin,Developer'), [
            { name: 'Max', age: '28', _2: 'Berlin', _3: 'Developer' },
        ]);
        const partial = await collect('name,age,city\nMax,28');
        deepEqual(partial, [{ name: 'Max', age: '28' }]);
        deepEqual('city' in partial[0]!, false);
    });

    test('ignores rows using skipLines and skipComments', async () => {
        const csv = 'Header\n# Comment\nid,status\n# Comment\n1,ok';
        deepEqual(await collect(csv, { skipLines: 1, skipComments: true }), [
            { id: '1', status: 'ok' },
        ]);
    });

    test('transforms headers and values using object callbacks', async () => {
        const rows = await collect<{ name: string; age: number }>(
            ' Name , Age , Ignore \nMax,28,x',
            {
                mapHeaders: ({ header }) => {
                    const clean = header.trim().toLowerCase();
                    return clean === 'ignore' ? null : clean;
                },
                mapValues: ({ value, header }) => (header === 'age' ? Number(value) : value),
            },
        );
        deepEqual(rows, [{ name: 'Max', age: 28 }]);
    });

    test('invokes onHeaders callback and emits Uint8Array values when raw is enabled', async () => {
        let seenHeaders: string[] = [];
        const rows = await collect<{ name: Uint8Array; age: number }>('name,age\nMax,28', {
            raw: true,
            onHeaders: (headers) => {
                seenHeaders = headers;
            },
            mapValues: ({ header, value }) => {
                deepEqual(value instanceof Uint8Array, true);
                if (header === 'age' && value instanceof Uint8Array) {
                    return Number(new TextDecoder().decode(value));
                }
                return value;
            },
        });
        deepEqual(seenHeaders, ['name', 'age']);
        deepEqual(rows[0]?.name instanceof Uint8Array, true);
        deepEqual(new TextDecoder().decode(rows[0]?.name), 'Max');
        deepEqual(rows[0]?.age, 28);
    });

    test('wraps emitted rows in { row, byteOffset } when outputByteOffset is enabled', async () => {
        const csv = 'name,city\nMax,Berlin\nAnna,München';
        const rows = await collect<ByteOffsetRow<{ name: string; city: string }>>(csv, {
            outputByteOffset: true,
        });
        deepEqual(rows, [
            { row: { name: 'Max', city: 'Berlin' }, byteOffset: 10 },
            { row: { name: 'Anna', city: 'München' }, byteOffset: 21 },
        ]);
    });

    test('throws RangeError on strict mismatch or maxRowBytes overflow', async () => {
        await rejectsRangeError(() => collect('name,age\nMax,28,extra', { strict: true }));
        await rejectsRangeError(() => collect('emoji\n😀😀😀😀😀', { maxRowBytes: 15 }));
    });

    test('preserves special headers as own properties without prototype pollution', async () => {
        const rows = await collect(
            '__proto__,constructor,prototype,name\npolluted,hacked,value,Max',
        );
        deepEqual(rows[0]?.name, 'Max');
        deepEqual(Object.getPrototypeOf(rows[0]), Object.prototype);
        for (const [key, value] of [
            ['__proto__', 'polluted'],
            ['constructor', 'hacked'],
            ['prototype', 'value'],
        ] as const) {
            const descriptor = Object.getOwnPropertyDescriptor(rows[0], key);
            deepEqual(descriptor?.value, value);
            deepEqual(descriptor?.enumerable, true);
        }
    });
}

export interface SuiteFailure {
    name: string;
    message: string;
    stack: string;
}

export interface SuiteReport {
    runtime: string;
    passed: number;
    failed: number;
    durationMs: number;
    failures: SuiteFailure[];
}

function isDeepEqual(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) {
        return true;
    }
    if (a instanceof Uint8Array && b instanceof Uint8Array) {
        return a.length === b.length && a.every((byte, idx) => byte === b[idx]);
    }
    if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
        return false;
    }
    if (Array.isArray(a) !== Array.isArray(b)) {
        return false;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item, idx) => isDeepEqual(item, b[idx]));
    }
    const mapA = new Map(Object.entries(a));
    const mapB = new Map(Object.entries(b));
    if (mapA.size !== mapB.size) {
        return false;
    }
    for (const [key, valA] of mapA) {
        if (!mapB.has(key) || !isDeepEqual(valA, mapB.get(key))) {
            return false;
        }
    }
    return true;
}

export async function runSuiteAsJson(runtimeLabel: string): Promise<SuiteReport> {
    const tasks: { name: string; fn: () => Promise<void> | void }[] = [];

    registerCsvTests({
        test(name, fn) {
            tasks.push({ name, fn });
        },
        deepEqual(actual, expected) {
            if (!isDeepEqual(actual, expected)) {
                throw new Error(
                    `Expected:\n  ${JSON.stringify(expected)}\nReceived:\n  ${JSON.stringify(actual)}`,
                );
            }
        },
        async rejectsRangeError(fn) {
            let caught: unknown;
            try {
                await fn();
            } catch (error) {
                caught = error;
            }
            if (!(caught instanceof RangeError)) {
                throw new Error(
                    `Expected promise to reject with RangeError, got ${String(caught)}`,
                );
            }
        },
    });

    const start = performance.now();
    const failures: SuiteFailure[] = [];
    let passed = 0;

    await Promise.all(
        tasks.map(async ({ name, fn }) => {
            try {
                await fn();
                passed++;
            } catch (error) {
                failures.push({
                    name,
                    message: error instanceof Error ? error.message : String(error),
                    stack: error instanceof Error && error.stack ? error.stack : '',
                });
            }
        }),
    );

    return {
        runtime: runtimeLabel,
        passed,
        failed: failures.length,
        durationMs: Math.round(performance.now() - start),
        failures,
    };
}
