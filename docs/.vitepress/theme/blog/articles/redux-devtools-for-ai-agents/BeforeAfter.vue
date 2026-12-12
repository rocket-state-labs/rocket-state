<script setup lang="ts">
/**
 * Before and after the fix, each from its own run: the two events the wait returned, as cards
 * side by side, and the total the screen ended on. Before, the second card takes the total down
 * again, in orange; after, it changed nothing, and the total keeps the one discount.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { BUG, BUG_WAIT, changeLine, finalTotalOf, FIXED, FIXED_WAIT, type ReduxEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** What a card says it changed: the total's change, or that it changed nothing. */
function changedOf(event: ReduxEvent): string {
  const total = (event.changes ?? []).find((change) => change.path.endsWith('.total'));
  if (total === undefined) return 'no changes';
  return changeLine({ ...total, path: 'total' });
}

const pairs = [
  { label: 'Before', events: BUG_WAIT.events, total: finalTotalOf(BUG), y: 30 },
  { label: 'After', events: FIXED_WAIT.events, total: finalTotalOf(FIXED), y: 128 },
].map((pair) => ({ ...pair, cards: pair.events.map((event) => ({ name: event.action?.type ?? event.type, changed: changedOf(event) })) }));
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 214" role="img" :aria-label="data.alt" class="ba-drawing">
      <g
        v-for="(pair, pairIndex) in pairs"
        :key="pair.label"
        class="ba-pair"
        :class="{ 'is-now': step === pairIndex || step === 2, 'is-fixed': pairIndex === 1 }"
      >
        <text class="rv-quiet" x="4" :y="pair.y - 10">{{ pair.label }}</text>
        <g v-for="(card, index) in pair.cards" :key="card.name" class="ba-card" :class="{ 'is-second': index === 1, 'is-focus': step === 2 && index === 1 }">
          <rect :x="4 + index * 238" :y="pair.y" width="224" height="58" rx="10" />
          <text class="ba-name" :x="18 + index * 238" :y="pair.y + 22">{{ card.name }}</text>
          <text class="ba-changed" :class="{ 'is-none': card.changed === 'no changes' }" :x="18 + index * 238" :y="pair.y + 44">{{ card.changed }}</text>
        </g>
        <path class="ba-arrow" :d="`M${4 + 224 + 2} ${pair.y + 29} l10 0`" />
        <g class="ba-total">
          <rect x="490" :y="pair.y" width="146" height="58" rx="10" />
          <text class="ba-total-label" x="504" :y="pair.y + 20">screen ends on</text>
          <text class="ba-total-value" x="504" :y="pair.y + 46">total {{ pair.total }}</text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.ba-pair {
  opacity: 0.32;
  transition: opacity 0.45s ease;
}

.ba-pair.is-now {
  opacity: 1;
}

.ba-card rect,
.ba-total rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.ba-pair:not(.is-fixed) .ba-card.is-second rect,
.ba-pair:not(.is-fixed) .ba-total rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.ba-pair.is-fixed .ba-total rect {
  fill: var(--rs-green-faint);
  stroke: var(--rs-green);
}

.ba-card.is-focus rect {
  stroke-width: 2;
}

.rv-stage svg .ba-name {
  font-size: 11.5px;
  font-weight: 600;
}

.rv-stage svg .ba-changed {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .ba-pair:not(.is-fixed) .is-second .ba-changed {
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.rv-stage svg .ba-changed.is-none {
  font-style: italic;
  fill: var(--rs-text);
}

.ba-arrow {
  stroke: var(--rs-border-strong);
  stroke-width: 1.5;
}

.rv-stage svg .ba-total-label {
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .ba-total-value {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .ba-pair,
  .ba-card rect,
  .ba-total rect {
    transition: none;
  }
}
</style>
