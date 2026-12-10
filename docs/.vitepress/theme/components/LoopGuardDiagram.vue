<script setup lang="ts">
/**
 * A satellite that writes the pod it reads wakes itself. The guard stops it after
 * a hundred rounds with an error; a computed pod is the shape that cannot loop.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'satellite(() => {',
  '  tags$.set([...tags$.get()].sort()); // reads it, and writes it',
  '});',
  '',
  'const sorted$ = pod(() => [...tags$.get()].sort()); // derive instead',
];

const steps: VisualStep[] = [
  { caption: 'A satellite reads tags$ and writes it back sorted: a new array every time it runs.', line: 1 },
  { caption: 'Its own write wakes it. It writes again, which wakes it again.', line: 1 },
  {
    caption: 'After a hundred rounds the write that started it throws, with a message that names the cause, instead of freezing the page.',
    line: 1,
  },
  { caption: 'Derive the value instead. A computed pod reads and never writes, so there is nothing to loop.', line: 4 },
];

const ROUNDS = [1, 3, 100, 100];
</script>

<template>
  <StepFrame title="tags.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 176" role="img" aria-label="A satellite that writes the pod it reads, and the computed pod that replaces it">
      <g class="rv-fade" :class="{ 'is-hidden': step === 3 }">
        <VisualWire d="M222 38 C290 14 350 14 418 38" :state="step === 2 ? 'dim' : 'lit'" :pulse="step <= 1" :beat="step" />
        <VisualWire d="M418 58 C350 82 290 82 222 58" :state="step === 2 ? 'dim' : 'lit'" :pulse="step === 1" :beat="step" :delay="320" />
        <text class="rv-quiet" x="320" y="14" text-anchor="middle">reads</text>
        <text class="rv-quiet" x="320" y="92" text-anchor="middle">writes</text>
        <VisualNode :x="418" :y="24" :width="190" label="satellite" :value="step === 2 ? 'stopped' : 'sorts and writes'" :state="step === 2 ? 'stale' : step === 1 ? 'flash' : 'lit'" :beat="step" :count="ROUNDS[step]" />
      </g>
      <text class="rv-note rv-fade" :class="{ 'is-hidden': step !== 2 }" x="320" y="122" text-anchor="middle">Rocket State: a satellite keeps updating a pod it reads</text>

      <VisualNode :x="32" :y="24" :width="190" label="tags$" value="['b', 'a']" :state="step === 1 ? 'flash' : step === 3 ? 'lit' : 'idle'" :beat="step" />

      <g class="rv-fade" :class="{ 'is-hidden': step !== 3 }">
        <VisualWire d="M222 47 L418 47" state="lit" :pulse="step === 3" :beat="step" />
        <text class="rv-quiet" x="320" y="38" text-anchor="middle">reads</text>
        <VisualNode :x="418" :y="24" :width="190" label="sorted$ · computed" value="['a', 'b']" state="flash" :beat="step" note="never writes" note-place="below" />
      </g>
    </svg>
  </StepFrame>
</template>
