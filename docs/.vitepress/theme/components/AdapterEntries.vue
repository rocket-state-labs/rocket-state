<script setup lang="ts">
/**
 * The adapters' import paths as `<EntryPoints>` draws the library's own: each a block
 * as wide as the size it is held to, on the same scale, so the two pictures can be read
 * side by side. None of them holds any of the engine, so no block has a core inside it.
 * The limits are read from the file the size gate itself reads (`.size-limit.json`).
 */
import sizeLimits from '../../../../.size-limit.json';
import LibraryLogo from './LibraryLogo.vue';

interface Limit {
  path: string | string[];
  limit: string;
}

const limits = sizeLimits as Limit[];

function kilobytes(text: string): number {
  return Number.parseFloat(text);
}

function limitOf(path: string): string {
  return limits.find((entry) => entry.path === path)?.limit ?? '0 kB';
}

const ENTRIES = [
  { name: 'rocket-state/adapters', logo: '', holds: 'The switch, broadcast, reportStore and reportErrors, with the sender', path: 'dist/adapters/index.js' },
  { name: '/adapters/redux', logo: 'redux', holds: 'Redux and Redux Toolkit', path: 'dist/adapters/redux/index.js' },
  { name: '/adapters/zustand', logo: 'zustand', holds: 'Zustand', path: 'dist/adapters/zustand/index.js' },
  { name: '/adapters/mobx', logo: 'mobx', holds: 'MobX', path: 'dist/adapters/mobx/index.js' },
  { name: '/adapters/valtio', logo: 'valtio', holds: 'Valtio', path: 'dist/adapters/valtio/index.js' },
  { name: '/adapters/jotai', logo: 'jotai', holds: 'Jotai', path: 'dist/adapters/jotai/index.js' },
  { name: '/adapters/recoil', logo: 'recoil', holds: 'Recoil', path: 'dist/adapters/recoil/index.js' },
  { name: '/adapters/legend-state', logo: 'legend', holds: 'Legend-State 1, 2 and 3', path: 'dist/adapters/legend-state/index.js' },
  { name: '/adapters/xstate', logo: 'xstate', holds: 'XState 5 and XState Store', path: 'dist/adapters/xstate/index.js' },
  { name: '/adapters/tanstack-query', logo: 'tanstackQuery', holds: 'TanStack Query 4 and 5', path: 'dist/adapters/tanstack-query/index.js' },
  { name: '/adapters/react', logo: 'react', holds: "React's hooks, useReport and root errors", path: 'dist/adapters/react/index.js' },
];

/** The scale of `<EntryPoints>`: the widest block of all is the whole track. */
const widest = Math.max(
  ...limits.filter((entry) => typeof entry.path === 'string').map((entry) => kilobytes(entry.limit)),
);

const rows = ENTRIES.map((entry) => {
  const limit = limitOf(entry.path);
  return { ...entry, limit, width: `${(kilobytes(limit) / widest) * 100}%` };
});
</script>

<template>
  <figure class="rs-visual vp-raw rs-entries rs-adapter-entries">
    <ol>
      <li v-for="(row, index) in rows" :key="row.name" :style="{ '--rs-entry-order': index }">
        <span class="rs-entries-name">
          <code>
            <LibraryLogo v-if="row.logo !== ''" :id="row.logo" />{{ row.name }}
          </code>
          <i>{{ row.holds }}</i>
        </span>
        <span class="rs-entries-track">
          <span class="rs-entries-block" :style="{ width: row.width }" />
        </span>
        <b>{{ row.limit }}</b>
      </li>
    </ol>
    <figcaption>
      <span><i />the adapter's own code: none of the engine</span>
      <span>on the scale of the library's own entries</span>
      <span>gzip, the limit CI enforces</span>
    </figcaption>
  </figure>
</template>

<style scoped>
/* A block of a few hundred bytes is still a block you can see */
.rs-adapter-entries .rs-entries-block {
  min-width: 6px;
}

.rs-adapter-entries .rs-library-logo {
  width: 14px;
  height: 14px;
  margin-right: 6px;
  vertical-align: -2px;
}

.rs-adapter-entries .rs-library-logo :deep(img) {
  max-width: 13px;
  max-height: 13px;
}
</style>
