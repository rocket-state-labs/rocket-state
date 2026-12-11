import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * The skills `npx rocket-state skills` installs are what a coding agent learns the
 * library from. A sample in them that does not compile, or a link that leads nowhere,
 * teaches the agent something false. So every sample is type-checked against the
 * library's source, and every link into the docs is checked against the docs.
 */
const repositoryFolder = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skillsFolder = join(repositoryFolder, 'skills');
const docsFolder = join(repositoryFolder, 'docs');
const SITE = 'https://rocket-state.com';

interface Skill {
  name: string;
  file: string;
  text: string;
}

const skills: Skill[] = readdirSync(skillsFolder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const file = join(skillsFolder, entry.name, 'SKILL.md');
    return { name: entry.name, file, text: readFileSync(file, 'utf8') };
  });

function readFrontmatter(text: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text);
  const fields: Record<string, string> = {};
  for (const line of block?.[1].split('\n') ?? []) {
    const separator = line.indexOf(':');
    fields[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return fields;
}

function readSamples(text: string): Array<{ language: string; code: string; line: number }> {
  const samples = [];
  const fence = /^```(ts|tsx)\n([\s\S]*?)^```\s*$/gm;
  let match;
  while ((match = fence.exec(text)) !== null) {
    samples.push({
      language: match[1],
      code: match[2],
      line: text.slice(0, match.index).split('\n').length,
    });
  }
  return samples;
}

/** The ids a docs page gives its headings explicitly (`## Title {#id}`). */
function readHeadingIds(markdown: string): Set<string> {
  return new Set(
    Array.from(markdown.matchAll(/^#{1,4} .*\{#([^}]+)\}\s*$/gm), (match) => match[1]),
  );
}

/** The docs file a link on the site is served from, or `undefined` when there is none. */
function findDocsFile(route: string): string | undefined {
  const candidates = [
    join(docsFolder, `${route}.md`),
    join(docsFolder, route, 'index.md'),
    join(docsFolder, 'public', route),
  ];
  return candidates.find((candidate) => existsSync(candidate) && !candidate.endsWith('/'));
}

describe('the skills that `npx rocket-state skills` installs', () => {
  it('are the two the command names', () => {
    expect(skills.map((skill) => skill.name).sort()).toEqual(['rocket-state', 'rocket-state-mcp']);
  });

  it.each(skills)('$name: says in its frontmatter what it is and when to use it', (skill) => {
    const frontmatter = readFrontmatter(skill.text);
    expect(frontmatter.name).toBe(skill.name);
    expect(frontmatter.description.length).toBeGreaterThan(80);
    // (The limit agents put on a skill's description)
    expect(frontmatter.description.length).toBeLessThanOrEqual(1024);
  });

  it('have no sample that fails to type-check against the library', () => {
    const options = ts.parseJsonConfigFileContent(
      ts.readConfigFile(join(repositoryFolder, 'tsconfig.json'), ts.sys.readFile).config,
      ts.sys,
      repositoryFolder,
    ).options;
    const samples = new Map<string, { skill: Skill; line: number; code: string }>();
    for (const skill of skills) {
      readSamples(skill.text).forEach((sample, index) => {
        // Inside tests/, so that imports resolve as they do for a test file
        const fileName = join(
          repositoryFolder,
          'tests',
          `skill-sample-${skill.name}-${index}.${sample.language}`,
        );
        samples.set(fileName, { skill, line: sample.line, code: sample.code });
      });
    }
    expect(samples.size).toBeGreaterThan(6);

    const host = ts.createCompilerHost(options);
    const readFile = host.readFile.bind(host);
    const fileExists = host.fileExists.bind(host);
    const getSourceFile = host.getSourceFile.bind(host);
    host.readFile = (fileName) => samples.get(fileName)?.code ?? readFile(fileName);
    host.fileExists = (fileName) => samples.has(fileName) || fileExists(fileName);
    host.getSourceFile = (fileName, languageVersion, ...rest) => {
      const sample = samples.get(fileName);
      return sample === undefined
        ? getSourceFile(fileName, languageVersion, ...rest)
        : ts.createSourceFile(fileName, sample.code, languageVersion, true);
    };
    const program = ts.createProgram(Array.from(samples.keys()), options, host);
    const problems = ts
      .getPreEmitDiagnostics(program)
      .filter(
        (diagnostic) => diagnostic.file !== undefined && samples.has(diagnostic.file.fileName),
      )
      .map((diagnostic) => {
        const sample = samples.get((diagnostic.file as ts.SourceFile).fileName);
        const position = (diagnostic.file as ts.SourceFile).getLineAndCharacterOfPosition(
          diagnostic.start ?? 0,
        );
        const line = (sample?.line ?? 0) + position.line + 1;
        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
        return `skills/${sample?.skill.name}/SKILL.md:${line} ${message}`;
      });
    expect(problems).toEqual([]);
  }, 60_000);

  it('link only to pages and headings the docs have', () => {
    const problems: string[] = [];
    let linkCount = 0;
    for (const skill of skills) {
      for (const match of skill.text.matchAll(/https:\/\/rocket-state\.com(\/[^\s>)`,]*)?/g)) {
        linkCount += 1;
        const [path, anchor] = (match[1] ?? '/').split('#');
        const route = path.replace(/\/$/, '');
        if (route === '') {
          continue;
        }
        const docsFile = findDocsFile(route);
        if (docsFile === undefined) {
          problems.push(`${skill.name}: ${SITE}${path} is not a page of the docs`);
        } else if (
          anchor !== undefined &&
          !readHeadingIds(readFileSync(docsFile, 'utf8')).has(anchor)
        ) {
          problems.push(`${skill.name}: ${SITE}${path} has no heading with the id "${anchor}"`);
        }
      }
    }
    expect(linkCount).toBeGreaterThan(30);
    expect(problems).toEqual([]);
  });

  it('name no export the library does not have', () => {
    const entryPoints: Record<string, string> = {
      'rocket-state': 'src/index.ts',
      'rocket-state/react': 'src/react/index.ts',
      'rocket-state/async': 'src/async/index.ts',
      'rocket-state/reducer': 'src/reducer/index.ts',
      'rocket-state/devtools': 'src/devtools/index.ts',
      'rocket-state/collections': 'src/collections/index.ts',
      'rocket-state/collections/react': 'src/collections/react/index.ts',
      'rocket-state/adapters': 'src/adapters/index.ts',
      'rocket-state/adapters/redux': 'src/adapters/redux/index.ts',
      'rocket-state/adapters/zustand': 'src/adapters/zustand/index.ts',
      'rocket-state/adapters/mobx': 'src/adapters/mobx/index.ts',
      'rocket-state/adapters/valtio': 'src/adapters/valtio/index.ts',
      'rocket-state/adapters/jotai': 'src/adapters/jotai/index.ts',
      'rocket-state/adapters/recoil': 'src/adapters/recoil/index.ts',
      'rocket-state/adapters/legend-state': 'src/adapters/legend-state/index.ts',
      'rocket-state/adapters/xstate': 'src/adapters/xstate/index.ts',
      'rocket-state/adapters/react': 'src/adapters/react/index.ts',
      'rocket-state/adapters/tanstack-query': 'src/adapters/tanstack-query/index.ts',
    };
    const problems: string[] = [];
    for (const skill of skills) {
      for (const match of skill.text.matchAll(/from '(rocket-state[^']*)'/g)) {
        if (entryPoints[match[1]] === undefined) {
          problems.push(`${skill.name}: imports from "${match[1]}", which is not an entry point`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
