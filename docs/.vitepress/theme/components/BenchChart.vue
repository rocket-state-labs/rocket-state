<script setup lang="ts">
/**
 * One benchmark metric as horizontal bars, one per library, read from the file the
 * benchmark report writes (`benchmarks/comparison.json`). The chart cannot show a
 * number that was not measured: when the file changes, so does the chart.
 * Lower is better for every metric, so the shortest bar wins.
 */
import { computed } from 'vue';
import comparison from '@benchmarks/comparison.json';

interface Stat {
  mean: number;
  ci95: number | null;
  deterministic?: boolean;
}

interface Metric {
  id: string;
  name: string;
  unit: string;
  cpuThrottling: number;
  rocket?: Stat;
  libraries: Record<string, { stat?: Stat; result: { verdict: string; ratio?: number } }>;
}

interface Library {
  id: string;
  label: string;
  note?: string;
}

const props = defineProps<{ metric: string; title?: string }>();

const metric = computed(() =>
  (comparison.metrics as unknown as Metric[]).find((entry) => entry.id === props.metric),
);

const rows = computed(() => {
  const current = metric.value;
  if (current === undefined || current.rocket === undefined) {
    return [];
  }
  const libraries = comparison.libraries as unknown as Library[];
  const entries = [
    { label: 'Rocket State', note: undefined as string | undefined, stat: current.rocket, isOurs: true },
    ...libraries
      .map((library) => ({
        label: library.label,
        note: library.note,
        stat: current.libraries[library.id]?.stat,
        isOurs: false,
      }))
      .filter((entry): entry is typeof entry & { stat: Stat } => entry.stat !== undefined),
  ].sort((first, second) => first.stat.mean - second.stat.mean);
  const longest = Math.max(...entries.map((entry) => entry.stat.mean));
  return entries.map((entry) => ({
    ...entry,
    width: `${Math.max(2, (entry.stat.mean / longest) * 100)}%`,
    value: formatNumber(entry.stat.mean),
    interval:
      entry.stat.ci95 === null || entry.stat.deterministic === true || entry.stat.ci95 === 0
        ? ''
        : `± ${formatNumber(entry.stat.ci95)}`,
  }));
});

function formatNumber(value: number): string {
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

const heading = computed(() => {
  const current = metric.value;
  if (current === undefined) {
    return props.title ?? props.metric;
  }
  const slowdown = current.cpuThrottling > 1 ? `, ${current.cpuThrottling}x CPU slowdown` : '';
  return `${props.title ?? current.name} (${current.unit}${slowdown})`;
});
</script>

<template>
  <figure class="rs-chart">
    <figcaption class="rs-chart-title">
      <span>{{ heading }}</span>
      <span class="rs-chart-hint">lower is better</span>
    </figcaption>
    <p v-if="rows.length === 0" class="rs-chart-empty">This metric has not been measured yet.</p>
    <ol v-else class="rs-chart-rows">
      <li v-for="row in rows" :key="row.label" :class="{ 'is-ours': row.isOurs }">
        <span class="rs-chart-label">
          {{ row.label }}<small v-if="row.note"> ({{ row.note }})</small>
        </span>
        <span class="rs-chart-track"><span class="rs-chart-bar" :style="{ width: row.width }" /></span>
        <span class="rs-chart-value">{{ row.value }} <small>{{ row.interval }}</small></span>
      </li>
    </ol>
  </figure>
</template>
