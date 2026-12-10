<script setup lang="ts">
/**
 * What each library adds to the same app, in gzip kilobytes: the size of its
 * benchmark app minus the size of the plain React app. Read from the file the
 * benchmark report writes, so it always shows what was measured.
 */
import { computed } from 'vue';
import comparison from '@benchmarks/comparison.json';

interface AddedSize {
  label: string;
  app: string;
  gzipBytes: number;
  againstReact18: boolean;
}

const rows = computed(() => {
  const entries = ((comparison as { addedSize?: AddedSize[] }).addedSize ?? []).map((entry) => ({
    ...entry,
    kilobytes: entry.gzipBytes / 1024,
  }));
  const largest = Math.max(...entries.map((entry) => entry.kilobytes));
  return entries.map((entry) => ({
    ...entry,
    width: `${Math.max(2, (entry.kilobytes / largest) * 100)}%`,
    value: entry.kilobytes.toFixed(2),
  }));
});
</script>

<template>
  <figure class="rs-chart">
    <figcaption class="rs-chart-title">
      <span>What each library adds to the same app (KB, gzip)</span>
      <span class="rs-chart-hint">lower is better</span>
    </figcaption>
    <p v-if="rows.length === 0" class="rs-chart-empty">The apps have not been measured yet.</p>
    <ol v-else class="rs-chart-rows">
      <li v-for="row in rows" :key="row.app" :class="{ 'is-ours': row.app === 'rocket-keyed' }">
        <span class="rs-chart-label">
          {{ row.label }}<small v-if="row.againstReact18"> (on React 18.3.1)</small>
        </span>
        <span class="rs-chart-track"><span class="rs-chart-bar" :style="{ width: row.width }" /></span>
        <span class="rs-chart-value">{{ row.value }}</span>
      </li>
    </ol>
  </figure>
</template>
