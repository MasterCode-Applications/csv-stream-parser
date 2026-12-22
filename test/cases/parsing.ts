import type { ByteOffsetRow } from '../../src/index.ts';
import type { MiniTestApi } from '../suite.ts';

export function registerParsingTests({ test, deepEqual, collect, parseCsv }: MiniTestApi): void {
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

    test('strips a BOM from string chunks and includes its bytes in row offsets', async () => {
        const source = new ReadableStream<string>({
            start(controller) {
                controller.enqueue('\uFEFFname\n');
                controller.enqueue('Max\n');
                controller.close();
            },
        });
        const rows = [];
        for await (const row of source.pipeThrough(parseCsv({ outputByteOffset: true }))) {
            rows.push(row);
        }
        deepEqual(rows, [{ row: { name: 'Max' }, byteOffset: 8 }]);
    });

    test('counts a UTF-8 BOM in byte offsets even when split across chunks', async () => {
        const bytes = new TextEncoder().encode('\uFEFFname\nZoë\nMax\n');
        const expected = [
            { row: { name: 'Zoë' }, byteOffset: 8 },
            { row: { name: 'Max' }, byteOffset: 13 },
        ];
        const results = await Promise.all(
            [1, 2, bytes.length].map((chunkSize) =>
                collect<ByteOffsetRow<{ name: string }>>(
                    bytes,
                    { outputByteOffset: true },
                    chunkSize,
                ),
            ),
        );
        for (const rows of results) {
            deepEqual(rows, expected);
        }
    });

    test('recognizes a leading BOM after empty chunks', async () => {
        const source = new ReadableStream<string | Uint8Array>({
            start(controller) {
                controller.enqueue('');
                controller.enqueue(new Uint8Array());
                controller.enqueue('\uFEFFname\nMax\n');
                controller.close();
            },
        });
        const rows = [];
        for await (const row of source.pipeThrough(parseCsv({ outputByteOffset: true }))) {
            rows.push(row);
        }
        deepEqual(rows, [{ row: { name: 'Max' }, byteOffset: 8 }]);
    });

    test('preserves a BOM within data when switching from string to byte chunks', async () => {
        const source = new ReadableStream<string | Uint8Array>({
            start(controller) {
                controller.enqueue('name\n');
                controller.enqueue(new TextEncoder().encode('\uFEFFMax\n'));
                controller.close();
            },
        });
        const rows = [];
        for await (const row of source.pipeThrough(parseCsv({ outputByteOffset: true }))) {
            rows.push(row);
        }
        deepEqual(rows, [{ row: { name: '\uFEFFMax' }, byteOffset: 5 }]);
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
}
