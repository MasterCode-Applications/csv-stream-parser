import { parseCsv } from '../../dist/index.js';
import { runSuiteAsJson } from '../suite.ts';

declare global {
    interface Window {
        runBrowserCsvSuite?: () => Promise<string>;
    }
}

window.runBrowserCsvSuite = async () => {
    const report = await runSuiteAsJson('Browser (Bun.WebView)', parseCsv);
    return JSON.stringify(report);
};
