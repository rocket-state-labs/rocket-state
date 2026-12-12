import { readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * The shared parts of the libraries' pages (`docs/.vitepress/theme/hub/`), each library's own
 * (`theme/libraries/`), its stage's worker and frame included, and the blog's (`theme/blog/`) are
 * TypeScript that the root type
 * check does not take in: the theme is Vue, built by VitePress. So they are type-checked here,
 * every `.ts` and `.tsx` file, under the repository's own options, with what the theme needs to
 * be read: Vue as VitePress installs it, a `.vue` file as a component, and an import of a
 * stage's script (`?stage`, `?frame`) as its address (`hub/stage/stageScripts.d.ts`).
 */
const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const themeFolder = join(repositoryFolder, 'docs', '.vitepress', 'theme');
const checkedFolders = [
  join(themeFolder, 'hub'),
  join(themeFolder, 'libraries'),
  join(themeFolder, 'blog'),
  join(themeFolder, 'markdown'),
];

function listTypeScript(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return listTypeScript(path);
    }
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Vue, as VitePress installs it: the repository depends on VitePress, not on Vue directly. */
function vueFolder(): string {
  const fromVitepress = createRequire(
    createRequire(import.meta.url).resolve('vitepress/package.json'),
  );
  return dirname(fromVitepress.resolve('vue/package.json'));
}

/** What a `.vue` file is to TypeScript outside Vue's own tooling: a component. */
const VUE_FILES = join(themeFolder, 'hub', 'vue-files.generated.d.ts');
const VUE_FILES_TEXT = `declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}
`;

describe("the theme's shared parts, each library's own and the blog's", () => {
  const files = checkedFolders.flatMap(listTypeScript);

  it('are there to check, workers and frames among them', () => {
    expect(files.some((file) => file.endsWith('.worker.ts'))).toBe(true);
    expect(files.some((file) => file.endsWith('.frame.tsx'))).toBe(true);
  });

  it('type-check under the repository options', () => {
    const configured = ts.parseJsonConfigFileContent(
      ts.readConfigFile(join(repositoryFolder, 'tsconfig.json'), ts.sys.readFile).config,
      ts.sys,
      repositoryFolder,
    ).options;
    const vue = vueFolder();
    const options: ts.CompilerOptions = {
      ...configured,
      paths: { ...configured.paths, vue: [vue], 'vue/*': [`${vue}/*`] },
      // (Workers and frames run in a worker's scope or a page's: both are here)
      lib: [...(configured.lib ?? []), 'lib.webworker.importscripts.d.ts'],
    };
    const host = ts.createCompilerHost(options);
    const readFile = host.readFile.bind(host);
    const fileExists = host.fileExists.bind(host);
    const getSourceFile = host.getSourceFile.bind(host);
    host.readFile = (fileName) => (fileName === VUE_FILES ? VUE_FILES_TEXT : readFile(fileName));
    host.fileExists = (fileName) => fileName === VUE_FILES || fileExists(fileName);
    host.getSourceFile = (fileName, languageVersion, ...rest) =>
      fileName === VUE_FILES
        ? ts.createSourceFile(fileName, VUE_FILES_TEXT, languageVersion, true)
        : getSourceFile(fileName, languageVersion, ...rest);

    const declarations = [VUE_FILES, join(themeFolder, 'hub', 'stage', 'stageScripts.d.ts')];
    const program = ts.createProgram([...files, ...declarations], options, host);
    const problems = ts
      .getPreEmitDiagnostics(program)
      .filter(
        (diagnostic) => diagnostic.file !== undefined && files.includes(diagnostic.file.fileName),
      )
      .map((diagnostic) => {
        const file = diagnostic.file as ts.SourceFile;
        const { line } = file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
        return `${relative(repositoryFolder, file.fileName)}:${line + 1} ${message}`;
      });
    expect(problems).toEqual([]);
  }, 180_000);
});
