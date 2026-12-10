<script setup lang="ts">
/**
 * A value computed along two paths from one source: what a write marks, what is
 * worked out again, in which order, and how often.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode, { type NodeState } from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const withTax$ = pod(() => price$.get() * 1.2);',
  'const discount$ = pod(() => price$.get() * 0.1);',
  'const total$ = pod(() => withTax$.get() - discount$.get());',
  'satellite(() => show(total$.get()));',
  '',
  'price$.set(200);',
];

const steps: VisualStep[] = [
  { caption: 'total$ is computed from price$ along two paths. That shape is called a diamond.', line: 2 },
  {
    caption:
      'price$ changes. The three computed pods are only marked stale. Nothing is recalculated yet.',
    line: 5,
  },
  {
    caption:
      'The satellite reads total$, which reads withTax$ and discount$. Each recalculates once, from the new price.',
    line: 3,
  },
  {
    caption:
      'total$ recalculates once, with both new values, and the satellite runs once. Nothing ever saw a half-updated total.',
    line: 3,
  },
];

/** The two pods in the middle: stale after the write, worked out when total$ asks. */
function middle(step: number): NodeState {
  if (step === 1) {
    return 'stale';
  }
  return step === 2 ? 'flash' : 'idle';
}

function total(step: number): NodeState {
  if (step === 1 || step === 2) {
    return 'stale';
  }
  return step === 3 ? 'flash' : 'idle';
}
</script>

<template>
  <StepFrame title="pricing.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 316" role="img" aria-label="A diamond-shaped dependency graph">
      <VisualWire d="M290 54 C290 78 155 72 155 96" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire d="M350 54 C350 78 485 72 485 96" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire d="M155 142 C155 166 290 160 290 184" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1 || step === 3" :beat="step" :delay="step === 1 ? 260 : 0" />
      <VisualWire d="M485 142 C485 166 350 160 350 184" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1 || step === 3" :beat="step" :delay="step === 1 ? 260 : 0" />
      <VisualWire d="M320 230 L320 262" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" :delay="260" />

      <VisualNode :x="245" :y="8" :width="150" label="price$" :value="step === 0 ? '100' : '200'" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="80" :y="96" :width="150" label="withTax$" :value="step >= 2 ? '240' : '120'" :state="middle(step)" :beat="step" :count="step >= 2 ? 1 : 0" :note="step === 1 ? 'stale' : undefined" note-place="left" />
      <VisualNode :x="410" :y="96" :width="150" label="discount$" :value="step >= 2 ? '20' : '10'" :state="middle(step)" :beat="step" :count="step >= 2 ? 1 : 0" :note="step === 1 ? 'stale' : undefined" />
      <VisualNode :x="245" :y="184" :width="150" label="total$" :value="step >= 3 ? '220' : '110'" :state="total(step)" :beat="step" :count="step >= 3 ? 1 : 0" :note="step === 1 ? 'stale' : step === 2 ? 'being read' : undefined" />
      <VisualNode :x="220" :y="262" :width="200" label="satellite · show" :value="step >= 3 ? 'shows 220' : 'shows 110'" :state="step === 2 ? 'lit' : step === 3 ? 'flash' : 'idle'" :beat="step" :count="step >= 3 ? 1 : 0" />
    </svg>
  </StepFrame>
</template>
