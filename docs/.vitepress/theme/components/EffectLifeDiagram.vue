<script setup lang="ts">
/**
 * `useSatellite()` from mount to unmount: it runs after the mount, runs again when
 * a pod it read changes (its cleanup first), and the component never renders for it.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const code = [
  'useSatellite(() => {',
  '  const connection = connectToRoom(room$.get());',
  '  return () => connection.close();',
  '});',
  '',
  "room$.set('launch');",
];

const steps: VisualStep[] = [
  { caption: 'The component has mounted. The effect runs for the first time, and reads room$.', line: 1 },
  { caption: 'room$ changes. The cleanup of the last run is called first: the old connection closes.', line: 2 },
  {
    caption: 'Then the effect runs again and opens the new room. The component did not render for any of it.',
    line: 1,
  },
  {
    caption: 'The component unmounts. The cleanup runs once more, and the satellite lets go of every pod it read.',
    line: 2,
  },
];

const CONNECTIONS = ['general · open', 'general · closed', 'launch · open', 'launch · closed'];
</script>

<template>
  <StepFrame title="RoomConnection.tsx" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 170" role="img" aria-label="A component's satellite from mount to unmount">
      <VisualWire d="M162 47 L212 47" :state="step === 3 ? 'dim' : step === 1 || step === 2 ? 'lit' : 'idle'" :pulse="step === 1" :beat="step" />
      <VisualWire d="M412 47 L462 47" :state="step === 0 ? 'idle' : 'lit'" :pulse="step >= 1" :beat="step" :delay="step === 1 ? 260 : 0" />
      <VisualWire d="M312 70 L312 106" :state="step === 3 ? 'dim' : 'idle'" />

      <VisualNode :x="12" :y="24" :width="150" label="room$" :value="step === 0 ? `'general'` : `'launch'`" :state="step === 1 ? 'flash' : 'idle'" :beat="step" />
      <VisualNode :x="212" :y="24" :width="200" label="useSatellite" :value="step === 3 ? 'disconnected' : step === 1 ? 'cleaning up' : 'reads room$'" :state="step === 3 ? 'dim' : step === 2 ? 'flash' : step === 1 ? 'stale' : 'lit'" :beat="step" :count="step >= 2 ? 2 : 1" />
      <VisualNode :x="462" :y="24" :width="166" label="connection" :value="CONNECTIONS[step]" :state="step === 0 ? 'lit' : step === 2 ? 'flash' : 'stale'" :beat="step" />

      <VisualNode :x="212" :y="106" :width="200" label="RoomConnection" :value="step === 3 ? 'unmounted' : 'mounted'" :state="step === 3 ? 'dim' : 'idle'" :count="1" note="renders" note-place="right" />
      <text class="rv-quiet" x="12" y="134">the badge counts runs,</text>
      <text class="rv-quiet" x="12" y="148">and renders</text>
    </svg>
  </StepFrame>
</template>
