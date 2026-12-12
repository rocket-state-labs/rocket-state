<script setup lang="ts">
/**
 * One app, both libraries, one list: at the left the account still in a Redux store with its
 * reporter, and the cart moved to a pod; at the right the one list the session returned for one
 * click, in the order things ran. Each step lights the events of one part, and the part they came
 * from. Every word is the capture's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { WaitedEvent } from './story.ts';
import type { OneListData } from './visuals.ts';

const props = defineProps<{ data: OneListData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ROW = { x: 268, width: 372, height: 48, gap: 10, top: 28 };
const rowY = (index: number) => ROW.top + index * (ROW.height + ROW.gap);

/** The events each step lights: the Redux action, the pod's write, then its count and badge, then all. */
function isLit(step: number, index: number): boolean {
  if (step === 0) return index === 0;
  if (step === 1) return index === 1;
  if (step === 2) return index >= 2;
  return false;
}

function detailOf(event: WaitedEvent): string {
  const parts: string[] = [];
  if (event.action !== undefined) parts.push(event.action.type);
  if (event.origin !== undefined) parts.push(`origin ${event.origin}`);
  if (event.triggeredBy !== undefined) parts.push(`triggeredBy ${event.triggeredBy.join(', ')}`);
  return parts.join('   ');
}

const fromRedux = (event: WaitedEvent) => event.type.startsWith('redux/');
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" :aria-label="data.alt" class="rtk-list">
      <text class="rv-quiet" x="0" y="14">Your app</text>
      <text class="rv-quiet" :x="ROW.x" y="14">wait_for_event, one list</text>
      <VisualNode :x="0" :y="44" :width="210" label="Redux store + reporter" value="Account" :state="step === 0 ? 'lit' : 'idle'" />
      <VisualNode :x="0" :y="150" :width="210" label="reducer pod" value="Cart" :state="step === 1 || step === 2 ? 'lit' : 'idle'" />
      <VisualWire
        v-for="(event, index) in data.events"
        :key="`wire-${event.id}`"
        :d="`M210 ${fromRedux(event) ? 67 : 173} C240 ${fromRedux(event) ? 67 : 173} 240 ${rowY(index) + ROW.height / 2} ${ROW.x} ${rowY(index) + ROW.height / 2}`"
        :state="isLit(step, index) ? 'lit' : 'idle'"
        :pulse="isLit(step, index)"
        :beat="step"
        :delay="index * 120"
      />
      <g v-for="(event, index) in data.events" :key="event.id" class="rtk-event" :class="{ 'is-lit': isLit(step, index), 'is-done': step === 3 }">
        <rect :x="ROW.x" :y="rowY(index)" :width="ROW.width" :height="ROW.height" rx="10" />
        <text class="rtk-event-index" :x="ROW.x + 14" :y="rowY(index) + 29">{{ index + 1 }}</text>
        <text class="rtk-event-type" :x="ROW.x + 36" :y="rowY(index) + 20">{{ event.type }}</text>
        <text class="rtk-event-detail" :x="ROW.x + 36" :y="rowY(index) + 37">{{ detailOf(event) }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.rtk-event rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.rtk-event.is-lit rect {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.rv-stage svg .rtk-event-index {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-text-faint);
}

.rv-stage svg .rtk-event.is-done .rtk-event-index {
  fill: var(--rs-orange-deep);
}

.rv-stage svg .rtk-event-type {
  font-size: 12px;
}

.rv-stage svg .rtk-event-detail {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .rtk-event rect {
    transition: none;
  }
}
</style>
