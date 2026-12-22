import type { MiniTestApi } from '../suite.ts';

export function registerHeaderTests({ test, deepEqual, collect }: MiniTestApi): void {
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
}
