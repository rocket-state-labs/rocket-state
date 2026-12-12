<script setup lang="ts">
/**
 * The checkout's events on one clock: a lane per label (the broadcast, the account, the cart, the
 * quote's cache, the checkout machine) at the milliseconds the server stamped. The first PAY is
 * hollow (it changed nothing), and it falls inside the quote's fetch; the second PAY, after the
 * quote, moves the flow on. Every time is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import { DEFAULT, FIRST_PAY, QUOTE_FETCH, QUOTE_SUCCESS, SECOND_PAY, eventsOf, labelOf, sourceOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const LEFT = 110;
const RIGHT = 624;
const LANES = [
  { id: 'broadcast', name: 'broadcast', y: 30 },
  { id: 'Account', name: 'Account', y: 76 },
  { id: 'Cart', name: 'Cart', y: 122 },
  { id: 'Queries', name: 'Queries', y: 168 },
  { id: 'Checkout', name: 'Checkout', y: 214 },
];
const TICKS_Y = 262;

/** The machine's own bookkeeping is left out, as in the article's table. */
const shown = eventsOf(DEFAULT).filter((event) => !['xstate.init', 'xstate.promise.resolve'].includes(event.action?.type ?? ''));
const last = Math.max(...shown.map((event) => event.msSinceSessionStart));
const to = Math.ceil((last + 1) / 500) * 500;
const xOf = (ms: number) => LEFT + (ms / to) * (RIGHT - LEFT);
const ticks = [0, 1, 2, 3, 4].map((index) => ({ x: xOf((to / 4) * index), label: inWords((to / 4) * index) }));
const laneOf = (event: (typeof shown)[number]) => (sourceOf(event) === 'broadcast' ? 'broadcast' : labelOf(event));
const yOf = (event: (typeof shown)[number]) => LANES.find((lane) => lane.id === laneOf(event))?.y ?? 0;

/** Two events of a lane in the same few pixels are set side by side, in their order. */
const placed = (() => {
  const lastX = new Map<string, number>();
  return shown.map((event) => {
    const lane = laneOf(event);
    const previous = lastX.get(lane);
    const x = previous === undefined ? xOf(event.msSinceSessionStart) : Math.max(xOf(event.msSinceSessionStart), previous + 14);
    lastX.set(lane, x);
    return { event, x, y: yOf(event), isHollow: (event.changes ?? []).length === 0 && sourceOf(event) !== 'broadcast' };
  });
})();
const xOfEvent = (event: (typeof shown)[number]) => placed.find((entry) => entry.event === event)?.x ?? 0;
const firstPayX = xOfEvent(FIRST_PAY);
const secondPayX = xOfEvent(SECOND_PAY);
const fetchX = xOfEvent(QUOTE_FETCH);
const successX = xOfEvent(QUOTE_SUCCESS);
const queriesY = LANES[3].y;
const checkoutY = LANES[4].y;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 272" role="img" :aria-label="data.alt">
        <line v-for="tick in ticks" :key="`grid-${tick.x}`" class="rc-grid" :x1="tick.x" :x2="tick.x" y1="14" :y2="TICKS_Y - 16" />
        <g v-for="lane in LANES" :key="lane.id">
          <text class="rc-lane-name" x="0" :y="lane.y + 4">{{ lane.name }}</text>
          <line class="rc-lane-line" :class="{ 'is-thin': lane.id === 'broadcast' }" :x1="LEFT" :x2="RIGHT" :y1="lane.y" :y2="lane.y" />
        </g>

        <rect class="cl-band" :class="{ 'is-lit': step === 2 }" :x="fetchX" :y="queriesY - 9" :width="successX - fetchX" height="18" rx="9" />
        <text class="rc-note cl-band-text" :class="{ 'is-orange': step === 2 }" :x="(fetchX + successX) / 2" :y="queriesY - 14" text-anchor="middle">fetching</text>

        <line class="cl-pay-line rc-fade" :class="{ 'is-shown': step >= 1 }" :x1="firstPayX" :x2="firstPayX" y1="18" :y2="checkoutY + 14" />

        <g v-for="entry in placed" :key="entry.event.id" class="cl-event" :class="{ 'is-hollow': entry.isHollow, 'is-first': entry.event === FIRST_PAY && step >= 1, 'is-second': entry.event === SECOND_PAY && step >= 3 }">
          <circle :cx="entry.x" :cy="entry.y" r="6.5" />
        </g>

        <text class="rc-note rc-fade" :class="{ 'is-shown': step >= 1, 'is-orange': step === 1 }" :x="firstPayX" :y="checkoutY + 30" text-anchor="middle">
          PAY: no changes
        </text>
        <text class="rc-note rc-fade" :class="{ 'is-shown': step >= 3, 'is-orange': step === 3 }" :x="secondPayX" :y="checkoutY + 30" text-anchor="middle">
          PAY: shipping → payment
        </text>

        <text v-for="tick in ticks" :key="`tick-${tick.x}`" class="rc-tick-label" :x="tick.x" :y="TICKS_Y" text-anchor="middle">{{ tick.label }}</text>
        <text class="rc-tick-label" :x="RIGHT" :y="TICKS_Y - 26" text-anchor="end">ms</text>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.rc-lane-line.is-thin {
  stroke-dasharray: 2 4;
}

.cl-band {
  fill: var(--rs-orange-soft);
  stroke: rgba(246, 130, 31, 0.4);
  stroke-dasharray: 4 3;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.cl-band.is-lit {
  fill: rgba(246, 130, 31, 0.32);
  stroke: var(--rs-orange);
}

.cl-event circle {
  fill: var(--rs-text);
  stroke: var(--rs-text);
  stroke-width: 2;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.cl-event.is-hollow circle {
  fill: var(--rs-paper);
}

.cl-event.is-first circle {
  stroke: var(--rs-orange);
  stroke-width: 3;
}

.cl-event.is-second circle {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.cl-pay-line {
  stroke: var(--rs-orange);
  stroke-width: 1.3;
  stroke-dasharray: 4 4;
}
</style>
