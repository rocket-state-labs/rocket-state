// The run "production": bundles the slice's entry with esbuild three ways (development, production,
// production minified) and looks in each for the code that reports to a session. Each bundle is
// printed as one line of JSON.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
// esbuild is the copy the package's own build uses (tsup's)
const tsupRequire = createRequire(require.resolve('tsup/package.json'));
const esbuild = await import(pathToFileURL(tsupRequire.resolve('esbuild')).href);
const entry = fileURLToPath(new URL('../src/main.tsx', import.meta.url));

export async function play() {
  for (const [mode, minify] of [
    ['development', false],
    ['production', false],
    ['production', true],
  ]) {
    const result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      jsx: 'automatic',
      external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'],
      define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
      minify,
      // This folder is inside the rocket-state package, whose package.json says it has no side
      // effects; an app's own entry does not, so its `import './devtools.ts'` must be kept
      ignoreAnnotations: true,
      logLevel: 'error',
    });
    const code = result.outputFiles[0].text;
    console.log(
      JSON.stringify({
        mode,
        minify,
        serverAddress: code.includes('127.0.0.1'),
        sender: code.includes('/events'),
        bridge:
          code.includes('rocketStateReduxDevTools') ||
          code.includes('__REDUX_DEVTOOLS_EXTENSION__'),
        deadBranch: /if \(false\)/.test(code),
        podLabels: code.includes('Cart total'),
      }),
    );
  }
}
