import { parseCsv } from '../../dist/index.js';
import { runSuiteAsJson } from '../suite.ts';

const report = await runSuiteAsJson(`Node.js ${process.version}`, parseCsv);
console.log(JSON.stringify(report));
if (report.failed > 0) {
    process.exit(1);
}
