<script setup lang="ts">
/**
 * Benchmark tests on a doc page, drawn as the home page draws them: each a race
 * in which every bar grows at one speed and stops at its measured figure, with
 * Rocket State's row lit. Two to a row; a single one takes the width. Under a
 * table Rocket State does not lead is a note saying why (`BenchNote.vue`).
 * `<BenchRaces :tests="[['04_select1k', 'Select one row of 1,000'], ...]" />`,
 * or `added-size` for what each library adds in bytes.
 */
import { computed, ref, watch } from 'vue';
import BenchRace from '../landing/bench/BenchRace.vue';
import type { BenchTable } from '../landing/bench/benchTables';
import BenchNote from './BenchNote.vue';
import { usePrefersReducedMotion, useInView } from './useInView';
import { buildAddedSizeTable, buildRaceTable } from './raceTables';

const props = defineProps<{ tests: Array<[metricId: string, title: string]> }>();

const root = ref<HTMLElement>();
const isInView = useInView(root, 0.2);
const prefersReducedMotion = usePrefersReducedMotion();
/** Once the charts have come on screen their races may run, and they run once. */
const hasBeenSeen = ref(false);

const tables = computed<BenchTable[]>(() =>
  props.tests.flatMap(([metricId, title]) => {
    const table =
      metricId === 'added-size' ? buildAddedSizeTable(title) : buildRaceTable(metricId, title);
    return table === undefined ? [] : [table];
  }),
);

watch(
  isInView,
  (isSeen) => {
    if (isSeen) {
      hasBeenSeen.value = true;
    }
  },
  { immediate: true },
);
</script>

<template>
  <div ref="root" class="rs-visual vp-raw rs-races" :class="{ 'is-single': tables.length === 1 }">
    <div v-for="(table, index) in tables" :key="table.id" class="rs-races-cell">
      <BenchRace
        :table="table"
        :is-running="hasBeenSeen"
        :is-on-show="isInView"
        :is-instant="prefersReducedMotion"
        :starts-finished="false"
        :starts-after="index * 120"
      />
      <!-- A table Rocket State does not lead says under it why that is small, and what it buys -->
      <BenchNote v-if="!table.contenders[0]?.isRocket" :metric="table.id" />
    </div>
  </div>
</template>
