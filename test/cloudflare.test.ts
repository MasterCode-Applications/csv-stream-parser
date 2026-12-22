import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertSuiteReport, parseSuiteReport } from './helpers/run-runner.ts';

const workerdModule: unknown = createRequire(import.meta.url)('workerd');
if (
    typeof workerdModule !== 'object' ||
    workerdModule === null ||
    !('default' in workerdModule) ||
    typeof workerdModule.default !== 'string'
) {
    throw new TypeError('Expected workerd to resolve to a binary path');
}
const WORKERD_BIN = workerdModule.default;
const RUNNER_ENTRY = fileURLToPath(new URL('./runners/cloudflare.runner.ts', import.meta.url));
const TMP_DIR = fileURLToPath(new URL('../.tmp-workerd', import.meta.url));

async function getFreePort(): Promise<number> {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            const port = typeof addr === 'object' && addr !== null ? addr.port : 0;
            server.close(() => resolve(port));
        });
        server.on('error', reject);
    });
}

async function fetchWithRetry(url: string, attemptsLeft = 30): Promise<Response> {
    try {
        return await fetch(url);
    } catch (error) {
        if (attemptsLeft <= 1) {
            throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
        return fetchWithRetry(url, attemptsLeft - 1);
    }
}

await describe('Cloudflare Workers runtime', () => {
    void test(
        'passes the entire CSV test suite in workerd',
        { skip: !existsSync(WORKERD_BIN) },
        async () => {
            mkdirSync(TMP_DIR, { recursive: true });
            const capnpPath = `${TMP_DIR}/config.capnp`;

            try {
                await Bun.build({
                    entrypoints: [RUNNER_ENTRY],
                    outdir: TMP_DIR,
                    naming: 'worker.js',
                    target: 'browser',
                    format: 'esm',
                });

                const port = await getFreePort();
                const capnpConfig = [
                    'using Workerd = import "/workerd/workerd.capnp";',
                    'const config :Workerd.Config = (',
                    '  services = [ (name = "main", worker = .mainWorker) ],',
                    `  sockets = [ ( name = "http", address = "127.0.0.1:${port}", http = (), service = "main" ) ]`,
                    ');',
                    'const mainWorker :Workerd.Worker = (',
                    '  modules = [ (name = "worker.js", esModule = embed "worker.js") ],',
                    '  compatibilityDate = "2025-01-01"',
                    ');',
                ].join('\n');

                writeFileSync(capnpPath, capnpConfig, 'utf8');

                const child = spawn(WORKERD_BIN, ['serve', capnpPath], { stdio: 'pipe' });
                const childClosed = once(child, 'close');

                try {
                    const response = await fetchWithRetry(`http://127.0.0.1:${port}/`);
                    const bodyText = await response.text();
                    const report = parseSuiteReport(bodyText);
                    if (report === null) {
                        throw new Error(`Invalid report from workerd: ${bodyText}`);
                    }
                    assertSuiteReport(report);
                } finally {
                    if (child.exitCode === null && child.signalCode === null) {
                        child.kill();
                    }
                    await childClosed;
                }
            } finally {
                if (existsSync(TMP_DIR)) {
                    rmSync(TMP_DIR, { recursive: true, force: true });
                }
            }
        },
    );
});
