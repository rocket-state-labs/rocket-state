<script setup lang="ts">
/**
 * Two jobs, so a release never meets a token: the job that runs releases can only read and holds
 * no key; the job that holds the write permissions installs nothing and runs no test. Between
 * them, the results file, and a filter that keeps only the results the plan expected. Conceptual:
 * the permissions are those of the two workflows, the filter is `results.ts`, and the tiles are
 * kinds of result, not releases.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const RESULTS = [
  { text: 'a result the plan expected', isKept: true },
  { text: 'a result the plan expected', isKept: true },
  { text: 'a result outside the plan', isKept: false },
];
const LANE = { x: 0, width: 640, height: 78 };
const TEST_Y = 8;
const REPORT_Y = 196;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 312" role="img" :aria-label="data.alt" class="testing-jobs">
      <!-- test: runs releases, can only read -->
      <g class="tj-lane" :class="{ 'is-on': step === 0 }">
        <rect :x="LANE.x" :y="TEST_Y" :width="LANE.width" :height="LANE.height" rx="10" />
        <text class="tj-name" x="18" :y="TEST_Y + 30">test</text>
        <text class="tj-detail" x="18" :y="TEST_Y + 52">contents: read, and no token</text>
        <text class="tj-runs" x="300" :y="TEST_Y + 44">runs the releases, in containers</text>
        <g class="tj-key is-dark" :transform="`translate(584 ${TEST_Y + 26})`">
          <circle cx="8" cy="12" r="7" />
          <path d="M15 12 h16 M26 12 v6 M31 12 v5" />
          <line x1="-2" y1="26" x2="36" y2="-2" class="tj-strike" />
        </g>
      </g>

      <!-- The results file, and the filter on it -->
      <VisualWire d="M320 86 L320 196" :state="step >= 1 ? 'lit' : 'idle'" />
      <rect class="tj-filter" :class="{ 'is-on': step >= 1 }" x="230" y="128" width="180" height="26" rx="6" />
      <text class="tj-filter-text" x="320" y="145" text-anchor="middle">keep what the plan expected</text>
      <text class="rv-quiet" x="334" y="106">results file, one per library</text>
      <g
        v-for="(result, index) in RESULTS"
        :key="index"
        class="tj-result"
        :class="{ 'is-shown': step >= 1, 'is-dropped': !result.isKept && step >= 1 }"
        :style="{ transitionDelay: `${index * 250}ms` }"
      >
        <rect :x="index < 2 ? 18 : 438" :y="112 + (index < 2 ? index * 30 : 16)" width="190" height="24" rx="6" />
        <text :x="index < 2 ? 30 : 450" :y="index < 2 ? 128 + index * 30 : 144">{{ result.text }}</text>
        <line v-if="!result.isKept" class="tj-strike" x1="438" y1="140" x2="628" y2="140" />
      </g>
      <text class="tj-dropped" :class="{ 'is-shown': step >= 1 }" x="533" y="170" text-anchor="middle">not in the plan: dropped</text>

      <!-- report: holds the key, runs nothing of a release -->
      <g class="tj-lane" :class="{ 'is-on': step === 2 }">
        <rect :x="LANE.x" :y="REPORT_Y" :width="LANE.width" :height="LANE.height" rx="10" />
        <text class="tj-name" x="18" :y="REPORT_Y + 30">report</text>
        <text class="tj-detail" x="18" :y="REPORT_Y + 52">contents and pull requests: write</text>
        <text class="tj-runs" x="300" :y="REPORT_Y + 44">installs nothing, runs no test</text>
        <g class="tj-key" :class="{ 'is-on': step === 2 }" :transform="`translate(584 ${REPORT_Y + 26})`">
          <circle cx="8" cy="12" r="7" />
          <path d="M15 12 h16 M26 12 v6 M31 12 v5" />
        </g>
      </g>
      <VisualWire d="M320 274 L320 286" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <g class="tj-pull" :class="{ 'is-shown': step >= 2 }">
        <rect x="244" y="286" width="152" height="22" rx="11" />
        <text x="320" y="301" text-anchor="middle">a pull request</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tj-lane rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.tj-lane.is-on rect {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .tj-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .tj-detail {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .tj-runs {
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  fill: var(--rs-text);
}

.tj-key circle,
.tj-key path {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke 0.3s ease;
}

.tj-key.is-on circle,
.tj-key.is-on path {
  stroke: var(--rs-orange);
}

.tj-key.is-dark {
  opacity: 0.5;
}

.tj-strike {
  stroke: var(--rs-text-muted);
  stroke-width: 1.6;
}

.tj-filter {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.3s ease;
}

.tj-filter.is-on {
  stroke: var(--rs-text);
}

.rv-stage svg .tj-filter-text {
  font-size: 9.5px;
  fill: var(--rs-text);
}

.tj-result {
  opacity: 0.2;
  transition: opacity 0.4s ease;
}

.tj-result.is-shown {
  opacity: 1;
}

.tj-result.is-dropped {
  opacity: 0.55;
}

.tj-result rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.tj-result.is-dropped rect {
  fill: var(--rs-paper);
  stroke: var(--rs-text-faint);
  stroke-dasharray: 3 3;
}

.rv-stage svg .tj-result text {
  font-size: 9.5px;
  fill: var(--rs-text);
}

.rv-stage svg .tj-dropped {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.rv-stage svg .tj-dropped.is-shown {
  opacity: 1;
}

.tj-pull {
  opacity: 0.2;
  transition: opacity 0.4s ease;
}

.tj-pull.is-shown {
  opacity: 1;
}

.tj-pull rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .tj-pull text {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .tj-lane rect,
  .tj-key circle,
  .tj-key path,
  .tj-filter,
  .tj-result,
  .tj-pull,
  .rv-stage svg .tj-dropped {
    transition: none;
  }
}
</style>
