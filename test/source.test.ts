import { test } from 'node:test';
import { parseCsv } from '../src/index.ts';
import { assertSuiteReport } from './helpers/run-runner.ts';
import { runSuiteAsJson } from './suite.ts';

await test('passes the entire CSV test suite against the source in Bun', async () => {
    const report = await runSuiteAsJson('Bun source', parseCsv);
    assertSuiteReport(report);
});
