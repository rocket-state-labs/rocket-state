<script setup lang="ts">
/**
 * A correct fix that looks like a failure: the two-bug app in three rounds, side by side, each
 * with what the screen showed, the event after the click and the cart afterwards, all read from
 * the capture, and the two patches between them. Every round is in place from the first frame,
 * faint until the story reaches it.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { ROUNDS, changeLine, firstEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const COLUMN = 156;
const GAP = 40;
const LEFT = 76;
const xOf = (index: number) => LEFT + index * (COLUMN + GAP);

const TITLES = [
  { name: 'Round 1', detail: 'both bugs' },
  { name: 'Round 2', detail: 'after patch 1' },
  { name: 'Round 3', detail: 'after patch 2' },
];
const PATCHES = ['patch 1 · the handler', 'patch 2 · the count'];

const rounds = ROUNDS.map((round, index) => {
  const event = firstEvent(round);
  const items = round.cartValue.items as unknown[];
  return {
    ...TITLES[index],
    badge: round.badge,
    action: event === undefined ? undefined : (event.action?.type ?? event.type),
    change: event === undefined ? '' : (event.changes ?? []).map(changeLine).join(', ').replace(/^\+ cart\./, '+ '),
    items: `items: [${items.map((item) => JSON.stringify(item)).join(', ')}]`,
    count: 'count' in round.cartValue ? `count: ${String(round.cartValue.count)}` : undefined,
  };
});

/** The step at which a round is reached: rounds at 0, 2 and 4, patches at 1 and 3. */
const reachedAt = (index: number) => index * 2;

function roundClass(step: number, index: number): Record<string, boolean> {
  return { 'is-reached': step >= reachedAt(index), 'is-current': step === reachedAt(index) };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="tr-rounds" viewBox="0 0 640 318" role="img" :aria-label="data.alt">
      <text class="tr-lane" x="0" y="82">screen</text>
      <text class="tr-lane" x="0" y="156">event</text>
      <text class="tr-lane" x="0" y="236">store</text>

      <!-- The patches between the rounds -->
      <g
        v-for="(patch, index) in PATCHES"
        :key="patch"
        class="tr-patch"
        :class="{ 'is-shown': step >= index * 2 + 1, 'is-current': step === index * 2 + 1 }"
      >
        <line :x1="xOf(index + 1) - GAP / 2" :x2="xOf(index + 1) - GAP / 2" y1="44" y2="280" />
        <circle :cx="xOf(index + 1) - GAP / 2" cy="160" r="10" />
        <text class="tr-patch-number" :x="xOf(index + 1) - GAP / 2" y="164" text-anchor="middle">{{ index + 1 }}</text>
        <text class="tr-patch-name" :x="xOf(index + 1) - GAP / 2" y="304" text-anchor="middle">{{ patch }}</text>
      </g>

      <g v-for="(round, index) in rounds" :key="round.name" class="tr-round" :class="roundClass(step, index)">
        <text class="tr-title" :x="xOf(index)" y="16">{{ round.name }}</text>
        <text class="tr-detail" :x="xOf(index)" y="32">{{ round.detail }}</text>

        <!-- The screen: a small page with the badge -->
        <rect class="tr-panel" :x="xOf(index)" y="48" :width="COLUMN" height="58" rx="9" />
        <line class="tr-bar" :x1="xOf(index)" :x2="xOf(index) + COLUMN" y1="62" y2="62" />
        <text class="tr-screen-text" :x="xOf(index) + 14" y="90">Cart</text>
        <circle class="tr-badge" :class="{ 'is-one': round.badge !== rounds[0].badge }" :cx="xOf(index) + 58" cy="85" r="12" />
        <text class="tr-badge-text" :x="xOf(index) + 58" y="89.5" text-anchor="middle">{{ round.badge }}</text>
        <text v-if="index === 1" class="tr-doubt" :x="xOf(index) + COLUMN - 8" y="89" text-anchor="end">did it work?</text>

        <!-- The event after the click -->
        <template v-if="round.action === undefined">
          <rect class="tr-none" :x="xOf(index)" y="124" :width="COLUMN" height="52" rx="9" />
          <text class="tr-none-text" :x="xOf(index) + COLUMN / 2" y="154" text-anchor="middle">no event</text>
        </template>
        <template v-else>
          <rect class="tr-panel tr-event" :x="xOf(index)" y="124" :width="COLUMN" height="52" rx="9" />
          <text class="tr-code tr-strong" :x="xOf(index) + 12" y="145">{{ round.action }}</text>
          <text class="tr-code" :x="xOf(index) + 12" y="164">{{ round.change }}</text>
        </template>

        <!-- The cart afterwards -->
        <rect class="tr-panel" :x="xOf(index)" y="196" :width="COLUMN" height="66" rx="9" />
        <text class="tr-code" :x="xOf(index) + 12" y="222">{{ round.items }}</text>
        <template v-if="round.count !== undefined">
          <rect class="tr-count" :class="{ 'is-marked': index === 1 }" :x="xOf(index) + 7" y="232" :width="78" height="20" rx="5" />
          <text class="tr-code" :x="xOf(index) + 12" y="246">{{ round.count }}</text>
        </template>
        <text v-else class="tr-code tr-gone" :x="xOf(index) + 12" y="246">no count</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.tr-rounds .tr-lane,
.tr-rounds .tr-detail,
.tr-rounds .tr-patch-name {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.tr-rounds .tr-title {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
}

.tr-round {
  opacity: 0.28;
  transition: opacity 0.45s ease;
}

.tr-round.is-reached {
  opacity: 1;
}

.tr-panel {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.35s ease;
}

.tr-bar {
  stroke: var(--rs-border);
}

.tr-round.is-current .tr-panel {
  stroke: var(--rs-orange);
}

.tr-round.is-current .tr-event {
  fill: var(--rs-orange-soft);
}

.tr-rounds .tr-screen-text {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
}

.tr-badge {
  fill: var(--rs-text);
  transition: fill 0.35s ease;
}

.tr-round.is-reached .tr-badge.is-one {
  fill: var(--rs-orange);
}

.tr-rounds .tr-badge-text {
  font-family: var(--rs-font-display);
  font-size: 12.5px;
  font-weight: 700;
  fill: var(--rs-paper);
}

.tr-rounds .tr-doubt {
  font-size: 9.5px;
  fill: var(--rs-text-faint);
  font-style: italic;
}

.tr-none {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 4;
}

.tr-rounds .tr-none-text {
  font-size: 11px;
  fill: var(--rs-text-faint);
}

.tr-rounds .tr-code {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.tr-rounds .tr-strong {
  fill: var(--rs-text);
  font-weight: 600;
}

.tr-rounds .tr-gone {
  fill: var(--rs-text-faint);
  font-style: italic;
}

.tr-count {
  fill: none;
  stroke: none;
}

.tr-round.is-reached .tr-count.is-marked {
  stroke: var(--rs-orange);
  stroke-width: 1.4;
}

.tr-patch {
  opacity: 0.25;
  transition: opacity 0.45s ease;
}

.tr-patch.is-shown {
  opacity: 1;
}

.tr-patch line {
  stroke: var(--rs-border-strong);
  stroke-dasharray: 3 5;
}

.tr-patch circle {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.tr-patch.is-current circle {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.tr-rounds .tr-patch-number {
  font-size: 10.5px;
  font-weight: 700;
}

.tr-rounds .tr-patch.is-current .tr-patch-number {
  fill: #ffffff;
}

.tr-rounds .tr-patch.is-current .tr-patch-name {
  fill: var(--rs-orange-deep);
}
</style>
