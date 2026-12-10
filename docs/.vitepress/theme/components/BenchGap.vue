<script setup lang="ts">
/**
 * One measured gap for a sentence: how far Rocket State's figure on a test is
 * from the lowest figure of the other libraries, read from the benchmark report.
 * `<BenchGap metric="43_first-paint" />` gives, say, "29 ms".
 */
import comparison from '@benchmarks/comparison.json';

const props = defineProps<{ metric: string }>();

interface Metric {
  id: string;
  unit: string;
  rocket?: { mean: number };
  libraries: Record<string, { stat?: { mean: number } }>;
}

const metric = (comparison.metrics as unknown as Metric[]).find((other) => other.id === props.metric);
const others = Object.values(metric?.libraries ?? {}).flatMap((library) =>
  library.stat === undefined ? [] : [library.stat.mean],
);
const gap =
  metric?.rocket === undefined || others.length === 0
    ? undefined
    : metric.rocket.mean - Math.min(...others);
/** "29 ms"; a part of a megabyte is said in kilobytes ("36 KB"), so it is never "0 MB". */
function describe(distance: number, unit: string): string {
  if (unit === 'MB' && distance < 1) {
    return `${Math.round(distance * 1024)} KB`;
  }
  return `${Math.round(distance)} ${unit}`;
}

const text = gap === undefined ? '' : describe(Math.abs(gap), metric?.unit ?? '');
</script>

<template>
  <span>{{ text }}</span>
</template>
