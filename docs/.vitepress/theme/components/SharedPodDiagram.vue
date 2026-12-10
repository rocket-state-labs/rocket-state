<script setup lang="ts">
/**
 * Why request data must not go into a module-level pod while rendering on a
 * server: the process has one copy for every request. And the shape that cannot
 * leak: a pod made by the render itself.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  '// state/user.ts: one copy in the server process',
  'export const user$ = pod<User | null>(null);',
  '',
  'user$.set(await loadUser(request)); // while rendering: do not',
  '',
  'const profile$ = usePod(initialProfile); // a pod of this render',
];

const steps: VisualStep[] = [
  { caption: 'One server process, one user$, and two requests being rendered.', line: 1 },
  { caption: "Ada's request writes Ada into the pod and goes on rendering.", line: 3 },
  { caption: "Grace's request writes Grace, before Ada's render has read the pod.", line: 3 },
  { caption: "Ada's page is rendered from the pod, and greets Grace: one user's data in another user's HTML.", line: 3 },
  {
    caption: 'With usePod() inside a provider, every render makes its own pod. Nothing is shared, so nothing can cross.',
    line: 5,
  },
];

const SHARED_VALUES = ['null', 'Ada', 'Grace', 'Grace', 'Grace'];
</script>

<template>
  <StepFrame title="server render" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 178" role="img" aria-label="Two requests sharing one module-level pod on a server">
      <text class="rv-quiet" x="12" y="14">request</text>
      <text class="rv-quiet" x="232" y="14">{{ step === 4 ? 'a pod per render' : 'the pod' }}</text>
      <text class="rv-quiet" x="462" y="14">HTML sent</text>

      <!-- One shared pod -->
      <g class="rv-fade" :class="{ 'is-hidden': step === 4 }">
        <VisualWire d="M172 47 C202 47 202 80 232 80" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
        <VisualWire d="M172 133 C202 133 202 100 232 100" :state="step === 2 ? 'lit' : 'idle'" :pulse="step === 2" :beat="step" />
        <VisualWire d="M412 80 C437 80 437 47 462 47" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" />
        <VisualWire d="M412 100 C437 100 437 133 462 133" :state="step === 3 ? 'lit' : 'idle'" :pulse="step === 3" :beat="step" :delay="140" />
        <VisualNode :x="232" :y="67" :width="180" label="user$ · module level" :value="SHARED_VALUES[step]" :state="step === 1 || step === 2 ? 'flash' : step === 3 ? 'lit' : 'idle'" :beat="step" />
      </g>

      <!-- A pod per render -->
      <g class="rv-fade" :class="{ 'is-hidden': step !== 4 }">
        <VisualWire d="M172 47 L232 47" state="lit" :pulse="step === 4" :beat="step" />
        <VisualWire d="M412 47 L462 47" state="lit" :pulse="step === 4" :beat="step" :delay="200" />
        <VisualWire d="M172 133 L232 133" state="lit" :pulse="step === 4" :beat="step" />
        <VisualWire d="M412 133 L462 133" state="lit" :pulse="step === 4" :beat="step" :delay="200" />
        <VisualNode :x="232" :y="24" :width="180" label="profile$ · this render" value="Ada" state="lit" />
        <VisualNode :x="232" :y="110" :width="180" label="profile$ · this render" value="Grace" state="lit" />
      </g>

      <VisualNode :x="12" :y="24" :width="160" label="request" value="Ada's" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="12" :y="110" :width="160" label="request" value="Grace's" :state="step === 2 ? 'flash' : 'idle'" :beat="step" />

      <VisualNode :x="462" :y="24" :width="166" label="for Ada" :value="step === 3 ? 'Hello, Grace' : step === 4 ? 'Hello, Ada' : 'rendering'" :state="step === 3 ? 'stale' : step === 4 ? 'flash' : 'idle'" :beat="step" :note="step === 3 ? 'the wrong user' : undefined" note-place="below" />
      <VisualNode :x="462" :y="110" :width="166" label="for Grace" :value="step >= 3 ? 'Hello, Grace' : 'rendering'" :state="step === 4 ? 'flash' : 'idle'" :beat="step" />
    </svg>
  </StepFrame>
</template>
