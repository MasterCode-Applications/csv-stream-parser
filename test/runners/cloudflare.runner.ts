import { parseCsv } from '../../dist/index.js';
import { runSuiteAsJson } from '../suite.ts';

export default {
    async fetch(): Promise<Response> {
        const report = await runSuiteAsJson('Cloudflare Workers (workerd)', parseCsv);
        return Response.json(report, { status: report.failed === 0 ? 200 : 500 });
    },
};
