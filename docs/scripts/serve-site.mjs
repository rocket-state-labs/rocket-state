// Serves the built site (docs/.vitepress/dist) the way Cloudflare Pages does, so that the whole
// site, every version included, can be tried before it is deployed: `/learn/install` is
// `learn/install.html`, a folder is its `index.html`, and a path that matches nothing is the
// root's `404.html` with the status 404 (which the version menu relies on to tell a missing page).
//
//   node docs/scripts/serve-site.mjs [--port 4179] [--dir docs/.vitepress/dist] [--base /]
//
// `--base` is the site root the build was made for (`DOCS_BASE`); requests outside it are 404.
//
// A script the build does not hold is answered as Cloudflare Pages answers it, with `404.html`,
// so the browser reports a module "served as text/html". That means the page and the build on
// disk are not the same build (the site was built again, or another server holds the port and
// answers instead), so each such file is named here, and a port in use stops the command.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readOption(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
}

const port = Number(readOption('port', '4179'));
const siteDir = resolve(readOption('dir', join(docsDir, '.vitepress', 'dist')));
const base = readOption('base', '/');

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function isFile(path) {
  return existsSync(path) && statSync(path).isFile();
}

/** The file Cloudflare Pages would serve for a path inside the site, if any */
function findFile(sitePath) {
  const candidate = normalize(join(siteDir, decodeURIComponent(sitePath)));
  if (!candidate.startsWith(siteDir)) {
    return undefined;
  }
  const choices = sitePath.endsWith('/')
    ? [join(candidate, 'index.html')]
    : [candidate, `${candidate}.html`, join(candidate, 'index.html')];
  return choices.find(isFile);
}

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const file = pathname.startsWith(base) ? findFile(pathname.slice(base.length - 1)) : undefined;
  const served = file ?? join(siteDir, '404.html');
  const status = file === undefined ? 404 : 200;
  if (file === undefined && extname(pathname) !== '' && extname(pathname) !== '.html') {
    console.warn(`404 ${pathname}: not in ${siteDir} (a page of another build asks for it)`);
  }
  response.writeHead(status, {
    'content-type': CONTENT_TYPES[extname(served)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  if (request.method === 'HEAD' || !isFile(served)) {
    response.end();
    return;
  }
  createReadStream(served).pipe(response);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is in use, by another server: pick another with --port <number>.`);
    process.exit(1);
  }
  throw error;
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Serving ${siteDir} at http://127.0.0.1:${port}${base}`);
});
