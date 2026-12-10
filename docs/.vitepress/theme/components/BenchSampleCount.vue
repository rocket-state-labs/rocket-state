<script setup lang="ts">
/**
 * How many samples of each timed operation the published benchmark run took.
 * Read from the file the benchmark report writes, so the pages can never state
 * a count the run did not take.
 */
import comparison from '@benchmarks/comparison.json';

interface TimedMetric {
  kind: string;
  rocket?: { count?: number };
}

const metrics = comparison.metrics as unknown as TimedMetric[];
// Every timed operation takes the same number of samples; "select row" takes ten more
const firstTimedMetric = metrics.find((metric) => metric.kind === 'duration');
const sampleCount = firstTimedMetric?.rocket?.count ?? 0;
</script>

<template>
  <span>{{ sampleCount }}</span>
</template>
