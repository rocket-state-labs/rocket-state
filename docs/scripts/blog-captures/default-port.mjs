// The apps of a capture turn the session on as a reader writes it, with no port, so they send to
// the default one (`DEFAULT_MCP_PORT`, `src/mcp/wire.ts`). Nothing of a capture may reach that
// port: whoever captures may have a server of their own listening there. Loaded first in every
// run (`run.mjs`), and through `NODE_OPTIONS` in every Node process a run starts (a test runner,
// an app run as a process of its own), this sends every request for the default port to the
// capture's server, whose port is in `ROCKET_STATE_PORT`, and refuses it when there is none.
// The app's sender calls the global `fetch` each time it posts (`src/devtools/mcpSender.ts`), so
// replacing it before the app is imported is enough.
import { readFileSync } from 'node:fs';

const wire = readFileSync(new URL('../../../src/mcp/wire.ts', import.meta.url), 'utf8');
const defaultPort = /export const DEFAULT_MCP_PORT = (\d+);/.exec(wire)?.[1];
if (defaultPort === undefined) throw new Error('DEFAULT_MCP_PORT was not found in src/mcp/wire.ts');

const fetchOfNode = globalThis.fetch;
globalThis.fetch = (resource, options) => {
  const isRequest = resource instanceof Request;
  const url = new URL(isRequest ? resource.url : String(resource));
  if (url.port !== defaultPort) return fetchOfNode(resource, options);
  const capturePort = process.env.ROCKET_STATE_PORT;
  if (!capturePort || capturePort === defaultPort) {
    return Promise.reject(new TypeError(`A capture sends nothing to port ${defaultPort}`));
  }
  url.port = capturePort;
  return fetchOfNode(isRequest ? new Request(url, resource) : url.href, options);
};
