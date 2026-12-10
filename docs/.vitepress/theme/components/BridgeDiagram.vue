<script setup lang="ts">
/**
 * Moving to pods one screen at a time: a value from the store an app has today
 * becomes a pod in the same render, and everything under that component reads
 * pods. When the store itself has moved, the bridge is deleted and nothing below
 * it changes.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const name = useStore(selectName); // the store you have today',
  'const name$ = useSyncedPod(name); // a pod, in the same render',
  'return <Banner name$={name$} />; // memoized, and reads the pod',
];

const steps: VisualStep[] = [
  { caption: 'Your store stays. One component reads it with the hook it always used.', line: 0 },
  { caption: 'useSyncedPod() hands that value to a pod in the same render. The two are never out of step.', line: 1 },
  {
    caption:
      'The store changes. The bridge renders and the pod follows. Below it, Banner is given the same pod and does not render: only the leaf that shows the name does.',
    line: 2,
  },
  { caption: 'When the store itself becomes a pod, delete the bridge. Everything below it reads pods already.' },
];
</script>

<template>
  <StepFrame title="Greeting.tsx" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 176" role="img" aria-label="A value from an existing store bridged into a pod">
      <text class="rv-quiet" x="12" y="14">{{ step === 3 ? 'moved' : 'not moved yet' }}</text>
      <text class="rv-quiet" x="212" y="14">the bridge</text>
      <text class="rv-quiet" x="462" y="14">already on pods</text>

      <VisualWire d="M162 47 L212 47" :state="step === 3 ? 'dim' : step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M312 70 L312 110" :state="step === 3 ? 'dim' : step >= 1 ? 'lit' : 'idle'" :pulse="step === 1 || step === 2" :beat="step" :delay="step === 2 ? 220 : 0" />
      <VisualWire d="M412 133 L462 133" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" :delay="440" />
      <VisualWire d="M412 47 L462 47" :state="step === 3 ? 'dim' : 'idle'" />

      <VisualNode :x="12" :y="24" :width="150" label="your store today" :value="step >= 2 ? `'Grace'` : `'Ada'`" :state="step === 3 ? 'dim' : step === 2 ? 'flash' : step === 0 ? 'lit' : 'idle'" :beat="step" />
      <VisualNode :x="212" :y="24" :width="200" label="Greeting" value="useSyncedPod(name)" :state="step === 3 ? 'dim' : step === 2 ? 'flash' : step <= 1 ? 'lit' : 'idle'" :beat="step" :count="step >= 2 ? 2 : 1" />
      <VisualNode :x="212" :y="110" :width="200" :label="step === 3 ? 'name$ · the state now' : 'name$ · a pod'" :value="step >= 2 ? `'Grace'` : `'Ada'`" :state="step === 1 || step === 2 ? 'flash' : step === 3 ? 'lit' : 'idle'" :beat="step" :class="{ 'rv-fade': true, 'is-hidden': step === 0 }" />

      <VisualNode :x="462" :y="24" :width="166" label="Banner · memo" value="given name$" :state="step === 3 ? 'lit' : 'idle'" :count="1" :note="step === 2 ? 'does not render' : undefined" note-place="below" />
      <VisualNode :x="462" :y="110" :width="166" label="<Satellite>" :value="step >= 2 ? 'Hello, Grace' : 'Hello, Ada'" :state="step === 2 ? 'flash' : step === 3 ? 'lit' : 'idle'" :beat="step" :count="step >= 2 ? 2 : 1" />
    </svg>
  </StepFrame>
</template>
