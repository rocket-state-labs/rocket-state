<script setup lang="ts">
/**
 * Three writes that belong together, made one by one and then as one launch:
 * how often their reader runs, and what it sees each time.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode, { type NodeState } from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'satellite(() => save(firstName$.get(), lastName$.get(), age$.get()));',
  '',
  "firstName$.set('Grace');",
  "lastName$.set('Hopper');",
  'age$.set(37);',
  '',
  'launchPods(() => {',
  "  firstName$.set('Ada'); lastName$.set('Lovelace'); age$.set(36);",
  '});',
];

const steps: VisualStep[] = [
  { caption: 'Three pods, and one satellite that reads all three.', line: 0 },
  { caption: 'One write: the satellite runs, and saves a first name with the old last name.', line: 2 },
  { caption: 'The second write: it runs again, still with a half-finished form.', line: 3 },
  { caption: 'The third: three writes, three runs, two of them with data that never should have been saved.', line: 4 },
  {
    caption: 'Inside launchPods() the three pods are updated straight away, and the satellite waits.',
    line: 7,
  },
  { caption: 'When the launch completes the satellite runs once, with all three new values.', line: 8 },
];

const SAVED = ['Ada Lovelace, 36', 'Grace Lovelace, 36', 'Grace Hopper, 36', 'Grace Hopper, 37', 'Grace Hopper, 37', 'Ada Lovelace, 36'];
const RUNS = [0, 1, 2, 3, 0, 1];

function pod(step: number, writtenAt: number): NodeState {
  if (step === writtenAt || step === 4) {
    return 'flash';
  }
  return step === 5 ? 'lit' : 'idle';
}

function satelliteState(step: number): NodeState {
  if (step === 4) {
    return 'stale';
  }
  return step >= 1 ? 'flash' : 'idle';
}
</script>

<template>
  <StepFrame title="profile.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 226" role="img" aria-label="Three pod writes reaching one satellite">
      <rect class="rv-band rv-fade" :class="{ 'is-hidden': step < 4 }" x="16" y="6" width="204" height="212" rx="14" />
      <text class="rv-note rv-fade" :class="{ 'is-hidden': step < 4 }" x="232" y="24">one launch</text>

      <VisualWire d="M206 41 C320 41 300 113 410 113" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1 || step === 5" :beat="step" />
      <VisualWire d="M206 113 L410 113" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2 || step === 5" :beat="step" />
      <VisualWire d="M206 185 C320 185 300 113 410 113" :state="step >= 3 ? 'lit' : 'idle'" :pulse="step === 3 || step === 5" :beat="step" />

      <VisualNode :x="30" :y="18" :width="176" label="firstName$" :value="step >= 1 && step <= 3 ? `'Grace'` : `'Ada'`" :state="pod(step, 1)" :beat="step" />
      <VisualNode :x="30" :y="90" :width="176" label="lastName$" :value="step >= 2 && step <= 3 ? `'Hopper'` : `'Lovelace'`" :state="pod(step, 2)" :beat="step" />
      <VisualNode :x="30" :y="162" :width="176" label="age$" :value="step === 3 ? '37' : '36'" :state="pod(step, 3)" :beat="step" />

      <VisualNode :x="410" :y="86" :width="214" :height="54" label="satellite · save" :value="SAVED[step]" :state="satelliteState(step)" :beat="step" :count="RUNS[step]" :note="step === 4 ? 'waiting' : step === 2 || step === 1 ? 'half-finished' : undefined" note-place="below" />
      <text class="rv-quiet" x="410" y="76">{{ step < 4 ? 'runs: three separate writes' : 'runs: one launch' }}</text>
    </svg>
  </StepFrame>
</template>
