// Resolve built-package imports against source types before dist exists.
declare module '*/dist/index.js' {
    export const parseCsv: typeof import('./src/index.ts').parseCsv;
}
