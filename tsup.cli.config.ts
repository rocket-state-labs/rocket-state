import { defineConfig } from 'tsup';

/**
 * The `rocket-state` command (`npx rocket-state mcp`): one file for Node, built after
 * the library (`pnpm build` runs both configurations in turn).
 *
 * It has a configuration of its own because the library's build shortens the engine's
 * internal property names, by name, in every file it builds. The server's objects are
 * JSON that other programs read (`serverInfo.version`, say), and must keep their names.
 */
export default defineConfig({
  entry: { cli: 'src/mcp/cli.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node18',
  dts: false,
  splitting: false,
  sourcemap: false,
  // The library's build has just emptied and filled dist/
  clean: false,
  minify: false,
});
