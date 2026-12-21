import { runSuiteAsJson } from '../suite.ts';

const report = await runSuiteAsJson(`Bun v${Bun.version}`);
console.log(JSON.stringify(report));
if (report.failed > 0) {
    process.exit(1);
}
