<script setup lang="ts">
/**
 * Where one 0 can come from, as a sketch: the chain from a click to the badge on screen, the five
 * bugs of the article at the links where each sits, what a screenshot sees (the last link alone)
 * and where the server's tools read (the links in the middle). Every part is in place from the
 * first frame; a step only lights, dims or shows it.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { BUG_NAMES, BUGS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LINKS = ['click', 'handler', 'dispatch', 'reducer', 'store', 'selector', 'screen'];
const WIDTH = 78;
const GAP = 15;
const TOP = 78;
const HEIGHT = 48;
const xOf = (index: number) => 2 + index * (WIDTH + GAP);
const middleOf = (index: number) => xOf(index) + WIDTH / 2;

/** Where each bug sits: under a link, or between two (its place along the chain, from 0). */
const PLACES: Array<{ at: number; text: string }> = [
  { at: 1, text: 'handler' },
  { at: 2, text: 'action type' },
  { at: 3, text: 'reducer' },
  { at: 4.5, text: 'state shape' },
  { at: 6, text: 'badge' },
];
const markers = BUG_NAMES.map((name, index) => ({
  name,
  number: index + 1,
  x: middleOf(0) + PLACES[index].at * (WIDTH + GAP),
  text: PLACES[index].text,
}));

const shownBadge = BUGS.noDispatch.badge;

function linkState(step: number, index: number): string {
  if (step === 0) return 'is-lit';
  if (step === 1) return index === LINKS.length - 1 ? 'is-lit' : 'is-dim';
  if (step === 3) return index >= 2 ? 'is-lit' : '';
  return index === LINKS.length - 1 ? 'is-lit' : '';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="fc-chain" viewBox="0 0 640 232" role="img" :aria-label="data.alt">
      <!-- Where the tools read: the links from dispatch to the store -->
      <g class="fc-reach" :class="{ 'is-shown': step === 3 }">
        <path :d="`M${xOf(2)} 52 v-8 h${xOf(4) + WIDTH - xOf(2)} v8`" />
        <text :x="(xOf(2) + xOf(4) + WIDTH) / 2" y="32" text-anchor="middle">status · wait_for_event · get_state</text>
      </g>

      <!-- What a screenshot sees: the last link alone -->
      <g class="fc-shot" :class="{ 'is-shown': step >= 1, 'is-quiet': step === 3 }">
        <rect :x="xOf(6) - 6" :y="TOP - 8" :width="WIDTH + 12" :height="HEIGHT + 16" rx="12" />
        <text :x="xOf(6) + WIDTH + 4" y="58" text-anchor="end">what a screenshot sees</text>
      </g>

      <!-- The chain -->
      <line
        v-for="index in LINKS.length - 1"
        :key="`wire-${index}`"
        class="fc-wire"
        :class="linkState(step, index)"
        :style="{ '--fc-order': index }"
        :x1="xOf(index - 1) + WIDTH"
        :x2="xOf(index)"
        :y1="TOP + HEIGHT / 2"
        :y2="TOP + HEIGHT / 2"
      />
      <g
        v-for="(link, index) in LINKS"
        :key="link"
        class="fc-link"
        :class="linkState(step, index)"
        :style="{ '--fc-order': index }"
      >
        <rect class="fc-box" :x="xOf(index)" :y="TOP" :width="WIDTH" :height="HEIGHT" rx="10" />
        <template v-if="index < LINKS.length - 1">
          <text class="fc-name" :x="middleOf(index)" :y="TOP + HEIGHT / 2 + 5" text-anchor="middle">{{ link }}</text>
        </template>
        <template v-else>
          <text class="fc-small" :x="xOf(index) + 12" :y="TOP + 18">screen</text>
          <text class="fc-name" :x="xOf(index) + 12" :y="TOP + 38">Cart</text>
          <circle class="fc-badge" :cx="xOf(index) + 58" :cy="TOP + 33" r="11" />
          <text class="fc-badge-text" :x="xOf(index) + 58" :y="TOP + 37.5" text-anchor="middle">{{ shownBadge }}</text>
        </template>
      </g>

      <!-- The five bugs, each where it sits -->
      <g
        v-for="marker in markers"
        :key="marker.name"
        class="fc-marker"
        :class="{ 'is-shown': step >= 2, 'is-quiet': step === 3 }"
        :style="{ '--fc-order': marker.number }"
      >
        <line class="fc-tick" :x1="marker.x" :x2="marker.x" :y1="TOP + HEIGHT + 4" :y2="TOP + HEIGHT + 30" />
        <circle :cx="marker.x" :cy="TOP + HEIGHT + 44" r="12" />
        <text class="fc-number" :x="marker.x" :y="TOP + HEIGHT + 48.5" text-anchor="middle">{{ marker.number }}</text>
        <text class="fc-place" :x="marker.x" :y="TOP + HEIGHT + 76" text-anchor="middle">{{ marker.text }}</text>
        <text class="fc-bug" :x="marker.x" :y="TOP + HEIGHT + 92" text-anchor="middle">{{ marker.name }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.fc-chain .fc-box {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-width: 1;
  transition:
    stroke 0.35s ease calc(var(--fc-order) * 90ms),
    fill 0.35s ease calc(var(--fc-order) * 90ms);
}

.fc-link {
  transition: opacity 0.4s ease;
}

.fc-link.is-lit .fc-box {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  fill: var(--rs-orange-soft);
}

.fc-link.is-dim,
.fc-wire.is-dim {
  opacity: 0.32;
}

.fc-wire {
  stroke: var(--rs-border-strong);
  stroke-width: 1.4;
  transition:
    stroke 0.35s ease calc(var(--fc-order) * 90ms),
    opacity 0.4s ease;
}

.fc-wire.is-lit {
  stroke: var(--rs-orange);
}

.fc-chain .fc-name {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
}

.fc-chain .fc-small,
.fc-chain .fc-place,
.fc-shot text {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.fc-badge {
  fill: var(--rs-text);
}

.fc-chain .fc-badge-text {
  font-family: var(--rs-font-display);
  font-size: 12px;
  font-weight: 700;
  fill: var(--rs-paper);
}

.fc-shot rect {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.2;
  stroke-dasharray: 4 4;
}

.fc-shot,
.fc-reach,
.fc-marker {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.fc-shot.is-shown,
.fc-reach.is-shown,
.fc-marker.is-shown {
  opacity: 1;
}

.fc-marker.is-shown {
  transition-delay: calc(var(--fc-order) * 160ms);
}

.fc-shot.is-quiet,
.fc-marker.is-quiet {
  opacity: 0.45;
  transition-delay: 0ms;
}

.fc-reach path {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 2;
}

.fc-chain .fc-reach text {
  font-size: 11.5px;
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.fc-tick {
  stroke: var(--rs-accent);
  stroke-width: 1.4;
  stroke-dasharray: 3 3;
}

.fc-marker circle {
  fill: var(--rs-paper);
  stroke: var(--rs-accent);
  stroke-width: 1.5;
}

.fc-chain .fc-number {
  font-family: var(--rs-font-display);
  font-size: 12px;
  font-weight: 700;
  fill: var(--rs-accent);
}

.fc-chain .fc-bug {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}
</style>
