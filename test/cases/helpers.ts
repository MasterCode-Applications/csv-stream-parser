import type { CsvParserOptions, parseCsv } from '../../src/index.ts';

export function createCollector(parser: typeof parseCsv) {
    return async function collect<T extends Record<string, unknown> = Record<string, string>>(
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
        const stream = source.pipeThrough(parser<T>(options));

        for await (const row of stream) {
            results.push(row);
        }

        return results;
    };
}
