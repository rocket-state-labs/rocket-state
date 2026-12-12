<script setup lang="ts">
/**
 * "Instrument, do not own": a store the app's components read, a reporter clipped to its edge that
 * sends what changes to the session (development only) and on to an MCP client, an optional pod
 * for new code that reports into the same session, and the switch that leaves all the reporting
 * out of production. A step only lights, shows or dims what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const STORE = { x: 40, y: 132, width: 170, height: 52 };
const TAB = { x: STORE.x + STORE.width - 2, y: STORE.y + 12, width: 74, height: 28 };
const SESSION = { x: 330, y: 132, width: 140, height: 52 };
const CLIENT = { x: 500, y: 132, width: 140, height: 52 };
const POD = { x: 40, y: 236, width: 170, height: 46 };
const COMPONENTS = [
  { x: 0, y: 38, label: 'component', value: 'CartBadge' },
  { x: 130, y: 38, label: 'component', value: 'CartDrawer' },
];

const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
const readsOf = COMPONENTS.map((component) => `M${component.x + 55} ${component.y + 46} L${component.x + 55 + (STORE.x + 40 - component.x - 55) * 0.6} ${STORE.y}`);
const tabToSession = `M${TAB.x + TAB.width} ${middle(TAB)} L${SESSION.x} ${middle(TAB)}`;
const sessionToClient = `M${SESSION.x + SESSION.width} ${middle(SESSION)} L${CLIENT.x} ${middle(SESSION)}`;
const podToSession = `M${POD.x + POD.width} ${middle(POD)} C${SESSION.x - 40} ${middle(POD)} ${SESSION.x - 50} ${middle(SESSION) + 14} ${SESSION.x} ${middle(SESSION) + 14}`;

/** Each part's look at a step: from the step it appears, lit on the step it does something. */
function wireState(step: number, shownFrom: number, litAt: number[]): 'idle' | 'lit' | 'dim' {
  if (step < shownFrom) return 'dim';
  if (step === 4) return 'dim';
  return litAt.includes(step) ? 'lit' : 'idle';
}

function nodeState(step: number, shownFrom: number, litAt: number[]): 'idle' | 'lit' | 'dim' {
  if (step < shownFrom) return 'dim';
  if (step === 4 && shownFrom > 0) return 'dim';
  return litAt.includes(step) ? 'lit' : 'idle';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="keep-instrument" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <text class="rv-quiet" x="0" y="14">Your app</text>
      <text class="rv-quiet" :x="SESSION.x" y="14">On your machine</text>
      <text class="rv-quiet" :x="CLIENT.x" y="14">Your agent</text>

      <!-- The production switch: development until the last step -->
      <g class="keep-switch" :class="{ 'is-production': step === 4 }">
        <rect :x="SESSION.x" y="40" width="310" height="34" rx="17" class="keep-switch-pill" />
        <rect :x="SESSION.x + 110" y="45" width="94" height="24" rx="12" class="keep-switch-knob is-dev" />
        <rect :x="SESSION.x + 212" y="45" width="94" height="24" rx="12" class="keep-switch-knob is-prod" />
        <text :x="SESSION.x + 18" y="61" class="keep-switch-name">NODE_ENV</text>
        <text :x="SESSION.x + 120" y="61" class="keep-switch-dev">development</text>
        <text :x="SESSION.x + 222" y="61" class="keep-switch-prod">production</text>
      </g>

      <VisualWire v-for="(path, index) in readsOf" :key="path" :d="path" :state="step === 0 ? 'lit' : 'idle'" :pulse="step === 0" :beat="step" :delay="index * 200" />
      <VisualWire :d="tabToSession" :state="wireState(step, 2, [2])" :pulse="step === 2" :beat="step" />
      <VisualWire :d="sessionToClient" :state="wireState(step, 2, [2])" :pulse="step === 2" :beat="step" :delay="600" />
      <VisualWire :d="podToSession" :state="wireState(step, 3, [3])" :pulse="step === 3" :beat="step" />

      <VisualNode v-for="component in COMPONENTS" :key="component.value" :x="component.x" :y="component.y" :width="110" :label="component.label" :value="component.value" />
      <VisualNode :x="STORE.x" :y="STORE.y" :width="STORE.width" :height="STORE.height" label="your store" value="Redux or Zustand" :state="step === 0 ? 'lit' : 'idle'" />

      <!-- The reporter, clipped to the store's edge -->
      <g class="keep-tab" :class="{ 'is-shown': step >= 1, 'is-dim': step === 4, 'is-lit': step === 1 || step === 2 }">
        <rect :x="TAB.x" :y="TAB.y" :width="TAB.width" :height="TAB.height" rx="6" />
        <text :x="TAB.x + TAB.width / 2" :y="TAB.y + 18" text-anchor="middle">reporter</text>
      </g>

      <VisualNode :x="SESSION.x" :y="SESSION.y" :width="SESSION.width" :height="SESSION.height" label="development only" value="the session" :state="nodeState(step, 2, [2, 3])" />
      <VisualNode :x="CLIENT.x" :y="CLIENT.y" :width="CLIENT.width" :height="CLIENT.height" label="MCP client" value="reads events" :state="nodeState(step, 2, [2])" />

      <!-- The pod: dashed, optional, for new code only -->
      <g class="keep-pod" :class="{ 'is-shown': step >= 3, 'is-lit': step === 3 }">
        <rect :x="POD.x" :y="POD.y" :width="POD.width" :height="POD.height" rx="10" />
        <text class="keep-pod-label" :x="POD.x + 12" :y="POD.y + 17">new feature only</text>
        <text class="keep-pod-value" :x="POD.x + 12" :y="POD.y + 36">a pod</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.keep-switch-pill {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.keep-switch-knob {
  fill: none;
  stroke-width: 1.4;
  transition: opacity 0.4s ease;
}

.keep-switch-knob.is-dev {
  stroke: var(--rs-text-faint);
}

.keep-switch-knob.is-prod {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
  opacity: 0;
}

.keep-switch.is-production .keep-switch-knob.is-dev {
  opacity: 0;
}

.keep-switch.is-production .keep-switch-knob.is-prod {
  opacity: 1;
}

.rv-stage svg .keep-switch-name {
  font-size: 10px;
  letter-spacing: 0.08em;
  fill: var(--rs-text-faint);
}

.rv-stage svg .keep-switch-dev,
.rv-stage svg .keep-switch-prod {
  font-size: 11.5px;
  transition: fill 0.3s ease;
}

.rv-stage svg .keep-switch-dev {
  fill: var(--rs-text);
}

.rv-stage svg .keep-switch-prod {
  fill: var(--rs-text-faint);
}

.rv-stage svg .keep-switch.is-production .keep-switch-dev {
  fill: var(--rs-text-faint);
}

.rv-stage svg .keep-switch.is-production .keep-switch-prod {
  fill: var(--rs-orange-deep);
}

.keep-tab,
.keep-pod {
  opacity: 0.22;
  transition: opacity 0.45s ease;
}

.keep-tab.is-shown,
.keep-pod.is-shown {
  opacity: 1;
}

.keep-tab.is-dim {
  opacity: 0.3;
}

.keep-tab rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1.4;
}

.keep-tab.is-lit rect {
  filter: drop-shadow(0 0 5px rgba(246, 130, 31, 0.45));
}

.rv-stage svg .keep-tab text {
  font-size: 11.5px;
  fill: var(--rs-orange-deep);
}

.keep-pod rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  stroke-dasharray: 5 4;
  transition: stroke 0.3s ease;
}

.keep-pod.is-lit rect {
  stroke: var(--rs-orange);
}

.rv-stage svg .keep-pod-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .keep-pod-value {
  font-family: var(--rs-font-display);
  font-size: 15.5px;
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .keep-switch-knob,
  .keep-tab,
  .keep-pod,
  .keep-pod rect {
    transition: none;
  }
}
</style>
