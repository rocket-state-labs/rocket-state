<script setup lang="ts">
/**
 * The four layers of evidence of "The Missing Feedback Loop in AI-Assisted Software Engineering",
 * as a cross-section of an app: code, tests, the page and state, each band with a small picture of
 * what it is and the question it answers. A step lights its band; the last one, state, lights
 * orange as events stream into it. Conceptual.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const BAND_HEIGHT = 62;
const BANDS = [
  { name: 'Code', question: 'What is the program meant to do?', from: 'source, types, linter' },
  { name: 'Tests', question: 'Does a case someone wrote still behave?', from: 'test runner, build' },
  { name: 'The page', question: 'What does the user see, log and request?', from: 'browser tools, a debugger' },
  { name: 'State', question: 'Which writes changed what, in what order?', from: 'an MCP server such as ours' },
];
const CHIPS = ['search/typed', 'cart/qtyAdded', 'coupon/applied'];
const top = (index: number) => 12 + index * (BAND_HEIGHT + 8);

function bandState(step: number, index: number): string {
  if (index === step) return 'is-now';
  return index < step ? 'is-done' : 'is-later';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="loop-layers" viewBox="0 0 640 292" role="img" :aria-label="data.alt">
      <g v-for="(band, index) in BANDS" :key="band.name" class="loop-band" :class="[bandState(step, index), { 'is-state': index === 3 }]">
        <rect class="loop-band-box" x="8" :y="top(index)" width="624" :height="BAND_HEIGHT" rx="12" />
        <!-- The picture of the layer -->
        <g v-if="index === 0" class="loop-pic">
          <rect x="26" :y="top(0) + 12" width="150" height="38" rx="6" />
          <rect class="loop-ink" x="36" :y="top(0) + 20" width="62" height="5" rx="2.5" />
          <rect class="loop-ink is-accent" x="104" :y="top(0) + 20" width="40" height="5" rx="2.5" />
          <rect class="loop-ink" x="46" :y="top(0) + 30" width="94" height="5" rx="2.5" />
          <rect class="loop-ink" x="36" :y="top(0) + 40" width="50" height="5" rx="2.5" />
        </g>
        <g v-else-if="index === 1" class="loop-pic">
          <g v-for="row in 3" :key="row">
            <circle class="loop-tick" :cx="38 + (row - 1) * 46" :cy="top(1) + 31" r="10" />
            <path class="loop-tick-mark" :d="`M${33 + (row - 1) * 46} ${top(1) + 31}l3.5 3.5 6-7`" />
          </g>
          <text class="loop-pic-text" x="184" :y="top(1) + 35" text-anchor="end">3 / 3</text>
        </g>
        <g v-else-if="index === 2" class="loop-pic">
          <rect x="26" :y="top(2) + 10" width="150" height="42" rx="6" />
          <line class="loop-rule" x1="26" :y1="top(2) + 20" x2="176" :y2="top(2) + 20" />
          <text class="loop-pic-text" x="36" :y="top(2) + 38">screen</text>
          <text class="loop-pic-text" x="86" :y="top(2) + 38">console</text>
          <text class="loop-pic-text" x="138" :y="top(2) + 38">net</text>
        </g>
        <g v-else class="loop-pic">
          <rect class="loop-dark" x="26" :y="top(3) + 10" width="150" height="42" rx="6" />
          <g v-for="(chip, chipIndex) in CHIPS" :key="chip" class="loop-chip" :style="{ transitionDelay: `${chipIndex * 220}ms` }">
            <rect :x="34 + chipIndex * 46" :y="top(3) + 22" width="40" height="18" rx="9" />
            <circle :cx="44 + chipIndex * 46" :cy="top(3) + 31" r="3" />
          </g>
        </g>
        <!-- The layer, and what it answers -->
        <text class="loop-name" x="200" :y="top(index) + 26">{{ band.name }}</text>
        <text class="loop-from" x="200" :y="top(index) + 46">{{ band.from }}</text>
        <text class="loop-question" x="616" :y="top(index) + 32" text-anchor="end">{{ band.question }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.loop-layers text {
  font-family: var(--rs-font-mono);
}

.loop-band {
  transition: opacity 0.45s ease;
}

.loop-band.is-later {
  opacity: 0.3;
}

.loop-band-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.loop-band.is-now .loop-band-box {
  stroke: var(--rs-border-strong);
  fill: var(--rs-paper-tint);
}

.loop-band.is-state.is-now .loop-band-box {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.loop-pic rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.loop-pic .loop-ink {
  fill: var(--rs-text-faint);
  stroke: none;
}

.loop-pic .loop-ink.is-accent {
  fill: var(--rs-text-muted);
}

.loop-rule {
  stroke: var(--rs-border-strong);
}

.loop-tick {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: fill 0.4s ease;
}

.loop-tick-mark {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.loop-band.is-now .loop-tick {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.loop-band.is-now .loop-tick-mark {
  stroke: var(--rs-green-deep);
}

.loop-layers .loop-pic-text {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.loop-pic .loop-dark {
  fill: var(--rs-ink);
  stroke: var(--rs-border-strong);
}

.loop-chip {
  opacity: 0.25;
  transition: opacity 0.4s ease;
}

.loop-band.is-state.is-now .loop-chip {
  opacity: 1;
}

.loop-chip rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.loop-chip circle {
  fill: var(--rs-orange);
}

.loop-layers .loop-name {
  font-family: var(--rs-font-display);
  font-size: 16px;
  font-weight: 600;
  fill: var(--rs-text);
}

.loop-layers .loop-from {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.loop-layers .loop-question {
  font-size: 12px;
  fill: var(--rs-text-muted);
}

.loop-band.is-now .loop-question {
  fill: var(--rs-text);
}

.loop-band.is-state.is-now .loop-question,
.loop-band.is-state.is-now .loop-name {
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .loop-band,
  .loop-band-box,
  .loop-chip,
  .loop-tick {
    transition: none;
  }
}
</style>
