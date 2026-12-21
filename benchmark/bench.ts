import { Readable } from 'node:stream';
import csvParser from 'csv-parser';
import { parse as parseCsvLibrary } from 'csv-parse';
import { NODE_STREAM_INPUT, parse as parsePapa } from 'papaparse';
import { parseCsv } from '../dist/index.js';

const ROW_COUNT = 100_000;

function generateSampleCsv(rows: number): string {
    const lines = ['id,name,email,city,amount,notes'];
    for (let i = 0; i < rows; i++) {
        lines.push(
            `${i},"Müller, Max ${i}",max.${i}@example.com,Berlin,${(i * 1.25).toFixed(2)},"Regular customer ""VIP""\nwith note"`,
        );
    }
    return lines.join('\n');
}

async function benchWebCsvParser(bytes: Uint8Array): Promise<{ ms: number; count: number }> {
    const chunkSize = 64 * 1024;
    const stream = new ReadableStream<Uint8Array>({
        start(controller) {
            for (let i = 0; i < bytes.length; i += chunkSize) {
                controller.enqueue(bytes.subarray(i, i + chunkSize));
            }
            controller.close();
        },
    });

    const start = performance.now();
    let count = 0;
    for await (const row of stream.pipeThrough(parseCsv())) {
        count += row === undefined ? 0 : 1;
    }
    return { ms: performance.now() - start, count };
}

async function benchOriginalCsvParser(bytes: Uint8Array): Promise<{ ms: number; count: number }> {
    const chunkSize = 64 * 1024;
    const stream = new Readable({
        read() {
            for (let i = 0; i < bytes.length; i += chunkSize) {
                this.push(Buffer.from(bytes.subarray(i, i + chunkSize)));
            }
            this.push(null);
        },
    });

    const start = performance.now();
    let count = 0;
    for await (const row of stream.pipe(csvParser())) {
        count += row === undefined ? 0 : 1;
    }
    return { ms: performance.now() - start, count };
}

async function benchCsvParse(bytes: Uint8Array): Promise<{ ms: number; count: number }> {
    const chunkSize = 64 * 1024;
    const stream = new Readable({
        read() {
            for (let i = 0; i < bytes.length; i += chunkSize) {
                this.push(Buffer.from(bytes.subarray(i, i + chunkSize)));
            }
            this.push(null);
        },
    });

    const start = performance.now();
    let count = 0;
    for await (const row of stream.pipe(parseCsvLibrary())) {
        count += row === undefined ? 0 : 1;
    }
    return { ms: performance.now() - start, count };
}

async function benchPapaParse(bytes: Uint8Array): Promise<{ ms: number; count: number }> {
    const chunkSize = 64 * 1024;
    const stream = new Readable({
        read() {
            for (let i = 0; i < bytes.length; i += chunkSize) {
                this.push(Buffer.from(bytes.subarray(i, i + chunkSize)));
            }
            this.push(null);
        },
    });

    const start = performance.now();
    let count = 0;
    const papaParse = parsePapa(NODE_STREAM_INPUT, {
        header: true,
    });
    const complete = new Promise<void>((resolve, reject) => {
        papaParse.on('data', () => {
            count++;
        });
        papaParse.on('end', resolve);
        papaParse.on('error', reject);
    });
    stream.pipe(papaParse);
    await complete;

    return { ms: performance.now() - start, count };
}

const csvText = generateSampleCsv(ROW_COUNT);
const csvBytes = new TextEncoder().encode(csvText);
const sizeMb = (csvBytes.byteLength / (1024 * 1024)).toFixed(2);

console.log(`Benchmarking ${ROW_COUNT.toLocaleString()} rows (${sizeMb} MB UTF-8)...\n`);

// Warmup
await benchWebCsvParser(csvBytes);
await benchOriginalCsvParser(csvBytes);
await benchCsvParse(csvBytes);
await benchPapaParse(csvBytes);

// Measured runs (best of 5)
async function measureBestOf(runs: number): Promise<[number, number, number, number]> {
    if (runs === 0) {
        return [
            Number.POSITIVE_INFINITY,
            Number.POSITIVE_INFINITY,
            Number.POSITIVE_INFINITY,
            Number.POSITIVE_INFINITY,
        ];
    }

    const web = await benchWebCsvParser(csvBytes);
    const legacy = await benchOriginalCsvParser(csvBytes);
    const csvParse = await benchCsvParse(csvBytes);
    const papaParse = await benchPapaParse(csvBytes);
    const [bestWeb, bestLegacy, bestCsvParse, bestPapaParse] = await measureBestOf(runs - 1);

    return [
        Math.min(web.ms, bestWeb),
        Math.min(legacy.ms, bestLegacy),
        Math.min(csvParse.ms, bestCsvParse),
        Math.min(papaParse.ms, bestPapaParse),
    ];
}

const [bestWeb, bestLegacy, bestCsvParse, bestPapaParse] = await measureBestOf(5);

const formatStats = (name: string, ms: number) => {
    const rowsPerSec = Math.round(ROW_COUNT / (ms / 1000)).toLocaleString();
    const mbPerSec = (Number(sizeMb) / (ms / 1000)).toFixed(1);
    return {
        Parser: name,
        'Time (ms)': `${ms.toFixed(1)} ms`,
        'Rows / sec': `${rowsPerSec} rows/s`,
        Throughput: `${mbPerSec} MB/s`,
    };
};

console.table([
    formatStats('csv-stream-parser (Web Streams)', bestWeb),
    formatStats('csv-parser (Node Streams)', bestLegacy),
    formatStats('csv-parse (Node Streams)', bestCsvParse),
    formatStats('Papa Parse (Node Streams)', bestPapaParse),
]);

const speedup = (bestLegacy / bestWeb).toFixed(2);
const csvParseSpeedup = (bestCsvParse / bestWeb).toFixed(2);
const papaParseSpeedup = (bestPapaParse / bestWeb).toFixed(2);
console.log(
    `\nResult: csv-stream-parser is ${speedup}x faster than csv-parser, ${csvParseSpeedup}x faster than csv-parse, and ${papaParseSpeedup}x faster than Papa Parse.`,
);
