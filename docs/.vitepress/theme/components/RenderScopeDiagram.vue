<script setup lang="ts">
/**
 * One header written two ways: read with the hook, the component renders (and what
 * it returns with it); read in a `<Satellite>`, only that leaf does.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  '// read with the hook: Header renders',
  'const count = usePodValue(count$);',
  'return <h1>{count} messages <Avatar /></h1>;',
  '',
  '// read in a leaf: the leaf renders',
  'return <h1><Satellite>{count$}</Satellite> messages <Avatar /></h1>;',
  '',
  'count$.set(12);',
];

const steps: VisualStep[] = [
  { caption: 'One header, written two ways. Every piece has rendered once.', line: 7 },
  {
    caption:
      'count$ changes. Read with the hook, Header renders again, and so does what it returns: Avatar too, unless it is memoized.',
    line: 1,
  },
  {
    caption: 'Read in a <Satellite>, the same change renders the leaf. Header and Avatar are not called at all.',
    line: 5,
  },
];
</script>

<template>
  <StepFrame title="Header.tsx" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 196" role="img" aria-label="What renders when a value is read with the hook, and in a Satellite">
      <text class="rv-quiet" x="12" y="14">with usePodValue()</text>
      <text class="rv-quiet" x="336" y="14">with &lt;Satellite&gt;</text>
      <line class="rv-rule" x1="320" y1="6" x2="320" y2="190" />

      <!-- With the hook -->
      <VisualWire d="M82 72 L82 112" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire d="M234 72 L234 112" :state="step === 1 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" :delay="160" />
      <VisualNode :x="12" :y="26" :width="292" label="component" value="Header" :state="step === 1 ? 'flash' : step === 2 ? 'dim' : 'idle'" :beat="step" :count="step >= 1 ? 2 : 1" />
      <VisualNode :x="12" :y="112" :width="140" label="its text" :value="step >= 1 ? '12 messages' : '0 messages'" :state="step === 1 ? 'flash' : step === 2 ? 'dim' : 'idle'" :beat="step" />
      <VisualNode :x="164" :y="112" :width="140" label="component" value="Avatar" :state="step === 1 ? 'flash' : step === 2 ? 'dim' : 'idle'" :beat="step" :count="step >= 1 ? 2 : 1" :note="step === 1 ? 'renders with its parent' : undefined" note-place="below" />

      <!-- In a leaf -->
      <VisualWire d="M406 72 L406 112" :state="step === 2 ? 'lit' : 'idle'" />
      <VisualWire d="M558 72 L558 112" />
      <VisualNode :x="336" :y="26" :width="292" label="component" value="Header" :state="step === 1 ? 'dim' : 'idle'" :count="1" />
      <VisualNode :x="336" :y="112" :width="140" label="<Satellite>" :value="step >= 2 ? '12' : '0'" :state="step === 2 ? 'flash' : step === 1 ? 'dim' : 'idle'" :beat="step" :count="step >= 2 ? 2 : 1" :note="step === 2 ? 'the only render' : undefined" note-place="below" />
      <VisualNode :x="488" :y="112" :width="140" label="component" value="Avatar" :state="step === 1 ? 'dim' : 'idle'" :count="1" />
    </svg>
  </StepFrame>
</template>
