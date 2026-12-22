import { registerHeaderTests } from './cases/headers.ts';
import { createCollector } from './cases/helpers.ts';
import { registerOptionTests } from './cases/options.ts';
import { registerParsingTests } from './cases/parsing.ts';

export interface MiniTestApi {
    test: (name: string, fn: () => Promise<void> | void) => void;
    deepEqual: (actual: unknown, expected: unknown) => void;
    rejectsRangeError: (fn: () => Promise<unknown>) => Promise<void>;
    collect: ReturnType<typeof createCollector>;
    parseCsv: Parameters<typeof createCollector>[0];
}

export function registerCsvTests(api: MiniTestApi): void {
    registerParsingTests(api);
    registerHeaderTests(api);
    registerOptionTests(api);
}

export interface SuiteFailure {
    name: string;
    message: string;
    stack: string;
}

export interface SuiteReport {
    runtime: string;
    passed: number;
    failed: number;
    durationMs: number;
    failures: SuiteFailure[];
}

function isDeepEqual(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) {
        return true;
    }
    if (a instanceof Uint8Array && b instanceof Uint8Array) {
        return a.length === b.length && a.every((byte, idx) => byte === b[idx]);
    }
    if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
        return false;
    }
    if (Array.isArray(a) !== Array.isArray(b)) {
        return false;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item, idx) => isDeepEqual(item, b[idx]));
    }
    const mapA = new Map(Object.entries(a));
    const mapB = new Map(Object.entries(b));
    if (mapA.size !== mapB.size) {
        return false;
    }
    for (const [key, valA] of mapA) {
        if (!mapB.has(key) || !isDeepEqual(valA, mapB.get(key))) {
            return false;
        }
    }
    return true;
}

export async function runSuiteAsJson(
    runtimeLabel: string,
    parser: Parameters<typeof createCollector>[0],
): Promise<SuiteReport> {
    const tasks: { name: string; fn: () => Promise<void> | void }[] = [];

    registerCsvTests({
        collect: createCollector(parser),
        parseCsv: parser,
        test(name, fn) {
            tasks.push({ name, fn });
        },
        deepEqual(actual, expected) {
            if (!isDeepEqual(actual, expected)) {
                throw new Error(
                    `Expected:\n  ${JSON.stringify(expected)}\nReceived:\n  ${JSON.stringify(actual)}`,
                );
            }
        },
        async rejectsRangeError(fn) {
            let caught: unknown;
            try {
                await fn();
            } catch (error) {
                caught = error;
            }
            if (!(caught instanceof RangeError)) {
                throw new Error(
                    `Expected promise to reject with RangeError, got ${String(caught)}`,
                );
            }
        },
    });

    const start = performance.now();
    const failures: SuiteFailure[] = [];
    let passed = 0;

    await Promise.all(
        tasks.map(async ({ name, fn }) => {
            try {
                await fn();
                passed++;
            } catch (error) {
                failures.push({
                    name,
                    message: error instanceof Error ? error.message : String(error),
                    stack: error instanceof Error && error.stack ? error.stack : '',
                });
            }
        }),
    );

    return {
        runtime: runtimeLabel,
        passed,
        failed: failures.length,
        durationMs: Math.round(performance.now() - start),
        failures,
    };
}
