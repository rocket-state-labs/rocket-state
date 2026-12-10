<script setup lang="ts">
/**
 * The size each entry point is held to, read from the file the size gate itself
 * reads (`.size-limit.json`), so the page cannot say a limit the build does not
 * enforce.
 */
import sizeLimits from '../../../../.size-limit.json';

interface Limit {
  path: string | string[];
  limit: string;
}

const limits = sizeLimits as Limit[];

function limitOf(path: string): string {
  return limits.find((entry) => entry.path === path)?.limit ?? '';
}

/** The entry that measures the bridge together with the core, which is what an app ships. */
const withCore = limits.find((entry) => Array.isArray(entry.path))?.limit ?? '';

const ROWS = [
  {
    name: 'rocket-state',
    holds: 'The core: pod, satellite, liftoff, launchPods, restorePods, persistence',
    limit: limitOf('dist/index.js'),
  },
  {
    name: 'rocket-state/react',
    holds: 'The core plus every hook and component',
    limit: limitOf('dist/react/index.js'),
  },
  {
    name: 'rocket-state/async',
    holds: 'The core plus asyncPod and onCancel',
    limit: limitOf('dist/async/index.js'),
  },
  {
    name: 'rocket-state/reducer',
    holds: 'The core plus reducerPod',
    limit: limitOf('dist/reducer/index.js'),
  },
  {
    name: 'rocket-state/devtools',
    holds: 'The Redux DevTools bridge and the sender for the MCP server',
    limit: `${withCore} together with the core`,
  },
  {
    name: 'rocket-state/collections',
    holds: 'The core plus enableMapsAndSets: Map and Set pods',
    limit: limitOf('dist/collections/index.js'),
  },
  {
    name: 'rocket-state/collections/react',
    holds: 'The same, plus the rows of <Satellite.Each> over a Map or a Set',
    limit: limitOf('dist/collections/react/index.js'),
  },
];
</script>

<template>
  <div class="table-scroll">
    <table>
      <thead>
        <tr>
          <th>Import</th>
          <th>What is in it</th>
          <th>Limit enforced in CI (gzip)</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in ROWS" :key="row.name">
          <td class="rs-size-entry"><code>{{ row.name }}</code></td>
          <td>{{ row.holds }}</td>
          <td>{{ row.limit }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.rs-size-entry {
  white-space: nowrap;
}
</style>
