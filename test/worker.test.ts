import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread } from 'node:worker_threads';
import { assertSuiteReport, parseSuiteReport } from './helpers/run-runner.ts';

if (isMainThread) {
    await describe('Worker Thread runtime', () => {
        void test('passes the entire CSV test suite inside a Worker', async () => {
            const { stdout, stderr, exitCode } = await new Promise<{
                stdout: string;
                stderr: string;
                exitCode: number;
            }>((resolve, reject) => {
                const worker = new Worker(fileURLToPath(import.meta.url), {
                    stdout: true,
                    stderr: true,
                });

                const outChunks: string[] = [];
                const errChunks: string[] = [];

                worker.stdout.on('data', (chunk: Uint8Array) => {
                    outChunks.push(new TextDecoder().decode(chunk));
                });
                worker.stderr.on('data', (chunk: Uint8Array) => {
                    errChunks.push(new TextDecoder().decode(chunk));
                });
                worker.on('error', reject);
                worker.on('exit', (code) => {
                    resolve({
                        stdout: outChunks.join('').trim(),
                        stderr: errChunks.join('').trim(),
                        exitCode: code,
                    });
                });
            });

            const lastLine = stdout.split(/\r?\n/).at(-1) ?? '';
            const report = parseSuiteReport(lastLine);

            if (report !== null) {
                assertSuiteReport(report);
            }

            if (exitCode !== 0) {
                throw new Error(stderr || stdout || `Worker exited with code ${String(exitCode)}`);
            }
        });
    });
} else {
    const { parseCsv } = await import('../dist/index.js');
    const { runSuiteAsJson } = await import('./suite.ts');

    const runtimeName =
        typeof Bun !== 'undefined'
            ? `Worker (Bun v${Bun.version})`
            : `Worker (Node.js ${process.version})`;

    const report = await runSuiteAsJson(runtimeName, parseCsv);
    console.log(JSON.stringify(report));
    if (report.failed > 0) {
        process.exit(1);
    }
}
