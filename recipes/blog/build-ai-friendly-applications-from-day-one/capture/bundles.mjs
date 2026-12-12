// The run "bundles": the app bundled with esbuild as development and as production, unminified,
// and what each contains of the session: the sender's path, the address and the redaction code.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
// esbuild is the copy the package's own build uses (tsup's)
const tsupRequire = createRequire(require.resolve('tsup/package.json'));
const esbuild = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);

export async function play() {
  for (const mode of ['development', 'production']) {
    const result = await esbuild.build({
      entryPoints: [fileURLToPath(new URL('../src/app.ts', import.meta.url))],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
      // This folder is inside the rocket-state package, which says it has no side effects; an
      // app's own files do not, so their imports must be kept
      ignoreAnnotations: true,
      logLevel: 'error',
    });
    const code = result.outputFiles[0].text;
    const count = (text) => code.split(text).length - 1;
    console.log(
      JSON.stringify({
        mode,
        events: count('/events'),
        address: count('127.0.0.1'),
        redact: count('redact'),
        deadBranch: /if \(false\)/.test(code),
      }),
    );
  }
}
