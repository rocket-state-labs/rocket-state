<script setup lang="ts">
/**
 * An optimistic change with a way back: a savepoint, the change shown at once, the
 * server's refusal, and the value put back in one change.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const savepoint = profile$.snapshot();',
  'profile$.username.set(nextUsername);',
  'try {',
  '  await saveProfileToServer(profile$.peek());',
  '} catch {',
  '  profile$.restore(savepoint);',
  '}',
];

const steps: VisualStep[] = [
  { caption: 'Before the risky change, a savepoint: a copy of the value as it is.', line: 0 },
  { caption: 'The change is made at once. The screen shows the new name without waiting.', line: 1 },
  { caption: 'The server is asked, and refuses.', line: 3 },
  { caption: 'The savepoint is put back: one change, and everything that read the name runs once.', line: 5 },
];
</script>

<template>
  <StepFrame title="profile.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 162" role="img" aria-label="An optimistic update rolled back with a savepoint">
      <VisualWire d="M222 40 C222 96 122 70 122 106" :state="step === 0 ? 'lit' : 'idle'" :pulse="step === 0" :beat="step" />
      <VisualWire d="M122 106 C122 70 262 96 262 64" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />
      <VisualWire d="M352 40 L430 40" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M352 52 C400 52 400 129 430 129" :state="step === 1 || step === 3 ? 'lit' : 'idle'" :pulse="step === 1 || step === 3" :beat="step" :delay="step === 3 ? 320 : 0" />

      <VisualNode :x="132" :y="16" :width="220" :height="48" label="profile$.username" :value="step === 1 || step === 2 ? `'rocket_launch'` : `'rocket_dev'`" :state="step === 1 || step === 3 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="12" :y="106" :width="220" :height="48" label="savepoint" value="'rocket_dev'" :state="step === 0 ? 'flash' : step === 3 ? 'lit' : 'idle'" :beat="step" />
      <VisualNode :x="430" :y="16" :width="198" :height="48" label="the server" :value="step < 2 ? 'not asked' : 'refused'" :state="step === 2 ? 'stale' : step === 3 ? 'dim' : 'idle'" :note="step === 2 ? 'the request fails' : undefined" note-place="below" />
      <VisualNode :x="430" :y="106" :width="198" :height="48" label="the screen" :value="step === 1 || step === 2 ? 'rocket_launch' : 'rocket_dev'" :state="step === 1 || step === 3 ? 'flash' : 'idle'" :beat="step" :count="step === 0 ? 0 : step === 3 ? 2 : 1" />
    </svg>
  </StepFrame>
</template>
