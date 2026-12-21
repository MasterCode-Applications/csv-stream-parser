# Integration examples

These examples show the same Web Streams API in Bun, Node.js, Deno, browsers,
and Cloudflare Workers.

The examples use a small inline CSV so they run without an external service.
Replace the `Response` body with a `fetch()` response when parsing a remote
CSV:

```ts
const response = await fetch('https://example.com/data.csv');
const rows = response.body!.pipeThrough(parseCsv());
```

## Bun

```sh
bun run examples/bun.ts
```

## Node.js

```sh
node examples/node.mjs
```

## Deno

```sh
deno run examples/deno.ts
```

## Browser

Open [`browser.html`](./browser.html) from a local web server or deploy the
`examples` directory with GitHub Pages.

## Cloudflare Workers

The worker parses a CSV request body and returns the number of parsed rows.
With Wrangler, use:

```sh
wrangler dev examples/cloudflare-worker.ts
```

Send CSV data to the worker with:

```sh
curl -X POST -H "content-type: text/csv" --data-binary @data.csv http://localhost:8787
```
