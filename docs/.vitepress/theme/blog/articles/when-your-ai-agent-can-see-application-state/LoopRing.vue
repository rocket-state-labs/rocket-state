<script setup lang="ts">
/**
 * The loop of "What Happens When Your AI Coding Agent Can Actually See Your Application State?",
 * drawn as a ring: four stations (act, observe, hypothesize, verify), the server calls that
 * belong to each, and the ring lit up to the station of the step. The middle says what that
 * station asks. Conceptual: its words are the agent guide's, "The loop and the tools".
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const TILE = { width: 176, height: 46 };
const STATIONS = [
  { label: '1 · Act', value: 'status, then click', x: 232, y: 12, note: ['status → a cursor that marks now', 'then the click, as a user makes it'] },
  { label: '2 · Observe', value: 'wait_for_event', x: 460, y: 127, note: ['wait_for_event', 'since: cursor, detail: "changes"'] },
  { label: '3 · Hypothesize', value: 'read the event', x: 232, y: 242, note: ['store wrong, or screen wrong?', 'get_event · get_state · the code'] },
  { label: '4 · Verify', value: 'test, same click', x: 4, y: 127, note: ['a test that failed before the fix', 'then the same click, the same event'] },
];

/** The arcs between stations, each leaving one tile's side and reaching the next one's. */
const ARCS = [
  'M408 35 C500 35 548 70 548 127',
  'M548 173 C548 232 500 265 408 265',
  'M232 265 C140 265 92 232 92 173',
  'M92 127 C92 70 140 35 232 35',
];

function stationState(step: number, index: number): 'lit' | 'flash' | 'idle' | 'dim' {
  if (index === step) return step === 0 ? 'lit' : 'flash';
  return index < step ? 'idle' : 'dim';
}

function arcState(step: number, index: number): 'lit' | 'idle' | 'dim' {
  if (index === step - 1 || (step === 3 && index === 3)) return 'lit';
  return index < step - 1 ? 'idle' : 'dim';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="see-loop" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <VisualWire
        v-for="(arc, index) in ARCS"
        :key="arc"
        :d="arc"
        :state="arcState(step, index)"
        :pulse="index === step - 1 || (step === 3 && index === 3)"
        :delay="step === 3 && index === 3 ? 700 : 0"
        :beat="step"
      />
      <VisualNode
        v-for="(station, index) in STATIONS"
        :key="station.label"
        :x="station.x"
        :y="station.y"
        :width="TILE.width"
        :height="TILE.height"
        :label="station.label"
        :value="station.value"
        :state="stationState(step, index)"
        :beat="step"
      />
      <g v-for="(station, index) in STATIONS" :key="`note-${index}`" class="see-loop-middle" :class="{ 'is-shown': index === step }">
        <text x="320" y="138" text-anchor="middle" class="see-loop-ask">{{ station.note[0] }}</text>
        <text x="320" y="162" text-anchor="middle" class="see-loop-call">{{ station.note[1] }}</text>
      </g>
      <g class="see-loop-check" :class="{ 'is-shown': step === 3 }">
        <circle cx="320" cy="198" r="11" />
        <path d="M314.5 198.5l4 4 7-8" />
      </g>
      <text x="632" y="14" text-anchor="end" class="see-loop-mark">conceptual</text>
    </svg>
  </StepFrame>
</template>

<style scoped>
.see-loop-middle {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.see-loop-middle.is-shown {
  opacity: 1;
}

.see-loop .see-loop-ask {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
  fill: var(--rs-text);
}

.see-loop .see-loop-call {
  font-family: var(--rs-font-mono);
  font-size: 11px;
  fill: var(--rs-orange-deep);
}

.see-loop .see-loop-mark {
  font-family: var(--rs-font-mono);
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-ghost);
}

.see-loop-check {
  opacity: 0;
  transition: opacity 0.4s ease 0.9s;
}

.see-loop-check.is-shown {
  opacity: 1;
}

.see-loop-check circle {
  fill: var(--rs-orange);
}

.see-loop-check path {
  fill: none;
  stroke: #ffffff;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (prefers-reduced-motion: reduce) {
  .see-loop-middle,
  .see-loop-check {
    transition: none;
  }
}
</style>
