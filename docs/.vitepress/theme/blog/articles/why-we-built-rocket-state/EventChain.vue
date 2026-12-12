<script setup lang="ts">
/**
 * One click's events, left to right in the order they ran, each card the event the server
 * returned: its kind and label, who made it (`origin`) or what woke it (`triggeredBy`), and what
 * it changed. With the bug a dashed card stands where the write of the fee did not come; after the
 * fix that card is the real fourth event. Under the chain, the screen and what `get_state` read.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import { changeLine, type WaitedEvent } from './story.ts';
import type { ChainData } from './visuals.ts';

const props = defineProps<{ data: ChainData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const CARD = { width: 148, height: 46, gap: 16, top: 30 };
const xOf = (index: number) => index * (CARD.width + CARD.gap);

/** The lines under a card: who made it or what woke it, then what it changed. */
function detailsOf(event: WaitedEvent): string[] {
  const lines: string[] = [];
  if (event.origin !== undefined) lines.push('origin', event.origin);
  if (event.triggeredBy !== undefined) lines.push('woken by', event.triggeredBy.join(', '));
  for (const change of event.changes ?? []) lines.push(changeLine(change));
  if (event.changes === undefined) lines.push('changed nothing');
  return lines;
}

const isFixed = computed(() => props.data.missing === undefined);

/** How many cards are reached at a step: the chain grows with the bug, and is there at once after the fix. */
function reached(step: number): number {
  if (isFixed.value) return step === 0 ? 3 : 4;
  return Math.min(step + 1, 3);
}

function cardState(step: number, index: number): string {
  if (index >= reached(step)) return 'is-dim';
  const isNewest = index === reached(step) - 1;
  if (isFixed.value) return step === 1 && isNewest ? 'is-lit' : '';
  return step <= 2 && isNewest ? 'is-lit' : '';
}

const missingParts = computed(() => (props.data.missing ?? '/').split('/'));
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" :aria-label="data.alt" class="why-chain">
      <text class="rv-quiet" x="0" y="12">wait_for_event, after one click</text>

      <VisualWire
        v-for="index in data.events.length - 1"
        :key="`wire-${index}`"
        :d="`M${xOf(index - 1) + CARD.width} ${CARD.top + CARD.height / 2} L${xOf(index)} ${CARD.top + CARD.height / 2}`"
        :state="index < reached(step) ? 'lit' : 'dim'"
        :pulse="index === reached(step) - 1 && (isFixed ? step === 1 : step <= 2)"
        :beat="step"
      />

      <g v-for="(event, index) in data.events" :key="event.id" class="why-card-group" :class="cardState(step, index)">
        <rect class="why-chain-card" :x="xOf(index)" :y="CARD.top" :width="CARD.width" :height="CARD.height" rx="10" />
        <text class="why-chain-kind" :x="xOf(index) + 12" :y="CARD.top + 17">{{ event.type.split('/')[0] }}</text>
        <text class="why-chain-name" :x="xOf(index) + 12" :y="CARD.top + 36">{{ event.type.split('/')[1] }}</text>
        <text
          v-for="(line, lineIndex) in detailsOf(event)"
          :key="lineIndex"
          class="why-chain-detail"
          :class="{ 'is-key': line === 'origin' || line === 'woken by', 'is-origin': isFixed && index === 3 && step === 3 && lineIndex === 1 }"
          :x="xOf(index) + 2"
          :y="CARD.top + CARD.height + 22 + lineIndex * 17"
        >
          {{ line }}
        </text>
      </g>

      <!-- The write that did not come -->
      <g v-if="data.missing !== undefined" class="why-missing rv-fade" :class="{ 'is-hidden': step < 3 }">
        <rect :x="xOf(3)" :y="CARD.top" :width="CARD.width" :height="CARD.height" rx="10" />
        <text class="why-chain-kind" :x="xOf(3) + 12" :y="CARD.top + 17">{{ missingParts[0] }}</text>
        <text class="why-chain-name" :x="xOf(3) + 12" :y="CARD.top + 36">{{ missingParts[1] }}</text>
        <text class="rv-note" :x="xOf(3) + 2" :y="CARD.top + CARD.height + 22">not reported</text>
        <text class="why-chain-detail" :x="xOf(3) + 2" :y="CARD.top + CARD.height + 39">no write of the fee</text>
      </g>
      <g v-if="data.missing !== undefined" class="why-look rv-fade" :class="{ 'is-hidden': step !== 4 }">
        <rect :x="xOf(2) - 8" :y="CARD.top - 8" :width="CARD.width + 16" height="134" rx="14" />
        <text class="rv-note" :x="xOf(2) + CARD.width / 2" y="182" text-anchor="middle">look here</text>
      </g>

      <!-- What the screen and the state said -->
      <g class="why-screen" :class="{ 'is-lit': isFixed && step === 2 }">
        <rect x="0" y="200" width="640" height="54" rx="10" />
        <text class="rv-quiet" x="16" y="222">screen</text>
        <text class="why-screen-text" x="16" y="242">{{ data.screen }}</text>
        <text class="why-state" :class="{ 'rv-fade': !isFixed, 'is-hidden': !isFixed && step < 3 }" x="624" y="242" text-anchor="end">{{ data.state }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.why-card-group {
  transition: opacity 0.4s ease;
}

.why-card-group.is-dim {
  opacity: 0.3;
}

.why-chain-card {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.why-card-group.is-lit .why-chain-card {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  filter: drop-shadow(0 0 5px rgba(246, 130, 31, 0.35));
}

.rv-stage svg .why-chain-kind {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .why-chain-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.rv-stage svg .why-chain-detail {
  font-size: 10px;
  fill: var(--rs-text-muted);
  transition: fill 0.4s ease;
}

.rv-stage svg .why-chain-detail.is-key {
  font-size: 9px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .why-chain-detail.is-origin {
  fill: var(--rs-orange-deep);
}

.why-missing rect {
  fill: none;
  stroke: var(--rs-orange);
  stroke-dasharray: 5 4;
  stroke-width: 1.4;
}

.why-look rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.2;
}

.why-screen rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
  transition: stroke 0.4s ease;
}

.why-screen.is-lit rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .why-screen-text {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.rv-stage svg .why-state {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .why-card-group,
  .why-chain-card,
  .why-screen rect,
  .rv-stage svg .why-chain-detail {
    transition: none;
  }
}
</style>
