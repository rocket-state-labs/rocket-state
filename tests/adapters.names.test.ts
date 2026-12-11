import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, it, expect } from 'vitest';
import { INTERNAL_PROPERTY_NAMES } from '../tsup.config';

/**
 * The published build shortens the engine's internal property names (`tsup.config.ts`),
 * in every file of the one build, the adapters included. An adapter reads the objects
 * of another library, whose properties must keep their names: `store.getSnapshot` or
 * `reaction.effect`, written in an adapter, would be shortened and read nothing. And
 * the short names are handed out by how often each long one is used, so one more use
 * anywhere gives other names other lengths, and moves the size of every entry.
 */

const adaptersFolder = fileURLToPath(new URL('../src/adapters/', import.meta.url));

function findSourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return findSourceFiles(path);
    }
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Every name a file uses as the name of a property, in code and in types. */
function findPropertyNames(path: string): string[] {
  const sourceFile = ts.createSourceFile(
    path,
    readFileSync(path, 'utf8'),
    ts.ScriptTarget.ES2020,
    true,
  );
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node)) {
      names.push(node.name.text);
    }
    const named = node as { name?: ts.Node; propertyName?: ts.Node };
    const isMember =
      ts.isPropertyAssignment(node) ||
      ts.isShorthandPropertyAssignment(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isPropertyDeclaration(node) ||
      ts.isPropertySignature(node) ||
      ts.isMethodSignature(node) ||
      ts.isGetAccessor(node) ||
      ts.isSetAccessor(node) ||
      ts.isBindingElement(node);
    for (const name of isMember ? [named.propertyName, named.name] : []) {
      if (name !== undefined && (ts.isIdentifier(name) || ts.isStringLiteral(name))) {
        names.push(name.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return names;
}

describe('the adapters and the names the build shortens', () => {
  it('finds property names the way the build does', () => {
    const path = join(adaptersFolder, 'reportedState.ts');

    expect(findPropertyNames(path)).toEqual(
      expect.arrayContaining(['reportChange', 'stopReporting', 'origin', 'identify']),
    );
  });

  it('use none of them as the name of a property', () => {
    const problems = findSourceFiles(adaptersFolder).flatMap((path) =>
      [...new Set(findPropertyNames(path))]
        .filter((name) => INTERNAL_PROPERTY_NAMES.test(name))
        .map((name) => `${relative(adaptersFolder, path)}: ${name}`),
    );

    expect(problems).toEqual([]);
  });
});
