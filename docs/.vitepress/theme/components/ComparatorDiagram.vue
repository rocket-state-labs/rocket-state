<script setup lang="ts">
/**
 * A pod with a rule of its own for what counts as a change: a write that the rule
 * accepts goes through to the pod and its readers, and one it refuses stops there.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const highScore$ = pod(0, (next, previous) => next > previous);',
  '',
  'highScore$.set(10);',
  'highScore$.set(4);',
  'highScore$.set(12);',
];

const steps: VisualStep[] = [
  { caption: 'A pod with a rule: a new value counts only when it is higher.', line: 0 },
  { caption: '10 is higher than 0. The write is applied, and the readers are told.', line: 2 },
  { caption: '4 is not higher than 10. The write stops at the rule: nothing is stored, and nobody is told.', line: 3 },
  { caption: '12 is higher. Applied, and the readers are told a second time.', line: 4 },
];

const WRITES = ['', 'set(10)', 'set(4)', 'set(12)'];
const RULES = ['next > previous', '10 > 0: true', '4 > 10: false', '12 > 10: true'];
const VALUES = ['0', '10', '10', '12'];
const TOLD = [0, 1, 1, 2];
/** What the pod's readers are doing at each step. */
const READERS = ['waiting', 'told', 'not told', 'told'];
</script>

<template>
  <StepFrame title="score.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 86" role="img" aria-label="Writes passing or stopping at a pod's comparator">
      <VisualWire d="M128 43 L162 43" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step >= 1" :beat="step" />
      <VisualWire d="M322 43 L356 43" :state="step === 2 ? 'dim' : step >= 1 ? 'lit' : 'idle'" :pulse="step === 1 || step === 3" :beat="step" :delay="240" />
      <VisualWire d="M470 43 L504 43" :state="step === 2 ? 'dim' : step >= 1 ? 'lit' : 'idle'" :pulse="step === 1 || step === 3" :beat="step" :delay="480" />

      <VisualNode :x="12" :y="20" :width="116" label="a write" :value="WRITES[step]" :state="step >= 1 ? 'flash' : 'idle'" :beat="step" :class="{ 'rv-fade': true, 'is-hidden': step === 0 }" />
      <VisualNode :x="162" :y="20" :width="160" label="shouldUpdate" :value="RULES[step]" :state="step === 2 ? 'stale' : step === 0 ? 'lit' : 'flash'" :beat="step" :note="step === 2 ? 'stops here' : undefined" note-place="below" />
      <VisualNode :x="356" :y="20" :width="114" label="highScore$" :value="VALUES[step]" :state="step === 1 || step === 3 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="504" :y="20" :width="124" label="readers" :value="READERS[step]" :state="step === 1 || step === 3 ? 'flash' : step === 2 ? 'dim' : 'idle'" :beat="step" :count="TOLD[step]" />
    </svg>
  </StepFrame>
</template>
