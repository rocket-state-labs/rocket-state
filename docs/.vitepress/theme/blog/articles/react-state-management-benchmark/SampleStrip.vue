<script setup lang="ts">
/**
 * Every sample of one row, a lane for each library on one shared time axis: a dot for each
 * sample, in the order it was measured (spread down its lane), then each library's mean and its
 * 95% interval, then Rocket State's slowest sample against the fastest of every other app. Read
 * from the stored run (`read-results.mjs`); nothing is ranked but by its own numbers.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { labelOfApp, ROCKET_APP, SPREADS, STRIP, STRIP_ROW } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LEFT = 104;
const RIGHT = 628;
const LANE = 30;
const TOP = 12;

const apps = Object.keys(STRIP);
const everySample = Object.values(STRIP).flat();
const axisFrom = Math.floor(Math.min(...everySample) / 50) * 50;
const axisTo = Math.ceil(Math.max(...everySample) / 50) * 50;
const xOf = (milliseconds: number) => LEFT + ((milliseconds - axisFrom) / (axisTo - axisFrom)) * (RIGHT - LEFT);
const ticks = Array.from({ length: (axisTo - axisFrom) / 50 + 1 }, (_unused, index) => axisFrom + index * 50);

/** A sample's height in its lane: spread by its place in the order measured, so none hides another. */
const spreadOf = (index: number, count: number) => 5 + ((index * 7919) % count) / count * (LANE - 12);

const rocketSlowest = Math.max(...STRIP[ROCKET_APP]);
const othersFastest = apps
  .filter((app) => app !== ROCKET_APP)
  .map((app) => ({ app, fastest: Math.min(...STRIP[app]) }))
  .reduce((best, current) => (current.fastest < best.fastest ? current : best));

const laneY = (index: number) => TOP + index * LANE;
const height = TOP + apps.length * LANE + 34;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg :viewBox="`0 0 640 ${height}`" role="img" :aria-label="data.alt" class="bench-strip">
      <g v-for="tick in ticks" :key="tick">
        <line class="ss-grid" :x1="xOf(tick)" :x2="xOf(tick)" :y1="TOP - 4" :y2="TOP + apps.length * LANE" />
        <text class="ss-tick" :x="xOf(tick)" :y="TOP + apps.length * LANE + 16" text-anchor="middle">{{ tick }} ms</text>
      </g>
      <g v-for="(app, laneIndex) in apps" :key="app" class="ss-lane" :class="{ 'is-ours': app === ROCKET_APP }">
        <text class="ss-name" x="0" :y="laneY(laneIndex) + LANE / 2 + 4">{{ labelOfApp(app) }}</text>
        <circle
          v-for="(sample, index) in STRIP[app]"
          :key="index"
          class="ss-dot"
          :class="{ 'is-raining': step === 0 }"
          :style="{ animationDelay: `${laneIndex * 90 + index * 3}ms` }"
          :cx="xOf(sample)"
          :cy="laneY(laneIndex) + spreadOf(index, STRIP[app].length)"
          r="1.7"
        />
        <g class="ss-mean" :class="{ 'is-shown': step >= 1 }">
          <line
            :x1="xOf(SPREADS[STRIP_ROW][app].mean - SPREADS[STRIP_ROW][app].ci95)"
            :x2="xOf(SPREADS[STRIP_ROW][app].mean + SPREADS[STRIP_ROW][app].ci95)"
            :y1="laneY(laneIndex) + LANE - 3"
            :y2="laneY(laneIndex) + LANE - 3"
            class="ss-interval"
          />
          <line
            :x1="xOf(SPREADS[STRIP_ROW][app].mean)"
            :x2="xOf(SPREADS[STRIP_ROW][app].mean)"
            :y1="laneY(laneIndex) + 2"
            :y2="laneY(laneIndex) + LANE - 1"
            class="ss-mean-line"
          />
        </g>
      </g>
      <g class="ss-compare" :class="{ 'is-shown': step >= 2 }">
        <line
          :x1="xOf(rocketSlowest)"
          :x2="xOf(othersFastest.fastest)"
          :y1="TOP - 4"
          :y2="TOP - 4"
          class="ss-gap"
        />
        <circle :cx="xOf(rocketSlowest)" :cy="TOP - 4" r="3.5" class="ss-end is-ours" />
        <circle :cx="xOf(othersFastest.fastest)" :cy="TOP - 4" r="3.5" class="ss-end" />
        <text :x="(xOf(rocketSlowest) + xOf(othersFastest.fastest)) / 2" :y="TOP - 9" text-anchor="middle" class="ss-gap-text">
          {{ `our slowest ${rocketSlowest.toFixed(2)} ms, their fastest ${othersFastest.fastest.toFixed(2)} ms` }}
        </text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rv-stage svg.bench-strip {
  overflow: visible;
}

.ss-grid {
  stroke: var(--rs-border);
  stroke-dasharray: 2 4;
}

.rv-stage svg .ss-tick {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ss-name {
  font-family: var(--rs-font-body);
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .ss-lane.is-ours .ss-name {
  font-weight: 600;
  fill: var(--rs-orange-deep);
}

.ss-dot {
  fill: var(--rs-text-faint);
  opacity: 0.55;
}

.ss-dot.is-raining {
  animation: ss-rain 0.5s ease-out both;
}

@keyframes ss-rain {
  from {
    opacity: 0;
  }
}

.ss-lane.is-ours .ss-dot {
  fill: var(--rs-orange);
}

.ss-lane.is-ours .ss-dot {
  opacity: 0.8;
}

.ss-mean {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.ss-mean.is-shown {
  opacity: 1;
}

.ss-mean-line {
  stroke: var(--rs-text);
  stroke-width: 2;
}

.ss-lane.is-ours .ss-mean-line {
  stroke: var(--rs-orange-deep);
}

.ss-interval {
  stroke: var(--rs-text);
  stroke-width: 4;
  stroke-linecap: round;
}

.ss-compare {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.ss-compare.is-shown {
  opacity: 1;
}

.ss-gap {
  stroke: var(--rs-orange);
  stroke-width: 1.4;
  stroke-dasharray: 3 3;
}

.ss-end {
  fill: var(--rs-text);
}

.ss-end.is-ours {
  fill: var(--rs-orange);
}

.rv-stage svg .ss-gap-text {
  font-size: 10px;
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .ss-mean,
  .ss-compare {
    transition: none;
  }

  .ss-dot.is-raining {
    animation: none;
  }
}
</style>
