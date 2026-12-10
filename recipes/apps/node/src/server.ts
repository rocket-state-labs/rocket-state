import { createServer } from 'node:http';
import { origin } from 'rocket-state';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { exchangeRate$, orders$, placeOrder, shipOrder, startPolling, stats$ } from './state.ts';

// #region snippet
// The DevTools bridge needs no browser. In development this process reports to
// `npx rocket-state mcp --port 7718`, where a coding agent reads its state and what
// each request changed. Port 7718, so that a browser app can keep the default 7717:
// one server shows one app.
if (process.env.NODE_ENV !== 'production') {
  rocketStateReduxDevTools.enable({ name: 'Orders API', mcp: { port: 7718 } });
}
// #endregion snippet

const stopPolling = startPolling();

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const send = (status: number, body: unknown): void => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  };

  if (request.method === 'GET' && url.pathname === '/orders') {
    // Reads outside any reaction: `.peek()`
    send(200, {
      orders: orders$.list.peek(),
      stats: stats$.peek(),
      rate: exchangeRate$.data.peek(),
    });
  } else if (request.method === 'POST' && url.pathname === '/orders') {
    const sku = url.searchParams.get('sku') ?? 'fuel';
    const quantity = Number(url.searchParams.get('quantity') ?? 1);
    send(201, placeOrder(sku, quantity, origin('POST /orders')));
  } else if (request.method === 'POST' && url.pathname.startsWith('/orders/')) {
    const id = Number(url.pathname.split('/')[2]);
    send(shipOrder(id, origin(`POST /orders/${id}`)) ? 200 : 404, { id });
  } else {
    send(404, { error: 'not found' });
  }
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`Orders API on http://localhost:${port}`));

// Reports leave just after a write, not during it: on the way out, give the last one a moment
process.on('SIGINT', () => {
  stopPolling();
  server.close();
  setTimeout(() => process.exit(0), 100);
});
