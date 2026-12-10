<script setup lang="ts">
/**
 * How a type written once reaches every pod under it: each key is a pod of its
 * own type, and a write of another type is refused by the compiler.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'interface User { name: string; visits: number }',
  "const user$ = pod<User>({ name: 'Ada', visits: 3 });",
  '',
  "user$.name.set('Grace');",
  "user$.visits.set('four'); // does not compile",
];

const steps: VisualStep[] = [
  { caption: 'One interface, written once. The pod takes its type from it.', line: 1 },
  { caption: 'Every key is a pod of its own type. user$.name is a Pod<string>, so .set() takes a string.', line: 3 },
  { caption: 'user$.visits is a Pod<number>. A string is refused in your editor, before the code ever runs.', line: 4 },
];
</script>

<template>
  <StepFrame title="user.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 170" role="img" aria-label="Types flowing from a pod to its child pods">
      <VisualWire d="M172 78 C196 78 196 47 220 47" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire d="M172 92 C196 92 196 123 220 123" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M400 47 L448 47" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" :delay="260" />
      <VisualWire d="M400 123 L448 123" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" :delay="260" />

      <VisualNode :x="12" :y="62" :width="160" label="user$" value="Pod<User>" :state="step === 0 ? 'flash' : 'lit'" :beat="step" />

      <VisualNode :x="220" :y="24" :width="180" label="user$.name" value="Pod<string>" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="448" :y="24" :width="180" label=".set('Grace')" value="a string: compiles" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />

      <VisualNode :x="220" :y="100" :width="180" label="user$.visits" value="Pod<number>" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="448" :y="100" :width="180" label=".set('four')" :value="step === 2 ? 'not a number' : 'a string'" :state="step === 2 ? 'stale' : 'idle'" :note="step === 2 ? 'a compile error' : undefined" note-place="below" />
    </svg>
  </StepFrame>
</template>
