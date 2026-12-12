<script setup lang="ts">
/**
 * One coupon write, as the two routes report it in the same run: at the top the store's one event
 * through the adapter (what changed, no action, since none was given); under it the pods' three
 * events, each lit by the one before: the write with its origin, the total worked out again, and
 * the component that read the total. Every word is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import { changeLine, type WaitedEvent } from './story.ts';
import type { CouponData } from './visuals.ts';

const props = defineProps<{ data: CouponData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const CARD = { width: 196, height: 46, gap: 26 };
const POD_TOP = 122;
const xOf = (index: number) => index * (CARD.width + CARD.gap);

/** The lines under a card: who made it, or what woke it, then what it changed. */
function detailsOf(event: WaitedEvent): Array<{ text: string; isKey: boolean }> {
  const lines: Array<{ text: string; isKey: boolean }> = [];
  if (event.origin !== undefined) lines.push({ text: 'origin', isKey: true }, { text: event.origin, isKey: false });
  if (event.triggeredBy !== undefined) lines.push({ text: 'woken by', isKey: true }, { text: event.triggeredBy.join(', '), isKey: false });
  for (const change of event.changes ?? []) lines.push({ text: changeLine(change), isKey: false });
  return lines;
}

const store = computed(() => props.data.store[0]);
const storeChange = computed(() => changeLine(store.value?.changes?.[0] ?? { path: '' }));

function podState(step: number, index: number): string {
  if (step === index + 1) return 'is-lit';
  if (step <= index) return 'is-ahead';
  return '';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 252" role="img" :aria-label="data.alt" class="zs-coupon">
      <text class="rv-quiet" x="0" y="12">Zustand, through the adapter</text>
      <g class="zs-event" :class="{ 'is-lit': step === 0 }">
        <rect :x="0" y="24" :width="CARD.width" :height="CARD.height" rx="10" />
        <text class="zs-kind" x="12" y="41">{{ store?.type.split('/')[0] }}</text>
        <text class="zs-name" x="12" y="60">{{ store?.type.split('/')[1] }}</text>
      </g>
      <text class="zs-detail" :x="CARD.width + 18" y="43">{{ storeChange }}</text>
      <text class="zs-detail is-absent" :x="CARD.width + 18" y="62">no action: none was given</text>

      <line class="rv-rule" x1="0" x2="640" y1="94" y2="94" />
      <text class="rv-quiet" x="0" :y="POD_TOP - 12">Pods, in the same run</text>
      <VisualWire
        v-for="index in data.pods.length - 1"
        :key="`wire-${index}`"
        :d="`M${xOf(index - 1) + CARD.width} ${POD_TOP + CARD.height / 2} L${xOf(index)} ${POD_TOP + CARD.height / 2}`"
        :state="step > index ? 'lit' : 'dim'"
        :pulse="step === index + 1"
        :beat="step"
      />
      <g v-for="(event, index) in data.pods" :key="event.id" class="zs-event" :class="podState(step, index)">
        <rect :x="xOf(index)" :y="POD_TOP" :width="CARD.width" :height="CARD.height" rx="10" />
        <text class="zs-kind" :x="xOf(index) + 12" :y="POD_TOP + 17">{{ event.type.split('/')[0] }}</text>
        <text class="zs-name" :x="xOf(index) + 12" :y="POD_TOP + 36">{{ event.type.split('/')[1] }}</text>
        <text
          v-for="(line, lineIndex) in detailsOf(event)"
          :key="lineIndex"
          class="zs-detail"
          :class="{ 'is-key': line.isKey }"
          :x="xOf(index) + 2"
          :y="POD_TOP + CARD.height + 20 + lineIndex * 17"
        >
          {{ line.text }}
        </text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.zs-event {
  transition: opacity 0.4s ease;
}

.zs-event.is-ahead {
  opacity: 0.3;
}

.zs-event rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.zs-event.is-lit rect {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  filter: drop-shadow(0 0 5px rgba(246, 130, 31, 0.35));
}

.rv-stage svg .zs-kind {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .zs-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
}

.rv-stage svg .zs-detail {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .zs-detail.is-key {
  font-size: 9px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .zs-detail.is-absent {
  fill: var(--rs-text-faint);
}

@media (prefers-reduced-motion: reduce) {
  .zs-event,
  .zs-event rect {
    transition: none;
  }
}
</style>
