<script setup lang="ts">
/**
 * The loop of "The Missing Feedback Loop in AI-Assisted Software Engineering": eight steps on a
 * ring, from the prompt to the test and back, each tile naming the layer that feeds it. Without a
 * list of writes a dotted shortcut runs from the interaction straight to a hypothesis; with one,
 * the state-evidence step lights and the ring closes. Conceptual; the two calls are the agent
 * guide's.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode, { type NodeState } from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const RING = { cx: 320, cy: 168, rx: 236, ry: 120 };
const TILE = { width: 132, height: 42 };
const STATIONS = [
  { name: 'prompt', layer: 'a person' },
  { name: 'code', layer: 'code' },
  { name: 'run', layer: 'tests, build' },
  { name: 'interaction', layer: 'the page' },
  { name: 'state evidence', layer: 'state' },
  { name: 'hypothesis', layer: 'someone says' },
  { name: 'patch', layer: 'code' },
  { name: 'test', layer: 'tests' },
];
const STATE_EVIDENCE = 4;

/** The middle of station `index`, clockwise from the top. */
function centreOf(index: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + (index * Math.PI) / 4;
  return { x: RING.cx + RING.rx * Math.cos(angle), y: RING.cy + RING.ry * Math.sin(angle) };
}

const round = (value: number) => Math.round(value * 10) / 10;
const ARCS = STATIONS.map((_, index) => {
  const from = centreOf(index);
  const to = centreOf((index + 1) % STATIONS.length);
  return `M${round(from.x)} ${round(from.y)} A${RING.rx} ${RING.ry} 0 0 1 ${round(to.x)} ${round(to.y)}`;
});
const interaction = centreOf(3);
const hypothesis = centreOf(5);
const SHORTCUT = `M${round(interaction.x)} ${round(interaction.y)} Q320 196 ${round(hypothesis.x)} ${round(hypothesis.y)}`;

/** Which stations each step has reached, and which arcs it has run. */
const REACHED = [3, 3, 5, 7];

function stationState(step: number, index: number): NodeState {
  if (index === STATE_EVIDENCE) {
    if (step === 2) return 'flash';
    return step === 3 ? 'lit' : 'dim';
  }
  if (step === 1 && index === 5) return 'lit';
  if (step === 0 && index === 3) return 'lit';
  if (step === 3 && index === 7) return 'lit';
  if (step === 1 && index > STATE_EVIDENCE) return 'idle';
  return index <= REACHED[step] ? 'idle' : 'dim';
}

function arcState(step: number, index: number): 'lit' | 'idle' | 'dim' {
  if (step === 1 && (index === 3 || index === 4)) return 'dim';
  if (step === 3 && index === 7) return 'lit';
  if (step === 2 && (index === 3 || index === 4)) return 'lit';
  return index < REACHED[step] ? 'idle' : 'dim';
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="loop-ring" viewBox="0 0 640 336" role="img" :aria-label="data.alt">
      <VisualWire
        v-for="(arc, index) in ARCS"
        :key="arc"
        :d="arc"
        :state="arcState(step, index)"
        :pulse="(step === 0 && index === 2) || (step === 2 && index === 3) || (step === 3 && index === 7)"
        :beat="step"
      />
      <g class="loop-shortcut" :class="{ 'is-shown': step === 1 }">
        <path :d="SHORTCUT" />
        <text x="320" y="196" text-anchor="middle">choose where to look first</text>
      </g>
      <g class="loop-calls" :class="{ 'is-shown': step >= 2 }">
        <text x="320" y="218" text-anchor="middle">status → wait_for_event</text>
      </g>
      <g class="loop-again" :class="{ 'is-shown': step === 3 }">
        <text x="320" y="152" text-anchor="middle" class="loop-again-head">the next prompt</text>
        <text x="320" y="172" text-anchor="middle">starts with more evidence</text>
      </g>
      <VisualNode
        v-for="(station, index) in STATIONS"
        :key="station.name"
        :x="round(centreOf(index).x - TILE.width / 2)"
        :y="round(centreOf(index).y - TILE.height / 2)"
        :width="TILE.width"
        :height="TILE.height"
        :label="station.layer"
        :value="station.name"
        :state="stationState(step, index)"
        :beat="step"
      />
      <text x="632" y="14" text-anchor="end" class="loop-mark">conceptual</text>
    </svg>
  </StepFrame>
</template>

<style scoped>
.loop-ring :deep(.rv-node-value) {
  font-size: 14px;
}

.loop-shortcut,
.loop-calls,
.loop-again {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.loop-shortcut.is-shown,
.loop-calls.is-shown,
.loop-again.is-shown {
  opacity: 1;
}

.loop-shortcut path {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.5;
  stroke-dasharray: 3 5;
}

.loop-ring .loop-shortcut text {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.loop-ring .loop-calls text {
  font-size: 11.5px;
  fill: var(--rs-orange-deep);
}

.loop-ring .loop-again text {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.loop-ring .loop-again .loop-again-head {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 600;
  fill: var(--rs-text);
}

.loop-ring .loop-mark {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-ghost);
}

@media (prefers-reduced-motion: reduce) {
  .loop-shortcut,
  .loop-calls,
  .loop-again {
    transition: none;
  }
}
</style>
