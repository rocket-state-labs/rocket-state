<script setup lang="ts">
/**
 * The requests of one async pod over time: started, replaced by a newer one,
 * answered late, answered in time, repeated and cancelled, with what the pod
 * shows at each moment.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode, { type NodeState } from './visual/VisualNode.vue';

const code = [
  "posts$.fetch('ada', 1); // request A",
  "posts$.fetch(undefined, 2); // request B: keeps 'ada', changes the page",
  'posts$.refetch(); // request C: the same arguments again',
  'posts$.cancel();',
];

const steps: VisualStep[] = [
  { caption: "posts$.fetch('ada', 1) starts request A. isLoading is true.", line: 0 },
  {
    caption:
      "posts$.fetch(undefined, 2) keeps 'ada', changes the page and starts request B. A's cancel function is told reason.replaced.",
    line: 1,
  },
  { caption: 'A answers late. Its response is discarded: only the newest request can write.', line: 1 },
  { caption: 'B answers. data is written and isLoading is false.', line: 1 },
  { caption: "posts$.refetch() repeats ('ada', 2) as request C.", line: 2 },
  { caption: 'posts$.cancel() stops waiting, and tells C reason.cancelled. data keeps what B wrote.', line: 3 },
];

function requestA(step: number): NodeState {
  if (step === 0) {
    return 'lit';
  }
  return step === 1 ? 'stale' : 'dim';
}

function requestB(step: number): NodeState {
  if (step === 1 || step === 2) {
    return 'lit';
  }
  return step === 3 ? 'flash' : 'dim';
}

function requestC(step: number): NodeState {
  return step === 4 ? 'lit' : 'stale';
}

const NOTE_A = [undefined, 'reason.replaced', 'response discarded'];
</script>

<template>
  <StepFrame title="posts.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 296" role="img" aria-label="Requests of an async pod over time">
      <text class="rv-quiet" x="12" y="14">time</text>
      <line class="rv-rule" x1="48" y1="10" x2="628" y2="10" />
      <path class="rv-rule" d="M622 6 L628 10 L622 14" fill="none" />

      <VisualNode :x="12" :y="28" :width="230" label="request A" value="fetchPosts('ada', 1)" :state="requestA(step)" :note="NOTE_A[step]" />
      <VisualNode :x="150" :y="92" :width="250" label="request B" value="fetchPosts('ada', 2)" :state="requestB(step)" :beat="step" :note="step === 3 ? 'writes data' : undefined" :class="{ 'rv-fade': true, 'is-hidden': step < 1 }" />
      <VisualNode :x="398" :y="156" :width="230" label="request C" value="fetchPosts('ada', 2)" :state="requestC(step)" :note="step === 5 ? 'reason.cancelled' : undefined" note-place="below" :class="{ 'rv-fade': true, 'is-hidden': step < 4 }" />

      <line class="rv-rule" x1="12" y1="232" x2="628" y2="232" />
      <VisualNode :x="12" :y="244" :width="150" label="isLoading" :value="step === 3 || step === 5 ? 'false' : 'true'" :state="step === 3 || step === 5 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="174" :y="244" :width="250" label="data" :value="step >= 3 ? `posts of 'ada', page 2` : 'undefined'" :state="step === 3 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="436" :y="244" :width="192" label="remembered arguments" :value="step === 0 ? `('ada', 1)` : `('ada', 2)`" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
    </svg>
  </StepFrame>
</template>
