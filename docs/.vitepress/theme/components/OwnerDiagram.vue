<script setup lang="ts">
/**
 * One module owns a pod: it keeps the writable pod to itself and exports a
 * read-only view and the functions that may change it.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const authState$ = pod({ token: null }); // private',
  'export const auth$ = authState$.readonly();',
  'export function signIn(token) { authState$.set({ token }); }',
];

const steps: VisualStep[] = [
  { caption: 'One module owns the pod. It exports a view of it, and the functions that may change it.', line: 0 },
  { caption: 'Any module reads the view as it would any pod, and is told when it changes.', line: 1 },
  { caption: 'signIn() is the way in. It writes the private pod, and every reader of the view runs.', line: 2 },
  { caption: 'Code elsewhere cannot write around it: the view has no .set(), in the types or at run time.', line: 1 },
];
</script>

<template>
  <StepFrame title="auth/state.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 176" role="img" aria-label="A private pod, its read-only view, and the modules around it">
      <text class="rv-quiet" x="12" y="14">auth/state.ts</text>
      <text class="rv-quiet" x="448" y="14">other modules</text>
      <line class="rv-rule" x1="424" y1="6" x2="424" y2="170" />

      <VisualWire d="M162 47 L212 47" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M302 70 L302 110" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" :delay="220" />
      <VisualWire d="M392 133 L448 133" :state="step === 1 || step === 2 ? 'lit' : 'idle'" :pulse="step === 1 || step === 2" :beat="step" :delay="step === 2 ? 440 : 0" />

      <VisualNode :x="12" :y="24" :width="150" label="exported" value="signIn()" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="212" :y="24" :width="180" label="authState$ · private" :value="step >= 2 ? 'signed in' : 'signed out'" :state="step === 2 ? 'flash' : step === 0 ? 'lit' : 'idle'" :beat="step" />
      <VisualNode :x="212" :y="110" :width="180" label="auth$ · exported view" :value="step >= 2 ? 'signed in' : 'signed out'" :state="step === 0 || step === 1 ? 'lit' : step === 2 ? 'flash' : 'idle'" :beat="step" />

      <VisualNode :x="448" :y="24" :width="180" label="any other code" value="auth$.set(…)" :state="step === 3 ? 'stale' : 'dim'" :note="step === 3 ? 'no such method' : undefined" note-place="below" />
      <VisualNode :x="448" :y="110" :width="180" label="ProfileName" value="reads auth$" :state="step === 2 ? 'flash' : step === 1 ? 'lit' : 'idle'" :beat="step" :count="step >= 2 ? 1 : 0" />
    </svg>
  </StepFrame>
</template>
