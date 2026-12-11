// A tiny static file server for benchmarks/krausest/dist. It compresses the way the
// official js-framework-benchmark server does (server/app.ts, read on 2026-11-24):
// not at all by default, which is how the official CPU, memory and Lighthouse runs
// load every app, and with brotli at its default settings for files of 1024 bytes
// or more while compression is switched on, which the official runner does only for
// its size and first-paint measurement.
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { brotliCompressSync } from 'node:zlib';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

/**
 * The file a request asks for, or `undefined` when it names none below the folder served.
 * The path is made absolute first and then held to the folder: `..` in a request cannot
 * leave it.
 */
async function resolveFile(rootDir, urlPath) {
  const servedFolder = resolve(rootDir);
  const decodedPath = decodeURIComponent(urlPath.split('?')[0]);
  const filePath = resolve(servedFolder, `.${sep}${decodedPath}`);
  if (filePath === servedFolder) {
    return join(servedFolder, 'index.html');
  }
  if (!filePath.startsWith(servedFolder + sep)) {
    return undefined;
  }
  const fileStat = await stat(filePath).catch(() => undefined);
  if (fileStat?.isDirectory()) {
    return join(filePath, 'index.html');
  }
  return fileStat ? filePath : undefined;
}

/** Files below this size are sent as they are, as the official server does. */
const SMALLEST_COMPRESSED_FILE = 1024;

/**
 * Starts the server on a random free port; resolves to
 * `{ origin, close(), setCompression(isOn), setBuildVariant(index) }`. Compression starts
 * switched off.
 */
export async function startStaticServer(rootDir) {
  let isCompressing = false;
  let buildVariant = -1;
  const server = createServer(async (request, response) => {
    // No favicon: answer without a 404 so the console and Lighthouse stay clean
    if (request.url === '/favicon.ico') {
      response.writeHead(204).end();
      return;
    }
    const filePath = await resolveFile(rootDir, request.url ?? '/');
    if (filePath === undefined) {
      response.writeHead(404).end('not found');
      return;
    }
    const fileBody = await readFile(filePath).catch(() => undefined);
    if (fileBody === undefined) {
      response.writeHead(404).end('not found');
      return;
    }
    const headers = {
      'Content-Type': CONTENT_TYPES[extname(filePath)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    };
    // The official server sends these with every index.html (server/app.ts, its onRequest
    // hook). They make the page cross-origin isolated, and only then does Chrome report paint
    // times to the microsecond: without them "first-paint" comes in whole 4 ms steps, and five
    // samples of one app are often the same number, which gave intervals of +-0
    if (filePath.endsWith('index.html')) {
      headers['Cross-Origin-Embedder-Policy'] = 'require-corp';
      headers['Cross-Origin-Opener-Policy'] = 'same-origin';
    }
    // During the first-paint measurement each run serves the script with a comment of a few
    // bytes that names the run. The server's brotli time (quality 11) depends on the content
    // in a way no library controls: a few bytes of comment move it by up to 10 ms. Averaged
    // over runs that each carry another comment, the figure is the one the official single
    // sample has on average, without the luck of one particular build.
    const body =
      buildVariant >= 0 && extname(filePath) === '.js'
        ? Buffer.concat([fileBody, Buffer.from(`\n/*build ${buildVariant}*/\n`)])
        : fileBody;
    if (!isCompressing || body.length < SMALLEST_COMPRESSED_FILE) {
      response.writeHead(200, { ...headers, 'Content-Length': body.length }).end(body);
      return;
    }
    // Compressed anew for every request, as the official server does: its first-paint
    // figure therefore includes the time the server takes to compress the bundle
    const compressed = brotliCompressSync(body);
    response
      .writeHead(200, {
        ...headers,
        'Content-Encoding': 'br',
        'Content-Length': compressed.length,
      })
      .end(compressed);
  });
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const { port } = server.address();
  return {
    origin: `http://127.0.0.1:${port}`,
    setCompression: (isOn) => {
      isCompressing = isOn;
    },
    /** -1 serves every file as built; 0, 1, ... appends that run's comment to each script. */
    setBuildVariant: (index) => {
      buildVariant = index;
    },
    close: () => new Promise((resolveClose) => server.close(resolveClose)),
  };
}
