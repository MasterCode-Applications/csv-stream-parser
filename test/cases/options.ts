import type { ByteOffsetRow } from '../../src/index.ts';
import type { MiniTestApi } from '../suite.ts';

export function registerOptionTests({
    test,
    deepEqual,
    rejectsRangeError,
    collect,
}: MiniTestApi): void {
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

    test('ignores rows with a custom comment prefix', async () => {
        const rows = await collect('// comment\nname\n// another comment\nMax', {
            skipComments: '//',
        });
        deepEqual(rows, [{ name: 'Max' }]);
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

    test('tracks UTF-8 offsets and enforces row limits with a custom newline', async () => {
        const options = { newline: '|', outputByteOffset: true, maxRowBytes: 5 } as const;
        const rows = await collect<ByteOffsetRow<{ name: string }>>('name|Zoë|Max|', options, 100);
        deepEqual(rows, [
            { row: { name: 'Zoë' }, byteOffset: 5 },
            { row: { name: 'Max' }, byteOffset: 10 },
        ]);
        await rejectsRangeError(() => collect('name|too long|', options, 100));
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
