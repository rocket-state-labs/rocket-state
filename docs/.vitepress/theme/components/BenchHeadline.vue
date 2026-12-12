<script setup lang="ts">
/**
 * The benchmark's result in four figures, for the top of a page. Each is counted
 * from the file the benchmark report writes: how many speed and memory tests
 * Rocket State has the lowest figure on, against how many libraries, from how
 * many measured runs. The whole result, test by test, is on /why/speed.
 */
import { computed } from 'vue';
import { againstTheNextBest, BENCH_LIBRARY_IDS, countLed, samplesPerTest } from './benchHeadline';

const props = withDefaults(defineProps<{ show?: 'case' | 'scorecard' }>(), { show: 'scorecard' });

interface Figure {
  value: string;
  label: string;
}

const figures = computed<Figure[]>(() => {
  const speed = countLed('duration');
  const memory = countLed('memory');
  const samples = samplesPerTest();
  const led: Figure = { value: `${speed.led} of ${speed.total}`, label: 'speed tests where it is the fastest' };
  const against: Figure = { value: String(BENCH_LIBRARY_IDS.length), label: 'state libraries it was measured against' };
  if (props.show === 'scorecard') {
    return [
      led,
      { value: `${memory.led} of ${memory.total}`, label: 'memory tests where it uses the least' },
      against,
      { value: samples === undefined ? '' : String(samples), label: 'measured runs behind every bar' },
    ].filter((figure) => figure.value !== '');
  }
  // The case for it: the count, and the two widest leads over the next best library
  const list = againstTheNextBest('07_create10k');
  const heap = againstTheNextBest('22_run-memory');
  return [
    led,
    list !== undefined && list > 1
      ? { value: `${list.toFixed(1)}×`, label: 'faster than the next fastest at creating 10,000 rows' }
      : undefined,
    heap !== undefined && heap > 1
      ? { value: `${Math.round((1 - 1 / heap) * 100)}%`, label: 'less memory than the next lightest, with 1,000 rows' }
      : undefined,
    against,
  ].filter((figure): figure is Figure => figure !== undefined);
});
</script>

<template>
  <dl class="rs-figures">
    <div v-for="figure in figures" :key="figure.label">
      <dt>{{ figure.value }}</dt>
      <dd>{{ figure.label }}</dd>
    </div>
  </dl>
</template>
