import { runSuiteAsJson } from '../suite.ts';

declare const Deno: {
    readonly version: { readonly deno: string };
    exit(code?: number): never;
};

const report = await runSuiteAsJson(`Deno v${Deno.version.deno}`);
console.log(JSON.stringify(report));
if (report.failed > 0) {
    Deno.exit(1);
}
