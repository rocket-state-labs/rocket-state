import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { StorageAdapter } from 'rocket-state';

/**
 * `persist()` on a server: a pod kept in a JSON file. A storage is any object with
 * `getItem` and `setItem`; here each key is a file in `folder`.
 */
export function fileStorage(folder: string): StorageAdapter {
  const fileOf = (key: string): string => `${folder}/${key}.json`;
  return {
    getItem(key) {
      try {
        return readFileSync(fileOf(key), 'utf8');
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      mkdirSync(dirname(fileOf(key)), { recursive: true });
      writeFileSync(fileOf(key), value);
    },
  };
}
