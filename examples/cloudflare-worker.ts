import { parseCsv } from 'csv-stream-parser';

export default {
    async fetch(request: Request): Promise<Response> {
        if (request.method !== 'POST' || request.body === null) {
            return new Response('POST a CSV request body', { status: 400 });
        }

        const rows = request.body.pipeThrough(parseCsv());
        let count = 0;

        for await (const row of rows) {
            count++;
            console.log(row);
        }

        return Response.json({ rows: count });
    },
};
