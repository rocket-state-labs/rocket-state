import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Each state library's pages (`docs/libraries/<id>/`) teach a developer who uses that library
 * how its adapter is set up and what it does. A sample there is code they will paste: every
 * one is type-checked, on its own, against the library's source and the library it shows, as
 * the project installs it. So a sample is whole: it imports what it uses, and defines what it
 * needs (a slice, a store), rather than importing a file of the reader's own.
 *
 * (`pnpm docs:check` parses every sample of the site and checks its imports by name; this goes
 * further for these pages, which exist to be copied.)
 */
const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const librariesFolder = join(repositoryFolder, 'docs', 'libraries');

interface Sample {
  page: string;
  line: number;
  language: 'ts' | 'tsx';
  code: string;
}

function listPages(folder: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(folder);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return listPages(path);
    }
    return name.endsWith('.md') ? [path] : [];
  });
}

function readSamples(page: string): Sample[] {
  const text = readFileSync(page, 'utf8');
  const samples: Sample[] = [];
  const fence = /^```(ts|tsx)\b[^\n]*\n([\s\S]*?)^```\s*$/gm;
  let match;
  while ((match = fence.exec(text)) !== null) {
    samples.push({
      page: relative(repositoryFolder, page),
      line: text.slice(0, match.index).split('\n').length,
      language: match[1] as 'ts' | 'tsx',
      code: match[2],
    });
  }
  return samples;
}

const samples = listPages(librariesFolder).flatMap(readSamples);

describe("the samples of the libraries' pages", () => {
  it('are there to check', () => {
    expect(samples.length).toBeGreaterThan(0);
  });

  it('each type-check on their own, against the library and the library they show', () => {
    const options = ts.parseJsonConfigFileContent(
      ts.readConfigFile(join(repositoryFolder, 'tsconfig.json'), ts.sys.readFile).config,
      ts.sys,
      repositoryFolder,
    ).options;
    // Each sample is a module of its own, inside tests/, so that imports resolve as a test's do
    const byFileName = new Map<string, Sample>();
    samples.forEach((sample, index) => {
      byFileName.set(
        join(repositoryFolder, 'tests', `library-sample-${index}.${sample.language}`),
        sample,
      );
    });

    const host = ts.createCompilerHost(options);
    const readFile = host.readFile.bind(host);
    const fileExists = host.fileExists.bind(host);
    const getSourceFile = host.getSourceFile.bind(host);
    host.readFile = (fileName) => byFileName.get(fileName)?.code ?? readFile(fileName);
    host.fileExists = (fileName) => byFileName.has(fileName) || fileExists(fileName);
    host.getSourceFile = (fileName, languageVersion, ...rest) => {
      const sample = byFileName.get(fileName);
      // (A sample with no import or export is still a module of its own, not a script)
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
