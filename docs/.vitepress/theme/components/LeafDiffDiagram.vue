<script setup lang="ts">
/**
 * A dispatch: the reducer returns a state built from new objects, the result is
 * compared with the state leaf by leaf, and only the leaf that differs is written.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const app$ = reducerPod(reducer, {',
  "  user: { name: 'Ada', visits: 0 },",
  "  theme: 'dark',",
  '});',
  '',
  'app$.dispatch((type) => ({ type: type.visit }));',
];

const steps: VisualStep[] = [
  { caption: 'A reducer pod with three leaves. A badge counts how often the readers of that leaf were told.', line: 0 },
  {
    caption: 'An action is dispatched. The reducer returns a state built from new objects: by reference, everything changed.',
    line: 5,
  },
  { caption: 'The result is compared with the state, leaf by leaf. Two leaves are equal, and are left exactly as they are.', line: 5 },
  { caption: 'One differs. visits is written, and only what read visits runs.', line: 5 },
];
</script>

<template>
  <StepFrame title="app.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 200" role="img" aria-label="A reducer's result compared with the state leaf by leaf">
      <VisualWire d="M142 100 L176 100" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire d="M386 92 C412 92 412 41 438 41" :state="step >= 2 ? 'dim' : 'idle'" />
      <VisualWire d="M386 100 L438 100" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />
      <VisualWire d="M386 108 C412 108 412 159 438 159" :state="step >= 2 ? 'dim' : 'idle'" />

      <VisualNode :x="12" :y="77" :width="130" label="action" value="visit" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="176" :y="77" :width="210" label="the reducer returns" :value="step === 0 ? 'nothing yet' : 'all new objects'" :state="step === 1 ? 'flash' : step === 2 ? 'lit' : 'idle'" :beat="step" :note="step === 2 ? 'compared leaf by leaf' : undefined" note-place="below" />

      <VisualNode :x="438" :y="18" :width="190" :label="step >= 2 ? 'user.name · equal' : 'user.name'" value="'Ada'" :state="step >= 2 ? 'dim' : 'idle'" :count="0" />
      <VisualNode :x="438" :y="77" :width="190" label="user.visits" :value="step === 3 ? '1' : '0'" :state="step === 3 ? 'flash' : step === 2 ? 'lit' : 'idle'" :beat="step" :count="step === 3 ? 1 : 0" />
      <VisualNode :x="438" :y="136" :width="190" :label="step >= 2 ? 'theme · equal' : 'theme'" value="'dark'" :state="step >= 2 ? 'dim' : 'idle'" :count="0" />
    </svg>
  </StepFrame>
</template>
