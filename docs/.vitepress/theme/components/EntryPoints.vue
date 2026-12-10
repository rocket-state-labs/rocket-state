<script setup lang="ts">
/**
 * "You ship what you import", as a picture: the seven entry points, each a block
 * as wide as the size it is held to, the core shown inside each one that
 * contains it. The limits are read from the file the size gate itself reads
 * (`.size-limit.json`), so the picture cannot show a limit the build does not
 * enforce.
 */
import sizeLimits from '../../../../.size-limit.json';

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

const core = limitOf('dist/index.js');
/**
 * What an app that does not import `persist` ships of the core, and what the other entries
 * contain of it. Its row is spelled `./dist/index.js`, so that `limitOf('dist/index.js')` here
 * and on the home page keeps finding the whole entry.
 */
const sharedCore = limits.find((entry) => entry.path === './dist/index.js')?.limit ?? core;
const withDevtools = limits.find((entry) => Array.isArray(entry.path))?.limit ?? '0 kB';

const ENTRIES = [
  {
    name: 'rocket-state',
    holds: `pod, satellite, liftoff; ${sharedCore} without persist`,
    limit: core,
    isCore: true,
  },
  { name: 'rocket-state/react', holds: 'every hook and component', limit: limitOf('dist/react/index.js'), isCore: false },
  { name: 'rocket-state/async', holds: 'asyncPod, onCancel', limit: limitOf('dist/async/index.js'), isCore: false },
  { name: 'rocket-state/reducer', holds: 'reducerPod', limit: limitOf('dist/reducer/index.js'), isCore: false },
  { name: 'rocket-state/devtools', holds: 'Redux DevTools and the agent', limit: withDevtools, isCore: false },
  {
    name: 'rocket-state/collections',
    holds: 'enableMapsAndSets: Map and Set pods',
    limit: limitOf('dist/collections/index.js'),
    isCore: false,
  },
  {
    name: 'rocket-state/collections/react',
    holds: 'the same, and their rows in a list',
    limit: limitOf('dist/collections/react/index.js'),
    isCore: false,
  },
];

const widest = Math.max(...ENTRIES.map((entry) => kilobytes(entry.limit)));

const rows = ENTRIES.map((entry) => ({
  ...entry,
  width: `${(kilobytes(entry.limit) / widest) * 100}%`,
  // The part of the block that is the core every entry shares; in the core's own block, the rest is `persist`
  coreShare: `${Math.min(100, (kilobytes(sharedCore) / kilobytes(entry.limit)) * 100)}%`,
}));
</script>

<template>
  <figure class="rs-visual vp-raw rs-entries">
    <ol>
      <li v-for="(row, index) in rows" :key="row.name" :style="{ '--rs-entry-order': index }">
        <span class="rs-entries-name">
          <code>{{ row.name }}</code>
          <i>{{ row.holds }}</i>
        </span>
        <span class="rs-entries-track">
          <span class="rs-entries-block" :style="{ width: row.width }">
            <i class="rs-entries-core" :style="{ width: row.coreShare }" />
          </span>
        </span>
        <b>{{ row.limit }}</b>
      </li>
    </ol>
    <figcaption>
      <span><i class="is-core" />the core, shipped once however many you import</span>
      <span><i />what the entry adds</span>
      <span>gzip, the limit CI enforces</span>
    </figcaption>
  </figure>
</template>
