<script setup lang="ts">
/**
 * Where Rocket State stands against each library across all sixteen benchmark
 * metrics, including every metric where it is behind. Read from the file the
 * benchmark report writes, so it can only say what was measured.
 */
import { computed } from 'vue';
import comparison from '@benchmarks/comparison.json';

interface Metric {
  name: string;
  libraries: Record<string, { result: { verdict: string; ratio?: number } }>;
}

interface Library {
  id: string;
  label: string;
  note?: string;
}

const rows = computed(() =>
  (comparison.libraries as unknown as Library[]).map((library) => {
    const results = (comparison.metrics as unknown as Metric[]).map((metric) => ({
      name: metric.name,
      ...metric.libraries[library.id].result,
    }));
    const count = (verdict: string): number =>
      results.filter((result) => result.verdict === verdict).length;
    const list = (verdict: string): string[] =>
      results
        .filter((result) => result.verdict === verdict)
        .map((result) => `${result.name} (${(result.ratio ?? 0).toFixed(2)}x)`);
    return {
      label: library.label + (library.note === undefined ? '' : ` (${library.note})`),
      ahead: count('ahead'),
      withinNoise: count('ahead (within noise)'),
      tied: count('tied'),
      behindWithinNoise: list('behind (within noise)'),
      behind: list('behind'),
    };
  }),
);
</script>

<template>
  <div class="table-scroll">
    <table class="rs-verdicts">
      <thead>
        <tr>
          <th>Against</th>
          <th>Ahead</th>
          <th>Ahead, within noise</th>
          <th>Tied</th>
          <th>Behind, within noise</th>
          <th>Behind</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.label">
          <td>{{ row.label }}</td>
          <td>{{ row.ahead }}</td>
          <td>{{ row.withinNoise }}</td>
          <td>{{ row.tied }}</td>
          <td>{{ row.behindWithinNoise.length === 0 ? 'none' : row.behindWithinNoise.join('; ') }}</td>
          <td>{{ row.behind.length === 0 ? 'none' : row.behind.join('; ') }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
