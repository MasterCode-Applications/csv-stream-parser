import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executeRunner, hasBinary } from './helpers/run-runner.ts';

const DENO_RUNNER = fileURLToPath(new URL('./runners/deno.runner.ts', import.meta.url));

await describe('Deno runtime', () => {
    void test(
        'passes the entire CSV test suite in Deno',
        { skip: !hasBinary('deno') },
        async () => {
            await executeRunner('deno', ['run', '--allow-read', DENO_RUNNER]);
        },
    );
});
