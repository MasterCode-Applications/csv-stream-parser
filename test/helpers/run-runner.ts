import { execFileSync, spawn } from 'node:child_process';
import type { SuiteFailure, SuiteReport } from '../suite.ts';

export function hasBinary(command: string): boolean {
    try {
        execFileSync(command, ['--version'], { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

function toRecordMap(value: unknown): Map<string, unknown> | null {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return null;
    }
    return new Map(Object.entries(value));
}

export function parseSuiteReport(rawJson: string): SuiteReport | null {
    try {
        const map = toRecordMap(JSON.parse(rawJson));
        if (map === null) {
            return null;
        }

        const runtime = map.get('runtime');
        const passed = map.get('passed');
        const failed = map.get('failed');
        const durationMs = map.get('durationMs');
        const rawFailures = map.get('failures');

        if (
            typeof runtime !== 'string' ||
            typeof passed !== 'number' ||
            typeof failed !== 'number' ||
            typeof durationMs !== 'number' ||
            !Array.isArray(rawFailures)
        ) {
            return null;
        }

        const failures: SuiteFailure[] = [];
        for (const item of rawFailures) {
            const entry = toRecordMap(item);
            const name = entry?.get('name');
            const message = entry?.get('message');
            const stack = entry?.get('stack');
            if (typeof name === 'string' && typeof message === 'string') {
                failures.push({
                    name,
                    message,
                    stack: typeof stack === 'string' ? stack : '',
                });
            }
        }

        return { runtime, passed, failed, durationMs, failures };
    } catch {
        return null;
    }
}

export function formatSuiteReport(report: SuiteReport): string {
    const total = report.passed + report.failed;
    const icon = report.failed === 0 ? '✔' : '✖';
    return `  ${icon} [${report.runtime}] ${report.passed}/${total} tests passed (${report.durationMs}ms)`;
}

export function assertSuiteReport(report: SuiteReport): void {
    console.log(formatSuiteReport(report));
    if (report.failed > 0) {
        const formatted = report.failures
            .map((failure) => {
                const location =
                    failure.stack
                        .split(/\r?\n/)
                        .find((line) => /(?:suite\.ts|[\\/]cases[\\/])/.test(line))
                        ?.trim() ?? '';
                return [`  ✗ ${failure.name}`, location ? `    ${location}` : '', failure.message]
                    .filter(Boolean)
                    .join('\n');
            })
            .join('\n\n');

        const err = new Error(`\n${formatted}`);
        err.stack = '';
        throw err;
    }
}

export async function executeRunner(command: string, args: string[]): Promise<void> {
    const { stdout, stderr, exitCode } = await new Promise<{
        stdout: string;
        stderr: string;
        exitCode: number | null;
    }>((resolve, reject) => {
        const outChunks: string[] = [];
        const errChunks: string[] = [];
        const child = spawn(command, args, { stdio: 'pipe' });

        child.stdout.on('data', (chunk: Uint8Array) => {
            outChunks.push(new TextDecoder().decode(chunk));
        });
        child.stderr.on('data', (chunk: Uint8Array) => {
            errChunks.push(new TextDecoder().decode(chunk));
        });
        child.on('error', reject);
        child.on('exit', (code) => {
            resolve({
                stdout: outChunks.join('').trim(),
                stderr: errChunks.join('').trim(),
                exitCode: code,
            });
        });
    });

    const lastLine = stdout.split(/\r?\n/).at(-1) ?? '';
    const report = parseSuiteReport(lastLine);

    if (report !== null) {
        assertSuiteReport(report);
    }

    if (exitCode !== 0) {
        throw new Error(stderr || stdout || `${command} exited with code ${String(exitCode)}`);
    }
}
