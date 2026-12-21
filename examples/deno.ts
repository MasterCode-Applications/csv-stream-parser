import { parseCsv } from 'npm:csv-stream-parser';

const csv = `name,age,city
Ada,36,London
Grace,28,New York
`;

const response = new Response(csv);
// Deno resolves the npm: specifier at runtime.
// eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument
const rows = response.body!.pipeThrough(parseCsv());

let count = 0;
for await (const row of rows) {
    count++;
    console.log(row);
}

console.log(`Parsed ${count} rows`);
