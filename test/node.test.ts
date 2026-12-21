import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executeRunner, hasBinary } from './helpers/run-runner.ts';

const NODE_RUNNER = fileURLToPath(new URL('./runners/node.runner.ts', import.meta.url));

await describe('Node.js runtime', () => {
    void test(
        'passes the entire CSV test suite in Node.js',
        { skip: !hasBinary('node') },
        async () => {
            await executeRunner('node', [NODE_RUNNER]);
        },
    );
});
