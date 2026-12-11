import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Legend-State's pages show samples for its version 3 (`synced()`, `syncState()`,
 * `@legendapp/state/sync`), which the project installs as `@legendapp/state-v3`, beside
 * `@legendapp/state` (version 2). `tests/docs.librarySamples.test.ts` checks every `ts` and
 * `tsx` sample of the libraries' pages against version 2; a sample for version 3 is fenced
 * `typescript` instead (it reads the same on the site), and is checked here, on its own,
 * against version 3: `@legendapp/state` and its subpaths resolve to `@legendapp/state-v3`.
 */
const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pagesFolder = join(repositoryFolder, 'docs', 'libraries', 'legend-state');

interface Sample {
  page: string;
  line: number;
  code: string;
}

function readVersion3Samples(): Sample[] {
  return readdirSync(pagesFolder)
    .filter((name) => name.endsWith('.md'))
    .flatMap((name) => {
      const page = join(pagesFolder, name);
      const text = readFileSync(page, 'utf8');
      const fence = /^```typescript\b[^\n]*\n([\s\S]*?)^```\s*$/gm;
      const samples: Sample[] = [];
      let match;
      while ((match = fence.exec(text)) !== null) {
        samples.push({
          page: relative(repositoryFolder, page),
          line: text.slice(0, match.index).split('\n').length,
          code: match[1],
        });
      }
      return samples;
    });
}

const samples = readVersion3Samples();

describe("the Legend-State 3 samples of Legend-State's pages", () => {
  it('are there to check', () => {
    expect(samples.length).toBeGreaterThan(0);
  });

  it('each import from @legendapp/state, as an app on version 3 does', () => {
    const withoutLegendState = samples.filter(
      (sample) => !sample.code.includes("'@legendapp/state"),
    );
    expect(withoutLegendState.map((sample) => `${sample.page}:${sample.line}`)).toEqual([]);
  });

  it('each type-check on their own, against Legend-State 3 and the library', () => {
    const configured = ts.parseJsonConfigFileContent(
      ts.readConfigFile(join(repositoryFolder, 'tsconfig.json'), ts.sys.readFile).config,
      ts.sys,
      repositoryFolder,
    ).options;
    const legendStateV3 = join(repositoryFolder, 'node_modules', '@legendapp', 'state-v3');
    const options: ts.CompilerOptions = {
      ...configured,
      paths: {
        ...configured.paths,
        '@legendapp/state': [join(legendStateV3, 'index.d.ts')],
        '@legendapp/state/*': [join(legendStateV3, '*')],
      },
    };
    const byFileName = new Map<string, Sample>();
    samples.forEach((sample, index) => {
      byFileName.set(join(repositoryFolder, 'tests', `legend-state-sample-${index}.ts`), sample);
    });

    const host = ts.createCompilerHost(options);
    const readFile = host.readFile.bind(host);
    const fileExists = host.fileExists.bind(host);
    const getSourceFile = host.getSourceFile.bind(host);
    host.readFile = (fileName) => byFileName.get(fileName)?.code ?? readFile(fileName);
    host.fileExists = (fileName) => byFileName.has(fileName) || fileExists(fileName);
    host.getSourceFile = (fileName, languageVersion, ...rest) => {
      const sample = byFileName.get(fileName);
      return sample === undefined
        ? getSourceFile(fileName, languageVersion, ...rest)
        : ts.createSourceFile(fileName, `${sample.code}\nexport {};\n`, languageVersion, true);
    };
    const program = ts.createProgram(Array.from(byFileName.keys()), options, host);
    const problems = ts
      .getPreEmitDiagnostics(program)
      .filter(
        (diagnostic) => diagnostic.file !== undefined && byFileName.has(diagnostic.file.fileName),
      )
      .map((diagnostic) => {
        const file = diagnostic.file as ts.SourceFile;
        const sample = byFileName.get(file.fileName) as Sample;
        const position = file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
        return `${sample.page}:${sample.line + position.line + 1} ${message}`;
      });
    expect(problems).toEqual([]);
  }, 120_000);
});
