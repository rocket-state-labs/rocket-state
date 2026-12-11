/**
 * The bundler's side of a live stage: a library's page imports its frame's module as
 * `./<id>Stage.frame.tsx?frame` (or `?frame&react=18`), or its worker's as
 * `./<id>Stage.worker.ts?stage`, and is handed the address of one script that holds the module
 * and everything it imports. Used by the site's configuration (`config.ts`), on the dev server
 * and in the build alike.
 *
 * Why its own bundle, and not the site's: a stage must show what a developer sees in
 * development, and the site's build shows what an app ships. So the frame's script is bundled
 * here, with esbuild, the same way on the dev server and in the build:
 * - **React's development build**: `process.env.NODE_ENV` is `"development"` in it, so React
 *   and React DOM load their development files, whose owner stacks name the component that
 *   made a change (`captureOwnerStack`, the `origin` of a hook's change), and the adapters
 *   give the warnings they give in development.
 * - **Every name kept**: it is not minified (and `keepNames` holds), so the components an
 *   error event lists are the ones the source names.
 * - **The same bytes in both**: one script, named after its content, at the same address on
 *   the dev server and on the built site, so that what it reports (an error's `source`
 *   included) is the same in both.
 * - **A React of the frame's choosing**: `react=18` makes `react` and `react-dom`, as the
 *   frame's module, the library and the adapter import them, the React 18 copies the
 *   repository installs (`react-18`, `react-dom-18`): Recoil does not run on React 19. Only
 *   that frame's script is changed: the rest of the site ships what it shipped.
 *
 * Nothing else of the site passes through here: its pages and its other demos are built by
 * Vite as before.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { basename } from 'node:path';

/** One of the site's aliases (`resolve.alias` in `config.ts`): the frame resolves as the site does. */
export interface FrameAlias {
  find: RegExp;
  replacement: string;
}

/**
 * What the import asks for: `?frame` (a frame's script), `?stage` (a worker's: the same
 * bundling, for `new Worker()`), either with `&react=18`.
 */
const FRAME_QUERY = /\?(?:frame|stage)(?:&react=(\d+))?$/;
/** Where the frame's import resolves to, before its script is made. */
const FRAME_ID_PREFIX = '\0stage-frame:';
/** Where the scripts are served from, and written to, under the site's base. */
const FRAME_FOLDER = 'assets/stage-frames';

/** The React copies a frame may ask for, by major version, as the repository installs them. */
const REACT_COPIES: Readonly<Record<string, { react: string; reactDom: string }>> = {
  '18': { react: 'react-18', reactDom: 'react-dom-18' },
};

/** The part of esbuild used here (it is Vite's own: the site does not depend on it directly). */
interface EsbuildResolveResult {
  path: string;
  errors: unknown[];
}
interface EsbuildPluginBuild {
  onResolve(
    options: { filter: RegExp },
    callback: (args: { path: string; kind: string; resolveDir: string; importer: string }) =>
      | Promise<{ path: string } | undefined>
      | undefined,
  ): void;
  resolve(path: string, options: { kind: string; resolveDir: string }): Promise<EsbuildResolveResult>;
}
interface Esbuild {
  build(options: Record<string, unknown>): Promise<{
    outputFiles: Array<{ text: string }>;
    metafile: { inputs: Record<string, unknown> };
  }>;
}

/** The plugin's hooks, as far as they are used: Vite's own types are the site's Vite's. */
interface FramePluginContext {
  resolve(
    source: string,
    importer: string | undefined,
    options: { skipSelf: boolean },
  ): Promise<{ id: string } | null>;
  addWatchFile(file: string): void;
  emitFile(file: { type: 'asset'; fileName: string; source: string }): string;
}
interface ServerResponse {
  setHeader(name: string, value: string): void;
  end(body: string): void;
}
interface DevServer {
  middlewares: {
    use(handler: (request: { url?: string }, response: ServerResponse, next: () => void) => void): void;
  };
}

/** esbuild, as the site's Vite finds it. */
function loadEsbuild(): Esbuild {
  const fromVitepress = createRequire(createRequire(import.meta.url).resolve('vitepress/package.json'));
  return createRequire(fromVitepress.resolve('vite/package.json'))('esbuild') as Esbuild;
}

/** Bundles a frame's module into one classic script, and lists the files it was made of. */
export async function bundleFrame(
  file: string,
  reactMajor: string | undefined,
  aliases: readonly FrameAlias[],
  root: string,
): Promise<{ code: string; inputs: string[] }> {
  const reactCopy = reactMajor === undefined ? undefined : REACT_COPIES[reactMajor];
  if (reactMajor !== undefined && reactCopy === undefined) {
    throw new Error(`A frame asks for React ${reactMajor}, which the repository does not install`);
  }
  const resolveAsTheSite = {
    name: 'resolve-as-the-site',
    setup(build: EsbuildPluginBuild) {
      build.onResolve({ filter: /.*/ }, async (args) => {
        let path = args.path;
        if (reactCopy !== undefined) {
          path = path
            .replace(/^react-dom(?=\/|$)/, reactCopy.reactDom)
            .replace(/^react(?=\/|$)/, reactCopy.react);
        }
        const alias = aliases.find((candidate) => candidate.find.test(path));
        if (alias !== undefined) {
          path = path.replace(alias.find, alias.replacement);
        }
        if (path === args.path) {
          return undefined;
        }
        // (A React copy is the repository's, found from its root; an alias is a path of its own)
        const resolved = await build.resolve(path, { kind: args.kind, resolveDir: reactCopy ? root : args.resolveDir });
        return resolved.errors.length > 0 ? undefined : { path: resolved.path };
      });
    },
  };
  const result = await loadEsbuild().build({
    entryPoints: [file],
    absWorkingDir: root,
    bundle: true,
    write: false,
    metafile: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: false,
    keepNames: true,
    legalComments: 'none',
    logLevel: 'silent',
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    define: { 'process.env.NODE_ENV': '"development"' },
    // (A package that publishes a development build under its own condition gives that one)
    conditions: ['development'],
    plugins: [resolveAsTheSite],
  });
  return {
    code: result.outputFiles[0].text,
    inputs: Object.keys(result.metafile.inputs).map((input) => (input.startsWith('/') ? input : `${root}/${input}`)),
  };
}

/** The script's name: the module's, the React it asked for, and its content's. */
export function frameFileName(file: string, reactMajor: string | undefined, code: string): string {
  const name = basename(file).replace(/\.[jt]sx?$/, '');
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 10);
  return `${FRAME_FOLDER}/${name}${reactMajor === undefined ? '' : `-react${reactMajor}`}-${hash}.js`;
}

/** The plugin the site's configuration adds: `stageFrames({ aliases, root })`. */
export function stageFrames({ aliases, root: rootGiven }: { aliases: readonly FrameAlias[]; root: string }) {
  const root = rootGiven.replace(/\/$/, '');
  let isBuild = false;
  let base = '/';
  /** The dev server's scripts, by their address under the base. */
  const servedScripts = new Map<string, string>();

  return {
    name: 'rocket-state-stage-frames',
    enforce: 'pre' as const,
    configResolved(config: { command: string; base: string }) {
      isBuild = config.command === 'build';
      base = config.base;
    },
    async resolveId(this: FramePluginContext, source: string, importer: string | undefined) {
      const query = FRAME_QUERY.exec(source);
      if (query === null) {
        return null;
      }
      const resolved = await this.resolve(source.slice(0, query.index), importer, { skipSelf: true });
      return resolved === null ? null : `${FRAME_ID_PREFIX}${resolved.id}${query[0]}`;
    },
    async load(this: FramePluginContext, id: string, options?: { ssr?: boolean }) {
      if (!id.startsWith(FRAME_ID_PREFIX)) {
        return null;
      }
      // (The page's server render never starts a stage)
      if (options?.ssr === true) {
        return 'export default "";';
      }
      const withQuery = id.slice(FRAME_ID_PREFIX.length);
      const query = FRAME_QUERY.exec(withQuery) as RegExpExecArray;
      const file = withQuery.slice(0, query.index);
      const reactMajor = query[1];
      const { code, inputs } = await bundleFrame(file, reactMajor, aliases, root);
      // A change to any file the script was made of makes it again, and the page with it
      inputs.forEach((input) => this.addWatchFile(input));
      const fileName = frameFileName(file, reactMajor, code);
      if (isBuild) {
        const reference = this.emitFile({ type: 'asset', fileName, source: code });
        return `export default import.meta.ROLLUP_FILE_URL_${reference};`;
      }
      servedScripts.set(fileName, code);
      return `export default ${JSON.stringify(`${base}${fileName}`)};`;
    },
    configureServer(server: DevServer) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split('?')[0];
        const code = path.startsWith(base) ? servedScripts.get(path.slice(base.length)) : undefined;
        if (code === undefined) {
          next();
          return;
        }
        response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        response.end(code);
      });
    },
  };
}
