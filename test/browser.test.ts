import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertSuiteReport, parseSuiteReport } from './helpers/run-runner.ts';

const RUNNER_ENTRY = fileURLToPath(new URL('./runners/browser.runner.ts', import.meta.url));
// Bun.WebView requires a native Linux WebView unavailable on GitHub's headless runner.
const hasBunWebView =
    typeof Bun !== 'undefined' &&
    typeof Bun.WebView === 'function' &&
    !(process.env.CI === 'true' && process.platform === 'linux');

await describe('Browser runtime', () => {
    void test(
        'passes the entire CSV test suite in Bun.WebView',
        { skip: !hasBunWebView, timeout: 30000 },
        async () => {
            const buildResult = await Bun.build({
                entrypoints: [RUNNER_ENTRY],
                target: 'browser',
                format: 'esm',
            });

            const bundleCode = await buildResult.outputs[0]!.text();
            const html = `<!doctype html><html><head><meta charset="utf-8"><script type="module">${bundleCode}</script></head><body></body></html>`;
            const dataUrl = `data:text/html;base64,${Buffer.from(html, 'utf8').toString('base64')}`;

            const view = new Bun.WebView({
                headless: true,
                width: 800,
                height: 600,
            });

            try {
                await view.navigate(dataUrl);
                const jsonReport = await view.evaluate(`
                    (async () => {
                        while (typeof window.runBrowserCsvSuite !== 'function') {
                            await new Promise((r) => setTimeout(r, 10));
                        }
                        return await window.runBrowserCsvSuite();
                    })()
                `);

                if (typeof jsonReport !== 'string') {
                    throw new Error(`Unexpected response from WebView: ${String(jsonReport)}`);
                }

                const report = parseSuiteReport(jsonReport);
                if (report === null) {
                    throw new Error(`Invalid report from WebView: ${jsonReport}`);
                }

                assertSuiteReport(report);
            } finally {
                view.close();
            }
        },
    );
});
