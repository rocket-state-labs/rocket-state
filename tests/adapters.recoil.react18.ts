/**
 * Recoil is archived and does not run on React 19, the React this repository installs
 * (and CI runs the suite with React 16.8, 17 and 18 installed as `react` too). So the
 * Recoil adapter's test files run Recoil, and the adapter, on React 18 whatever `react` is:
 * `react-18` and `react-dom-18` are installed beside it. Recoil and React DOM 18 are loaded
 * by Node with their `react` and `react-dom` redirected to those (through Node's module
 * resolution, `Module._resolveFilename`, put back as soon as they are loaded), and each
 * test file's `vi.mock` hands the same modules to the adapter and to the test.
 *
 * This module imports neither React nor Recoil: a test file loads it inside `vi.hoisted`,
 * before its mocks are in place.
 *
 * ```ts
 * const reactOn18 = await vi.hoisted(async () =>
 *   (await import('./adapters.recoil.react18')).loadRecoilOnReact18(),
 * );
 * vi.mock('react', () => ({ ...reactOn18.React, default: reactOn18.React }));
 * vi.mock('recoil', () => reactOn18.Recoil);
 * ```
 */
export async function loadRecoilOnReact18() {
  const { default: Module, createRequire } = await import('node:module');
  const { dirname, sep } = await import('node:path');
  type ResolveFilename = (
    request: string,
    parent?: { filename?: string },
    ...rest: unknown[]
  ) => string;
  const nodeModules = Module as unknown as { _resolveFilename: ResolveFilename };
  const requireHere = createRequire(import.meta.url);
  const folderOf = (name: string) => dirname(requireHere.resolve(`${name}/package.json`)) + sep;
  const redirectedFolders = [folderOf('recoil'), folderOf('react-dom-18')];
  const resolveAsNodeDoes = nodeModules._resolveFilename;
  nodeModules._resolveFilename = function (request, parent, ...rest) {
    const isRedirected = redirectedFolders.some((folder) => parent?.filename?.startsWith(folder));
    const renamed = request.replace(/^(react-dom|react)(?=\/|$)/, '$1-18');
    if (isRedirected && renamed !== request) {
      return requireHere.resolve(renamed);
    }
    return resolveAsNodeDoes.call(this, request, parent, ...rest);
  };
  try {
    return {
      React: requireHere('react-18') as typeof import('react'),
      createRoot: (requireHere('react-dom-18/client') as typeof import('react-dom/client'))
        .createRoot,
      Recoil: requireHere('recoil') as typeof import('recoil'),
      // (In brackets: the build's list of names it shortens has `version` on it)
      recoilVersion: (requireHere('recoil/package.json') as Record<string, string>)['version'],
    };
  } finally {
    nodeModules._resolveFilename = resolveAsNodeDoes;
  }
}

export type RecoilOnReact18 = Awaited<ReturnType<typeof loadRecoilOnReact18>>;
