<script setup lang="ts">
/**
 * The loop as a line in time: `status` plants a flag (the cursor), heartbeats tick past under
 * it, the user applies the coupon, and one `wait_for_event` arcs from the flag over everything to
 * the two events that followed, the heartbeats left out. The cursor and the events are the
 * capture's; the ticks stand for the heartbeats between them.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { BUG_WAIT } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const AXIS_Y = 150;
const FLAG_X = 60;
const CLICK_X = 336;
const TICKS = Array.from({ length: 14 }, (_, index) => 96 + index * 24);
const cards = BUG_WAIT.events.map((event, index) => ({ name: event.action?.type ?? event.type, y: 96 + index * 44 }));
const cursor = String(BUG_WAIT.args.since);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 200" role="img" :aria-label="data.alt" class="ll-drawing">
      <line class="ll-axis" x1="20" x2="420" :y1="AXIS_Y" :y2="AXIS_Y" />

      <g v-for="(x, index) in TICKS" :key="x" class="ll-tick" :class="{ 'is-shown': step >= 1 }" :style="{ '--ll-order': index }">
        <line :x1="x" :x2="x" :y1="AXIS_Y - 7" :y2="AXIS_Y + 7" />
      </g>
      <text class="ll-ticks-note" :class="{ 'is-shown': step >= 1 }" x="420" :y="AXIS_Y + 24" text-anchor="end">ui/heartbeat, every 50 ms</text>

      <g class="ll-flag">
        <line :x1="FLAG_X" :x2="FLAG_X" :y1="AXIS_Y" :y2="AXIS_Y - 44" />
        <path :d="`M${FLAG_X} ${AXIS_Y - 44} l22 7 l-22 7 z`" />
        <text :x="FLAG_X - 40" :y="AXIS_Y + 24">status</text>
        <text class="ll-cursor" :x="FLAG_X - 40" :y="AXIS_Y + 40">cursor {{ cursor }}</text>
      </g>

      <g class="ll-click" :class="{ 'is-shown': step >= 2 }">
        <circle :cx="CLICK_X" :cy="AXIS_Y" r="9" />
        <text :x="CLICK_X" :y="AXIS_Y - 18" text-anchor="middle">coupon applied</text>
      </g>

      <path class="ll-arc" :class="{ 'is-shown': step >= 3 }" :d="`M${FLAG_X + 22} ${AXIS_Y - 44} C 200 40 380 40 452 ${cards[0].y + 4}`" />
      <text class="ll-arc-name" :class="{ 'is-shown': step >= 3 }" x="270" y="44" text-anchor="middle">wait_for_event, except heartbeat</text>

      <g v-for="(card, index) in cards" :key="card.name" class="ll-card" :class="{ 'is-shown': step >= 2, 'is-lit': step >= 3 }" :style="{ '--ll-order': index }">
        <rect x="452" :y="card.y" width="184" height="34" rx="8" />
        <text x="466" :y="card.y + 21">{{ card.name }}</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.ll-axis {
  stroke: var(--rs-border-strong);
  stroke-width: 2;
}

.ll-tick line {
  stroke: var(--rs-text-ghost);
  stroke-width: 1.5;
}

.ll-tick,
.ll-ticks-note,
.ll-click,
.ll-arc,
.ll-arc-name,
.ll-card {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.ll-tick {
  transition-delay: calc(var(--ll-order) * 50ms);
}

.ll-card {
  transition-delay: calc(var(--ll-order) * 160ms + 250ms);
}

.ll-tick.is-shown {
  opacity: 0.7;
}

.ll-ticks-note.is-shown,
.ll-click.is-shown,
.ll-arc.is-shown,
.ll-arc-name.is-shown,
.ll-card.is-shown {
  opacity: 1;
}

.rv-stage svg .ll-ticks-note {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.ll-flag line {
  stroke: var(--rs-text);
  stroke-width: 1.5;
}

.ll-flag path {
  fill: var(--rs-orange);
}

.rv-stage svg .ll-flag text {
  font-size: 11px;
  font-weight: 600;
}

.rv-stage svg .ll-flag .ll-cursor {
  font-size: 9.5px;
  font-weight: 400;
  fill: var(--rs-text-faint);
}

.ll-click circle {
  fill: var(--rs-orange);
  stroke: var(--rs-paper);
  stroke-width: 3;
}

.rv-stage svg .ll-click text {
  font-size: 11px;
  fill: var(--rs-orange-deep);
}

.ll-arc {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.6;
  stroke-dasharray: 5 4;
}

.rv-stage svg .ll-arc-name {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.ll-card rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.ll-card.is-lit rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .ll-card text {
  font-size: 11.5px;
}

@media (prefers-reduced-motion: reduce) {
  .ll-tick,
  .ll-ticks-note,
  .ll-click,
  .ll-arc,
  .ll-arc-name,
  .ll-card,
  .ll-card rect {
    transition: none;
  }
}
</style>
