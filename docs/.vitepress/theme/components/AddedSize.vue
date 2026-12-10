<script setup lang="ts">
/**
 * One measured figure for a sentence: what Rocket State adds to the benchmark
 * app, in gzip kilobytes, read from the benchmark report. `<AddedSize />` gives
 * "5.56 KB"; `<AddedSize smaller />` gives how many of the libraries measured
 * add less.
 */
import comparison from '@benchmarks/comparison.json';

const props = defineProps<{ smaller?: boolean }>();

interface Added {
  app: string;
  gzipBytes: number;
}

const added = ((comparison as { addedSize?: Added[] }).addedSize ?? []) as Added[];
const ours = added.find((entry) => entry.app === 'rocket-keyed');
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const smallerCount =
  ours === undefined ? 0 : added.filter((entry) => entry.gzipBytes < ours.gzipBytes).length;

const text = props.smaller
  ? (NUMBER_WORDS[smallerCount] ?? String(smallerCount))
  : ours === undefined
    ? ''
    : `${(ours.gzipBytes / 1024).toFixed(2)} KB`;
</script>

<template>
  <span>{{ text }}</span>
</template>
