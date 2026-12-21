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
        throw new Error(`Failed to build ${entry}`);
    }

    const raw = new Uint8Array(await rawBuild.outputs[0]!.arrayBuffer());
    const minified = new Uint8Array(await minBuild.outputs[0]!.arrayBuffer());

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

const [web, legacy] = await Promise.all([
    measure('./src/index.ts'),
    measure('./node_modules/csv-parser/index.js'),
]);

console.table({
    'csv-stream-parser': web,
    'csv-parser': legacy,
});
