<script setup lang="ts">
/**
 * What goes under a benchmark table on which Rocket State is not first: why the
 * difference is small, and what the reader gets in return for it. One note per
 * test, written here; `<BenchRaces>` shows a note only while its test is one
 * Rocket State does not lead, so a note can never sit under a table it leads.
 * The figures in the notes are read from the benchmark report.
 */
import { withBase } from 'vitepress';
import AddedSize from './AddedSize.vue';
import BenchGap from './BenchGap.vue';

defineProps<{ metric: string }>();

/** The tests that have a note. A test without one gets none, whatever its result. */
const NOTED = [
  '21_ready-memory',
  '32_startup-bt',
  '33_startup-mainthreadcost',
  '31_startup-ci',
  '43_first-paint',
  '34_startup-totalbytes',
  'added-size',
];

/** Every library is within the noise of Rocket State on these: where it stands is chance. */
const TIED_WITHIN_NOISE = ['32_startup-bt', '33_startup-mainthreadcost'];
</script>

<template>
  <aside v-if="NOTED.includes(metric)" class="rs-bench-note">
    <template v-if="metric === '21_ready-memory'">
      <p>
        <b>Why the gap is small</b>
        Before the app holds anything, this measures each library's own code in memory. Rocket
        State's is <BenchGap metric="21_ready-memory" /> more than the lightest.
      </p>
      <p>
        <b>What you get in return</b>
        The moment there is data, it uses the least of all nine: every other memory chart here.
      </p>
    </template>

    <template v-else-if="TIED_WITHIN_NOISE.includes(metric)">
      <p>
        <b>Why the gap is small</b>
        Every library is within the noise of Rocket State on this measurement, so where Rocket
        State stands here changes from run to run.
      </p>
      <p>
        <b>What it costs you</b>
        Nothing. This is a tie.
      </p>
    </template>

    <template v-else-if="metric === '31_startup-ci'">
      <p>
        <b>Why the gap is small</b>
        This figure is simulated from the uncompressed size of the bundle and moves in steps of
        about 150 ms, so several libraries share each step.
      </p>
      <p>
        <b>What you get in return</b>
        The bytes behind that step are the engine that leads the speed tests above.
      </p>
    </template>

    <template v-else-if="metric === '43_first-paint'">
      <p>
        <b>Why the gap is small</b>
        The benchmark's server compresses the bundle on every request, so first paint follows
        bytes: <BenchGap metric="43_first-paint" /> here, once per page load.
      </p>
      <p>
        <b>What you get in return</b>
        Every interaction after the load, which is where Rocket State is fastest.
      </p>
    </template>

    <template v-else-if="metric === '34_startup-totalbytes'">
      <p>
        <b>Why the gap is small</b>
        This is the whole app, React included. Rocket State's part of it is <AddedSize />.
      </p>
      <p>
        <b>What you get in return</b>
        Per-field tracking, list rows that do not subscribe, computed pods and hydration that needs
        no setup, with no dependency.
      </p>
    </template>

    <template v-else>
      <p>
        <b>Why the gap is small</b>
        <AddedSize /> is paid once per page load, and you ship only the entry points you import.
      </p>
      <p>
        <b>What you get in return</b>
        The engine that leads the speed and memory tests: per-field tracking, list rows that do
        not subscribe, computed pods and hydration that needs no setup.
      </p>
    </template>

    <!-- A tie is no choice, so it has nothing to link to -->
    <a v-if="!TIED_WITHIN_NOISE.includes(metric)" :href="withBase('/why/trade-offs#bytes')">
      Why we chose this
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
    </a>
  </aside>
</template>
