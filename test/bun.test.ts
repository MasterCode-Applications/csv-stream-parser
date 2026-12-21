import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executeRunner, hasBinary } from './helpers/run-runner.ts';

const BUN_RUNNER = fileURLToPath(new URL('./runners/bun.runner.ts', import.meta.url));

await describe('Bun runtime', () => {
    void test('passes the entire CSV test suite in Bun', { skip: !hasBinary('bun') }, async () => {
        await executeRunner('bun', ['run', BUN_RUNNER]);
    });
});
