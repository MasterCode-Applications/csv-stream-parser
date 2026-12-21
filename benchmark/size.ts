import { brotliCompressSync, constants } from 'node:zlib';

type SizeStats = {
    brotli: number;
    zstd: number;
    gzip: number;
    minified: number;
    unminified: number;
};

async function measure(entry: string): Promise<SizeStats> {
    const [rawBuild, minBuild] = await Promise.all([
        Bun.build({
            entrypoints: [entry],
            target: 'browser',
            format: 'esm',
            minify: false,
        }),
        Bun.build({
            entrypoints: [entry],
            target: 'browser',
            format: 'esm',
            minify: true,
        }),
    ]);

    if (!rawBuild.success || !minBuild.success) {
        const errors = [...rawBuild.logs, ...minBuild.logs]
            .filter((log) => log.level === 'error')
            .map((log) => log.message)
            .join('\n');
        throw new Error(`Failed to build ${entry}${errors ? `:\n${errors}` : ''}`);
    }

    const rawOutput = rawBuild.outputs[0];
    const minifiedOutput = minBuild.outputs[0];
    if (!rawOutput || !minifiedOutput) {
        throw new Error(`Build for ${entry} produced no output`);
    }

    const raw = new Uint8Array(await rawOutput.arrayBuffer());
    const minified = new Uint8Array(await minifiedOutput.arrayBuffer());

    return {
        brotli: brotliCompressSync(minified, {
            params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
        }).byteLength,
        zstd: Bun.zstdCompressSync(minified, { level: 22 }).byteLength,
        gzip: Bun.gzipSync(minified, { level: 9 }).byteLength,
        minified: minified.byteLength,
        unminified: raw.byteLength,
    };
}

const parsers = [
    { name: 'csv-stream-parser', entry: './src/index.ts' },
    { name: 'papaparse', entry: 'papaparse' },
    { name: 'csv-parser', entry: 'csv-parser' },
    { name: 'csv-parse', entry: 'csv-parse' },
];

const measurements = await Promise.all(
    parsers.map(async ({ name, entry }) => [name, await measure(entry)] as const),
);

console.table(Object.fromEntries(measurements));
