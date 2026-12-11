import { writeFileSync } from 'node:fs';
import { transformAsync } from '@babel/core';
import reactCompiler from 'babel-plugin-react-compiler';
import { defineConfig } from 'vitest/config';
import { packageAliases } from './vitest.aliases.ts';

/**
 * Runs the React test suite with the React Compiler switched on (`pnpm test:compiler`).
 *
 * The compiler is a build step an app applies to its own components and hooks, so by
 * default only the test files are compiled: they play the app, and `src/` plays the
 * installed library. `--mode library` compiles `src/react/` as well, which is what
 * happens when a bundler is told to compile `node_modules` too.
 *
 * A component the compiler cannot compile is left as it was written, so a green run
 * alone proves little. The summary printed at the end says how many components and
 * hooks were really compiled, and `ROCKET_COMPILER_REPORT` writes it to a file.
 */
const APP_FILES = /\/tests\/[^?]*\.tsx$/;
const APP_AND_LIBRARY_FILES = /\/(tests|src\/react)\/[^?]*\.tsx?$/;

function compileWithReactCompiler(compilesLibrary) {
  const compiledFiles = compilesLibrary ? APP_AND_LIBRARY_FILES : APP_FILES;
  const summary = {
    compiled: 0,
    leftAsWritten: 0,
    optedOut: 0,
    reasons: [],
    compiledInLibrary: [],
  };

  const logger = {
    logEvent(filename, event) {
      const file = filename.replace(process.cwd(), '.');
      if (event.kind === 'CompileSuccess') {
        summary.compiled += 1;
        if (file.startsWith('./src/')) {
          summary.compiledInLibrary.push(`${file} ${event.fnName}`);
        }
      } else if (event.kind === 'CompileSkip') {
        summary.optedOut += 1;
      } else if (event.kind === 'CompileError' || event.kind === 'PipelineError') {
        summary.leftAsWritten += 1;
        const reason = event.detail?.reason ?? event.detail?.options?.reason ?? String(event.data);
        const line = event.fnLoc?.start?.line ?? event.detail?.loc?.start?.line ?? '?';
        summary.reasons.push(`${file}:${line} ${reason}`);
      }
    },
  };

  return {
    name: 'rocket-state:react-compiler',
    enforce: 'pre',
    async transform(code, id) {
      if (!compiledFiles.test(id)) {
        return null;
      }
      // Babel only runs the compiler here: TypeScript and JSX are parsed, kept as
      // they are, and left for Vite's own transform, exactly as in the normal suite
      const result = await transformAsync(code, {
        filename: id,
        babelrc: false,
        configFile: false,
        sourceMaps: true,
        parserOpts: { plugins: ['typescript', 'jsx'] },
        plugins: [[reactCompiler, { target: '19', panicThreshold: 'none', logger }]],
      });
      return result === null ? null : { code: result.code, map: result.map };
    },
    buildEnd() {
      const reportPath = process.env.ROCKET_COMPILER_REPORT;
      if (reportPath !== undefined) {
        writeFileSync(reportPath, JSON.stringify(summary, null, 2));
      }
      console.log(
        `\nReact Compiler (${compilesLibrary ? 'tests and src/react' : 'tests only'}): ` +
          `${summary.compiled} components and hooks compiled, ` +
          `${summary.leftAsWritten} left as written, ${summary.optedOut} opted out`,
      );
      // The library's tracked renders must never be compiled: see useTrackedRender
      if (summary.compiledInLibrary.length > 0) {
        throw new Error(`Compiled inside src/react: ${summary.compiledInLibrary.join(', ')}`);
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const compilesLibrary = mode === 'library';
  return {
    resolve: { alias: packageAliases },
    plugins: [compileWithReactCompiler(compilesLibrary)],
    oxc: {
      jsx: {
        runtime: 'classic',
      },
    },
    // Its own cache folder, and no reuse of transformed modules between runs: the normal
    // suite must never be served a compiled test file, and the summary must count every run
    // (one per mode, because `pnpm gates` runs both passes at the same time)
    cacheDir: `node_modules/.vite-react-compiler-${compilesLibrary ? 'library' : 'app'}`,
    test: {
      name: 'react-compiler',
      environment: 'jsdom',
      include: ['tests/**/*.test.tsx'],
      fsModuleCache: false,
      env: { ROCKET_REACT_COMPILER: compilesLibrary ? 'library' : 'tests' },
    },
  };
});
