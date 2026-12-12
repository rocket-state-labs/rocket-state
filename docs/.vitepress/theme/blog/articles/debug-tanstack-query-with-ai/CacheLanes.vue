<script setup lang="ts">
/**
 * The cache's events for one click, in three lanes: the tracked calls, the stock query and the
 * mutations, each event at its place in the order the server returned them, with its time under
 * it, and what the badge showed at the right. `mode: 'typo'` draws the run with the mistyped key
 * alone, and lights its events in order; `mode: 'outcomes'` stacks the typo, the lagging read and
 * the fix, one run a step. Every event is the capture's; a step only shows or lights.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import { inWords } from '../capture.ts';
import type { DrawingData } from '../../visuals/types.ts';
import { badgeOf, changedCount, FIXED, LAGGING, laneOf, RUNS, TYPO, wordsOf, type CacheEvent, type Lane } from './story.ts';

const props = defineProps<{ data: DrawingData; mode: 'typo' | 'outcomes' }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

interface Block {
  name: string;
  events: CacheEvent[];
  badge: string;
  /** What the stock lane's last event did to the count, in words. */
  verdict: string;
  isCulprit: (event: CacheEvent) => boolean;
}

const LANES: Lane[] = ['calls', 'stock', 'mutations'];
const LANE_NAMES: Record<Lane, string> = { calls: 'calls', stock: 'stock query', mutations: 'mutations' };

function verdictOf(events: CacheEvent[]): string {
  const success = events.find((event) => laneOf(event) === 'stock' && event.action?.type === 'success');
  if (success === undefined) return 'no stock event';
  const count = changedCount(success);
  return count === undefined ? 'no data change' : `${String(count.before)} → ${String(count.after)}`;
}

/** The events after the mutation was added: the click's own. */
const clickOf = (events: CacheEvent[]) => events.filter((event) => event.action?.type !== 'added');

const ALL: Block[] = [
  { name: 'typo', events: clickOf(TYPO), badge: badgeOf(RUNS.typo), verdict: verdictOf(TYPO), isCulprit: (event) => event.action?.matched === 0 },
  {
    name: 'old count',
    events: clickOf(LAGGING),
    badge: badgeOf(RUNS.lagging),
    verdict: verdictOf(LAGGING),
    isCulprit: (event) => laneOf(event) === 'stock' && event.action?.type === 'success',
  },
  { name: 'fixed', events: clickOf(FIXED), badge: badgeOf(RUNS.fixed), verdict: verdictOf(FIXED), isCulprit: () => false },
];

const blocks = computed(() => (props.mode === 'typo' ? ALL.slice(0, 1) : ALL));

const LEFT = 104;
const RIGHT = 540;
const LANE_HEIGHT = 40;
const BLOCK_HEIGHT = props.mode === 'typo' ? 3 * LANE_HEIGHT + 30 : 3 * LANE_HEIGHT + 36;
const height = computed(() => blocks.value.length * BLOCK_HEIGHT + (props.mode === 'typo' ? 6 : 0));

const xOf = (block: Block, index: number) => LEFT + ((index + 0.5) * (RIGHT - LEFT)) / block.events.length;
const yOf = (blockIndex: number, lane: Lane) => blockIndex * BLOCK_HEIGHT + 30 + LANES.indexOf(lane) * LANE_HEIGHT + LANE_HEIGHT / 2;

/** Whether an event of a block is shown at a step. */
function isShown(blockIndex: number, eventIndex: number, step: number): boolean {
  if (props.mode === 'outcomes') return step >= blockIndex;
  // The typo: the pending, then the rest together
  return eventIndex === 0 || step >= 1;
}

function isBlockShown(blockIndex: number, step: number): boolean {
  return props.mode === 'typo' || step >= blockIndex;
}

function isLit(block: Block, blockIndex: number, event: CacheEvent, step: number): boolean {
  if (!block.isCulprit(event)) return false;
  if (props.mode === 'typo') return step >= 1;
  return step === blockIndex || step === 3;
}

/** The typo's empty stock lane is the point of its last step. */
const isEmptyLaneLit = (blockIndex: number, step: number) => props.mode === 'typo' && blockIndex === 0 && step === 2;
const hasStock = (block: Block) => block.events.some((event) => laneOf(event) === 'stock');
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="tq-lanes" :viewBox="`0 0 640 ${height}`" role="img" :aria-label="data.alt">
      <g v-for="(block, blockIndex) in blocks" :key="block.name" class="tq-block" :class="{ 'is-shown': isBlockShown(blockIndex, step) }">
        <text v-if="mode === 'outcomes'" class="tq-run" x="0" :y="blockIndex * BLOCK_HEIGHT + 16">{{ block.name }}</text>
        <g v-for="lane in LANES" :key="lane">
          <text class="tq-lane-name" x="0" :y="yOf(blockIndex, lane) + 4">{{ LANE_NAMES[lane] }}</text>
          <line
            :x1="LEFT"
            :x2="RIGHT"
            :y1="yOf(blockIndex, lane)"
            :y2="yOf(blockIndex, lane)"
            class="tq-lane"
            :class="{ 'is-lit': lane === 'stock' && isEmptyLaneLit(blockIndex, step) }"
          />
          <text
            v-if="lane === 'stock' && !hasStock(block)"
            :x="(LEFT + RIGHT) / 2"
            :y="yOf(blockIndex, lane) - 8"
            text-anchor="middle"
            class="tq-empty"
            :class="{ 'is-lit': isEmptyLaneLit(blockIndex, step) }"
          >no event: nothing asked it to refetch</text>
        </g>
        <g
          v-for="(event, eventIndex) in block.events"
          :key="event.id"
          class="tq-event"
          :class="{ 'is-shown': isShown(blockIndex, eventIndex, step), 'is-lit': isLit(block, blockIndex, event, step) }"
        >
          <circle :cx="xOf(block, eventIndex)" :cy="yOf(blockIndex, laneOf(event))" r="5.5" />
          <text :x="xOf(block, eventIndex)" :y="yOf(blockIndex, laneOf(event)) - 10" text-anchor="middle" class="tq-word">{{ wordsOf(event) }}</text>
          <text :x="xOf(block, eventIndex)" :y="yOf(blockIndex, laneOf(event)) + 17" text-anchor="middle" class="tq-ms">{{ inWords(event.msSinceSessionStart) }}</text>
        </g>
        <g class="tq-badge" :class="{ 'is-changed': block.badge !== '12' }">
          <rect x="556" :y="blockIndex * BLOCK_HEIGHT + 34" width="84" :height="3 * LANE_HEIGHT - 10" rx="10" />
          <text x="598" :y="blockIndex * BLOCK_HEIGHT + 52" text-anchor="middle" class="tq-badge-label">badge</text>
          <text x="598" :y="blockIndex * BLOCK_HEIGHT + 84" text-anchor="middle" class="tq-badge-value">{{ block.badge }}</text>
          <text x="598" :y="blockIndex * BLOCK_HEIGHT + 108" text-anchor="middle" class="tq-badge-label">{{ block.verdict }}</text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tq-block {
  opacity: 0.22;
  transition: opacity 0.45s ease;
}

.tq-block.is-shown {
  opacity: 1;
}

.rv-stage svg .tq-run {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .tq-lane-name {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.tq-lane {
  stroke: var(--rs-border-strong);
  stroke-dasharray: 2 4;
  transition: stroke 0.3s ease;
}

.tq-lane.is-lit {
  stroke: var(--rs-orange);
  stroke-dasharray: none;
}

.rv-stage svg .tq-empty {
  font-size: 10.5px;
  font-style: italic;
  fill: var(--rs-text-faint);
  transition: fill 0.3s ease;
}

.rv-stage svg .tq-empty.is-lit {
  fill: var(--rs-orange-deep);
}

.tq-event {
  opacity: 0.18;
  transition: opacity 0.4s ease;
}

.tq-event.is-shown {
  opacity: 1;
}

.tq-event circle {
  fill: var(--rs-paper);
  stroke: var(--rs-text-muted);
  stroke-width: 2;
  transition:
    fill 0.3s ease,
    stroke 0.3s ease;
}

.tq-event.is-lit circle {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.rv-stage svg .tq-word {
  font-size: 10.5px;
  transition: fill 0.3s ease;
}

.rv-stage svg .tq-event.is-lit .tq-word {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .tq-ms {
  font-size: 9px;
  fill: var(--rs-text-faint);
}

.tq-badge rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.tq-badge.is-changed rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .tq-badge-label {
  font-size: 9px;
  letter-spacing: 0.06em;
  fill: var(--rs-text-faint);
}

.rv-stage svg .tq-badge-value {
  font-family: var(--rs-font-display);
  font-size: 24px;
  font-weight: 700;
}

@media (prefers-reduced-motion: reduce) {
  .tq-block,
  .tq-lane,
  .tq-empty,
  .tq-event,
  .tq-event circle,
  .tq-word {
    transition: none;
  }
}
</style>
