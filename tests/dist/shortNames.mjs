// Run by `pnpm test:dist`. The build shortens the names of the engine's internal
// properties (tsup.config.ts, INTERNAL_PROPERTY_NAMES). esbuild does that by name,
// everywhere, so a name that is also a property of something public or external
// would be broken silently: `extension.connect()` became `extension.y()` once.
//
// This check reads every interface and object type that describes something a user
// or another library hands in or reads (the public types, the component props, the
// DevTools extension), and fails if one of their property names is on the list.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const repositoryFolder = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(resolve(repositoryFolder, path), 'utf8');

const listSource = /INTERNAL_PROPERTY_NAMES = new RegExp\(([\s\S]*?)\n\);/.exec(read('tsup.config.ts'));
assert.ok(listSource, 'tsup.config.ts no longer declares INTERNAL_PROPERTY_NAMES as expected');
const shortenedNames = [...listSource[1].matchAll(/[A-Za-z$_][\w$]*/g)]
  .map((match) => match[0])
  .filter((name) => name !== 'join');

/** Property and method names declared inside the `interface` / `type` bodies of a file. */
function declaredNames(source) {
  const names = new Set();
  for (const body of source.matchAll(/(?:interface\s+\w+[^{]*|=\s*)\{([^}]*)\}/g)) {
    for (const member of body[1].matchAll(/(?:^|[;\n,{])\s*(?:readonly\s+)?([A-Za-z$_][\w$]*)\??\s*[:(<]/g)) {
      names.add(member[1]);
    }
  }
  return names;
}

const PUBLIC_AND_EXTERNAL = [
  'src/types.ts',
  'src/react/Satellite.tsx',
  'src/devtools/reduxDevTools.ts',
  'src/mcp/wire.ts',
  'src/instrumentation.ts',
  'src/persist.ts',
  'src/origin.ts',
  'src/registry.ts',
];
// Names that are not written as a type anywhere in this repository but belong to
// objects from outside: React elements and props, built-in collections, promises
const BUILT_IN = [
  'key', 'ref', 'props', 'children', 'type', 'current', 'then', 'catch', 'finally', 'deref',
  'register', 'get', 'set', 'has', 'delete', 'add', 'clear', 'keys', 'values', 'entries', 'size',
  'length', 'push', 'pop', 'slice', 'map', 'filter', 'some', 'find', 'forEach', 'includes',
  'replace', 'name', 'message', 'stack', 'constructor', 'prototype', 'useSyncExternalStore',
];

const reserved = new Set(BUILT_IN);
for (const path of PUBLIC_AND_EXTERNAL) {
  for (const name of declaredNames(read(path))) {
    reserved.add(name);
  }
}
const clashes = shortenedNames.filter((name) => reserved.has(name));
assert.deepEqual(clashes, [], `shortened in the build but also public or external: ${clashes.join(', ')}`);
console.log(`dist: ${shortenedNames.length} internal property names are shortened, none of them public or external`);

// Every built entry, in every folder (`collections/react/` is two down), is shortened as the
// core is: an entry built without the list would read `node.currentValue` from a node the
// core gave `node.a`. A property read of a listed name, outside comments, must not be left.
const { readdirSync: readFolder, statSync } = await import('node:fs');
function builtModules(folder) {
  return readFolder(resolve(repositoryFolder, folder)).flatMap((name) => {
    const path = `${folder}/${name}`;
    if (statSync(resolve(repositoryFolder, path)).isDirectory()) {
      return builtModules(path);
    }
    return /\.(js|cjs)$/.test(name) && path !== 'dist/cli.js' ? [path] : [];
  });
}
const longPropertyRead = new RegExp(`(?<![.])\\.(${shortenedNames.join('|')})\\b`);
const modules = builtModules('dist');
assert.ok(modules.includes('dist/collections/react/index.js'), 'dist/collections/react/ is not built');
for (const path of modules) {
  const code = read(path)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const longRead = longPropertyRead.exec(code);
  assert.equal(longRead, null, `${path} reads ${longRead?.[0]}: it was built without the short names`);
}
console.log(`dist: no built file (${modules.length}, every entry folder) reads an internal property by its long name`);

// A pinned short name (PINNED_PROPERTY_NAMES) is the one in every built file, ESM and CJS
// alike, and is no method of a built-in value: `pod()` asks a `persist` option for it, and a
// string or a list that has it (`at`) would pass for a `persist()` value without a word.
const pinSource = /PINNED_PROPERTY_NAMES[^=]*=\s*(\{[^}]*\})/.exec(read('tsup.config.ts'));
assert.ok(pinSource, 'tsup.config.ts no longer declares PINNED_PROPERTY_NAMES as expected');
const pins = Object.fromEntries(
  [...pinSource[1].matchAll(/([A-Za-z$_][\w$]*)\s*:\s*'([^']+)'/g)].map((match) => [match[1], match[2]]),
);
assert.equal(pins.persistRoot, '$P', 'persistRoot keeps the short name it was given for good');
const builtInNames = new Set(
  [String, Array, Function, Object, Number, Boolean].flatMap((kind) =>
    Object.getOwnPropertyNames(kind.prototype),
  ),
);
const { readdirSync } = await import('node:fs');
const builtFiles = readdirSync(resolve(repositoryFolder, 'dist'))
  .filter((name) => /\.(js|cjs)$/.test(name) && name !== 'cli.js')
  .map((name) => [name, read(`dist/${name}`)]);
for (const [name, short] of Object.entries(pins)) {
  assert.ok(!builtInNames.has(short), `${short}, the short name of ${name}, is a method of a built-in value`);
  for (const format of ['.js', '.cjs']) {
    const files = builtFiles.filter(([file]) => file.endsWith(format));
    assert.ok(
      files.every(([, code]) => !code.includes(name)),
      `${name} is still in a built ${format} file: it was not shortened`,
    );
    // pod()'s check and persist()'s method, both under the pinned name
    assert.ok(
      files.some(([, code]) => code.includes(`typeof persistence.${short} !== "function"`)),
      `pod() in the ${format} build does not ask for ${short}`,
    );
    assert.ok(
      files.some(([, code]) => code.includes(`${short}(node) {`)),
      `persist() in the ${format} build does not make ${short}`,
    );
  }
}
console.log(`dist: pinned short names (${Object.entries(pins).map((pin) => pin.join(' -> ')).join(', ')}) in the ESM and CJS builds, on no built-in prototype`);
