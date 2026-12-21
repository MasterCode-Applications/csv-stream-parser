import { parseCsv } from 'csv-stream-parser';

const csv = `name,age,city
Ada,36,London
Grace,28,New York
`;

const response = new Response(csv);
const rows = response.body!.pipeThrough(parseCsv());

let count = 0;
for await (const row of rows) {
    count++;
    console.log(row);
}

console.log(`Parsed ${count} rows`);
