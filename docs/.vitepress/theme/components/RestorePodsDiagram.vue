<script setup lang="ts">
/**
 * `restorePods()` with one pod kept: which pods go back to the value they were
 * created with, which are left as they are, and which it never looks at.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode, { type NodeState } from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'export function logout() {',
  '  restorePods({ except: [settings$] });',
  '}',
];

const steps: VisualStep[] = [
  { caption: 'An app in use. Three pods hold another value than they were created with.' },
  {
    caption: 'restorePods() puts every changed pod back, except the ones you list. The settings stay.',
    line: 1,
  },
  {
    caption: 'It is one launch: a reader of several pods that were reset runs once. Pods that never changed, and pods a component owns, are not looked at.',
    line: 1,
  },
];

function reset(step: number): NodeState {
  if (step === 0) {
    return 'lit';
  }
  return step === 1 ? 'flash' : 'idle';
}
</script>

<template>
  <StepFrame title="session.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 222" role="img" aria-label="Which pods restorePods resets">
      <VisualWire d="M196 43 C250 43 250 66 304 66" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
      <VisualWire d="M196 105 C250 105 250 82 304 82" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" :delay="120" />

      <VisualNode :x="12" :y="20" :width="184" :label="step === 0 ? 'session$ · changed' : 'session$ · reset'" :value="step === 0 ? `token: 'abc'` : 'token: null'" :state="reset(step)" :beat="step" />
      <VisualNode :x="12" :y="82" :width="184" :label="step === 0 ? 'cart$ · changed' : 'cart$ · reset'" :value="step === 0 ? '2 items' : '0 items'" :state="reset(step)" :beat="step" />
      <VisualNode :x="304" :y="51" :width="230" label="a satellite" :value="step < 2 ? 'signed in, 2 items' : 'signed out, 0 items'" :state="step === 2 ? 'flash' : 'idle'" :beat="step" :count="step === 2 ? 1 : 0" note="reads session$ and cart$" note-place="below" />

      <line class="rv-rule" x1="12" y1="146" x2="628" y2="146" />
      <text class="rv-quiet" x="12" y="164">{{ step === 0 ? 'three more pods' : 'left as they are' }}</text>
      <VisualNode :x="12" :y="172" :width="184" :label="step === 0 ? 'settings$ · changed' : 'settings$ · in except'" value="theme: 'light'" :state="step === 0 ? 'lit' : step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="218" :y="172" :width="194" label="catalog$" value="never changed" :state="step >= 1 ? 'dim' : 'idle'" />
      <VisualNode :x="434" :y="172" :width="194" label="usePod() in a form" value="the component's own" :state="step >= 1 ? 'dim' : 'idle'" />
    </svg>
  </StepFrame>
</template>
