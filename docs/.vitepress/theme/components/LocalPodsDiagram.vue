<script setup lang="ts">
/**
 * Two mounted instances of one component: each `usePod()` call made a pod of its
 * own, a bare `restorePods()` leaves them alone, and a pod goes with its component.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'function CommentBox() {',
  "  const draft$ = usePod({ text: '' }); // one per mounted box",
  '  // ...',
  '}',
  '',
  'restorePods(); // a log out, somewhere else in the app',
];

const steps: VisualStep[] = [
  { caption: 'Two boxes are on screen. Each call of usePod() made a pod of its own.', line: 1 },
  {
    caption: 'Typing in the first box writes the first pod, and its textarea renders. The second box hears nothing.',
    line: 1,
  },
  {
    caption: 'The app logs out and resets its state. The pods of mounted components are left alone: a draft is not lost.',
    line: 5,
  },
  { caption: 'The first box unmounts. Its pod goes with it, with nothing to clean up.', line: 0 },
];
</script>

<template>
  <StepFrame title="CommentBox.tsx" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 214" role="img" aria-label="Two component instances, each with its own pod">
      <text class="rv-quiet" x="12" y="14">mounted</text>
      <text class="rv-quiet" x="246" y="14">its pod</text>
      <text class="rv-quiet" x="470" y="14">what renders</text>

      <g class="rv-fade" :class="{ 'is-hidden': step === 3 }">
        <VisualWire d="M196 47 L246 47" :state="step === 1 ? 'lit' : 'idle'" />
        <VisualWire d="M420 47 L470 47" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
        <VisualNode :x="12" :y="24" :width="184" label="CommentBox" value="on the post" :state="step === 1 ? 'lit' : 'idle'" />
        <VisualNode :x="246" :y="24" :width="174" label="draft$" :value="step >= 1 ? `text: 'Nice'` : `text: ''`" :state="step === 1 ? 'flash' : step === 2 ? 'lit' : 'idle'" :beat="step" />
        <VisualNode :x="470" :y="24" :width="158" label="its textarea" :value="step >= 1 ? 'Nice' : 'empty'" :state="step === 1 ? 'flash' : 'idle'" :beat="step" :count="step >= 1 ? 1 : 0" />
      </g>
      <text class="rv-note rv-fade" :class="{ 'is-hidden': step !== 3 }" x="12" y="52">unmounted: the pod is ordinary memory, and is collected</text>

      <VisualWire d="M196 109 L246 109" />
      <VisualWire d="M420 109 L470 109" />
      <VisualNode :x="12" :y="86" :width="184" label="CommentBox" value="on a reply" />
      <VisualNode :x="246" :y="86" :width="174" label="draft$" value="text: ''" :state="step === 2 ? 'lit' : 'idle'" />
      <VisualNode :x="470" :y="86" :width="158" label="its textarea" value="empty" :count="0" />

      <line class="rv-rule" x1="12" y1="148" x2="628" y2="148" />
      <VisualWire d="M196 185 L246 185" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualNode :x="12" :y="162" :width="184" label="elsewhere" value="restorePods()" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="246" :y="162" :width="174" label="session$ · app state" :value="step >= 2 ? 'signed out' : 'signed in'" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />
      <text class="rv-note rv-fade" :class="{ 'is-hidden': step !== 2 }" x="470" y="189">the drafts stay</text>
    </svg>
  </StepFrame>
</template>
