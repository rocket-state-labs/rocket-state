// Lets Node run the shop's .ts and .tsx files as Vite does in a browser: each is turned into
// JavaScript as it is loaded (with React's automatic JSX). Registered by register.mjs.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { transformWithOxc } from 'vite';

export async function load(url, context, nextLoad) {
  const typed = /\.(tsx?)$/.exec(url);
  if (typed === null || url.includes('/node_modules/')) return nextLoad(url, context);
  const path = fileURLToPath(url);
  const source = await readFile(path, 'utf8');
  const { code } = await transformWithOxc(source, path, {
    lang: typed[1] === 'tsx' ? 'tsx' : 'ts',
    jsx: { runtime: 'automatic' },
  });
  return { format: 'module', source: code, shortCircuit: true };
}
