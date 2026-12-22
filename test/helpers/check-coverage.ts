import { readFileSync } from 'node:fs';

const report = readFileSync(process.argv[2] ?? 'coverage/lcov.info', 'utf8').replaceAll('\\', '/');
const hasParserCoverage = report.split('end_of_record').some((record) => {
    return (
        /^SF:(?:.*\/)?src\/parser\.ts$/m.test(record) &&
        /^LF:[1-9]\d*$/m.test(record) &&
        /^LH:[1-9]\d*$/m.test(record) &&
        /^DA:\d+,[1-9]\d*(?:,.*)?$/m.test(record)
    );
});

if (!hasParserCoverage) {
    throw new Error('LCOV report does not contain covered lines for src/parser.ts');
}

console.log('LCOV report contains source parser coverage.');
