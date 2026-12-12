<script setup lang="ts">
/**
 * "The three links a bug can hide in": a click, the state, the screen, and one question for each
 * link between them, lit one step at a time. A drawing of the idea, not of a capture; the screen's
 * badge is the one the article's shop showed.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import VisualNode, { type NodeState } from '../../../components/visual/VisualNode.vue';
import VisualWire from '../../../components/visual/VisualWire.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { FACTS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const NODE = { width: 150, height: 52, y: 40 };
const NODE_X = [0, 245, 490];
const MIDDLE_Y = NODE.y + NODE.height / 2;

/** The three places a bug can hide, each with the step that asks about it. */
const LINKS = [
  { number: 1, x: 197.5, y: MIDDLE_Y - 22, name: 'Click to state', question: 'did any state change at all?', step: 2 },
  { number: 2, x: 320, y: NODE.y + NODE.height + 20, name: 'The state itself', question: 'what was it before, and after?', step: 3 },
  { number: 3, x: 442.5, y: MIDDLE_Y - 22, name: 'State to screen', question: 'does the state already hold the answer?', step: 4 },
];
const LAST = 5;

/** Each step's look of the click, the state and the screen. */
const NODE_STATES: NodeState[][] = [
  ['dim', 'dim', 'lit'],
  ['dim', 'lit', 'idle'],
  ['lit', 'lit', 'dim'],
  ['idle', 'flash', 'idle'],
  ['idle', 'lit', 'lit'],
  ['idle', 'idle', 'idle'],
];

function nodeState(step: number, node: number): NodeState {
  return NODE_STATES[step][node];
}

function wireState(step: number, wire: number): 'idle' | 'lit' | 'dim' {
  if (step === LAST) return 'idle';
  if (step === 2 + wire * 2) return 'lit';
  return step < 2 ? 'dim' : 'idle';
}

function linkClass(step: number, link: (typeof LINKS)[number]): Record<string, boolean> {
  return { 'is-shown': step >= link.step, 'is-lit': step === link.step || step === LAST };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="tl-links" viewBox="0 0 640 270" role="img" :aria-label="data.alt">
      <VisualWire :d="`M${NODE_X[0] + NODE.width} ${MIDDLE_Y} L${NODE_X[1]} ${MIDDLE_Y}`" :state="wireState(step, 0)" :pulse="step === 2" :beat="step" />
      <VisualWire :d="`M${NODE_X[1] + NODE.width} ${MIDDLE_Y} L${NODE_X[2]} ${MIDDLE_Y}`" :state="wireState(step, 1)" :pulse="step === 4" :beat="step" />
      <VisualNode :x="NODE_X[0]" :y="NODE.y" :width="NODE.width" :height="NODE.height" label="what you do" value="Click" :state="nodeState(step, 0)" :beat="step" />
      <VisualNode :x="NODE_X[1]" :y="NODE.y" :width="NODE.width" :height="NODE.height" label="what it remembers" value="State" :state="nodeState(step, 1)" :beat="step" />
      <VisualNode :x="NODE_X[2]" :y="NODE.y" :width="NODE.width" :height="NODE.height" label="what you see" :value="FACTS.badgeBefore" :state="nodeState(step, 2)" :beat="step" />
      <text class="tl-caption" :class="{ 'is-shown': step === 0 }" x="565" y="22" text-anchor="middle">all you can see</text>

      <g v-for="link in LINKS" :key="link.number" class="tl-marker" :class="linkClass(step, link)">
        <circle :cx="link.x" :cy="link.y" r="10" />
        <text :x="link.x" :y="link.y + 4" text-anchor="middle">{{ link.number }}</text>
      </g>

      <g v-for="(link, index) in LINKS" :key="link.name" class="tl-question" :class="linkClass(step, link)">
        <circle cx="12" :cy="160 + index * 38" r="10" />
        <text class="tl-number" x="12" :y="164 + index * 38" text-anchor="middle">{{ link.number }}</text>
        <text class="tl-name" x="34" :y="164 + index * 38">{{ link.name }}:</text>
        <text class="tl-ask" x="178" :y="164 + index * 38">{{ link.question }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.tl-marker circle,
.tl-question circle {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  stroke-width: 1;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.tl-marker,
.tl-question,
.tl-caption {
  opacity: 0.22;
  transition: opacity 0.45s ease;
}

.tl-caption {
  opacity: 0;
}

.tl-marker.is-shown,
.tl-question.is-shown,
.tl-caption.is-shown {
  opacity: 1;
}

.rv-stage svg .tl-marker text,
.rv-stage svg .tl-question .tl-number {
  font-size: 11px;
  font-weight: 700;
  fill: var(--rs-text-muted);
}

.tl-marker.is-lit circle,
.tl-question.is-lit circle {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.rv-stage svg .tl-marker.is-lit text,
.rv-stage svg .tl-question.is-lit .tl-number {
  fill: var(--rs-paper);
}

.rv-stage svg .tl-name {
  font-family: var(--rs-font-display);
  font-size: 14px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .tl-ask {
  font-size: 12.5px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .tl-question.is-lit .tl-ask {
  fill: var(--rs-text);
}

.rv-stage svg .tl-caption {
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  fill: var(--rs-orange);
}
</style>
