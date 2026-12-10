<script setup lang="ts">
/**
 * One write to one leaf of a tree: which objects are made anew, which are shared
 * with the value from before, and whose readers are told.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode, { type NodeState } from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'const state$ = pod({',
  "  user: { name: 'Ada', age: 36 },",
  "  settings: { theme: 'dark' },",
  '});',
  '',
  "state$.user.name.set('Grace');",
];

const steps: VisualStep[] = [
  { caption: 'State is a tree of plain objects. Every key is a pod of its own.', line: 0 },
  { caption: "state$.user.name.set('Grace') writes one leaf.", line: 5 },
  {
    caption:
      'A new user and a new root are made around it. age and settings are not copied: the new tree points at the very same objects.',
    line: 5,
  },
  {
    caption:
      'Readers of name, user and the root are told (the count in each corner). Readers of age, settings and theme never wake up.',
    line: 5,
  },
];

/** The tiles on the path from the leaf that was written up to the root. */
function onPath(step: number, isLeaf = false): NodeState {
  if (step === 1) {
    return isLeaf ? 'flash' : 'idle';
  }
  if (step === 2) {
    return 'lit';
  }
  return step === 3 ? 'flash' : 'idle';
}

/** Everything else: untouched, and left out of the telling. */
function offPath(step: number): NodeState {
  return step === 3 ? 'dim' : 'idle';
}
</script>

<template>
  <StepFrame title="state.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 262" role="img" aria-label="A state tree in which one leaf is written">
      <!-- Drawn from the leaf up: the way the write travels -->
      <VisualWire d="M105 204 C105 176 185 172 185 144" :state="step >= 1 ? 'lit' : 'idle'" :pulse="step === 1 || step === 3" :beat="step" />
      <VisualWire d="M185 98 C185 72 320 78 320 54" :state="step >= 2 ? 'lit' : 'idle'" :pulse="step === 2 || step === 3" :beat="step" :delay="step === 3 ? 180 : 0" />
      <VisualWire d="M260 204 C260 176 185 172 185 144" :state="step === 3 ? 'dim' : 'idle'" />
      <VisualWire d="M475 98 C475 72 320 78 320 54" :state="step === 3 ? 'dim' : 'idle'" />
      <VisualWire d="M475 204 L475 144" :state="step === 3 ? 'dim' : 'idle'" />

      <VisualNode :x="245" :y="8" :width="150" label="state$" value="{ user, settings }" :state="onPath(step)" :beat="step" :count="step === 3 ? 1 : 0" :note="step === 2 ? 'new object' : undefined" />
      <VisualNode :x="110" :y="98" :width="150" label="user" value="{ name, age }" :state="onPath(step)" :beat="step" :count="step === 3 ? 1 : 0" :note="step === 2 ? 'new object' : undefined" note-place="left" />
      <VisualNode :x="400" :y="98" :width="150" label="settings" value="{ theme }" :state="offPath(step)" :count="0" :note="step === 2 ? 'same object' : undefined" />

      <VisualNode :x="30" :y="204" :width="150" label="name" :value="step === 0 ? `'Ada'` : `'Grace'`" :state="onPath(step, true)" :beat="step" :count="step === 3 ? 1 : 0" />
      <VisualNode :x="200" :y="204" :width="120" label="age" value="36" :state="offPath(step)" :count="0" :note="step === 2 ? 'same value' : undefined" note-place="right" />
      <VisualNode :x="400" :y="204" :width="150" label="theme" value="'dark'" :state="offPath(step)" :count="0" />
    </svg>
  </StepFrame>
</template>
