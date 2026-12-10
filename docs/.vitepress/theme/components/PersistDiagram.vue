<script setup lang="ts">
/**
 * A persisted pod across a reload: what was stored is laid over the pod's own
 * value, and every later change is written back. With `storage="async"` it is the
 * same with a storage that answers later (React Native's AsyncStorage): the pod is
 * usable at once, and `isHydrated` says when the stored value is in.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from './StepFrame.vue';
import VisualNode, { type NodeState } from './visual/VisualNode.vue';
import VisualWire from './visual/VisualWire.vue';

const props = withDefaults(defineProps<{ storage?: 'sync' | 'async' }>(), { storage: 'sync' });

/** What the drawing shows at one step. */
interface Frame {
  caption: string;
  line: number;
  stored: string;
  storedState: NodeState;
  pod: string;
  podState: NodeState;
  /** A word under the pod, on the right. */
  podNote?: string;
  /** `undefined` while the tile is not shown. */
  isHydrated?: string;
  isHydratedState?: NodeState;
  travels?: 'load' | 'save';
}

const STORED = `{ theme: 'dark' }`;
const OWN = `{ theme: 'light', fontSize: 14 }`;
const MERGED = `{ theme: 'dark', fontSize: 14 }`;
const CHANGED = `{ theme: 'dark', fontSize: 16 }`;

const SYNC_CODE = [
  'const settings$ = pod(',
  "  { theme: 'light', fontSize: 14 },",
  "  { persist: persist('settings') },",
  ');',
  '',
  'settings$.fontSize.set(16);',
];

const SYNC_FRAMES: Frame[] = [
  {
    caption: 'An earlier visit stored a theme. fontSize is a setting this release added.',
    line: 2,
    stored: STORED,
    storedState: 'lit',
    pod: OWN,
    podState: 'dim',
    podNote: 'not created yet',
  },
  {
    caption:
      'The pod is created. What was stored is laid over its own value, field by field: the theme is the stored one, and fontSize keeps its default.',
    line: 0,
    stored: STORED,
    storedState: 'idle',
    pod: MERGED,
    podState: 'flash',
    podNote: 'fontSize keeps its default',
    travels: 'load',
  },
  {
    caption:
      'With localStorage all of that happens before pod() returns, so isHydrated is true from the start. With AsyncStorage it is false until the read completes.',
    line: 0,
    stored: STORED,
    storedState: 'idle',
    pod: MERGED,
    podState: 'idle',
    isHydrated: 'true',
    isHydratedState: 'flash',
  },
  {
    caption: 'A change is written back: the whole value, once per launch.',
    line: 5,
    stored: CHANGED,
    storedState: 'flash',
    pod: CHANGED,
    podState: 'flash',
    isHydrated: 'true',
    isHydratedState: 'idle',
    travels: 'save',
  },
];

const ASYNC_CODE = [
  'const settings$ = pod(',
  "  { theme: 'light', fontSize: 14 },",
  "  { persist: persist({ key: 'settings', storage: AsyncStorage }) },",
  ');',
  '',
  'await liftoff(settings$.isHydrated);',
];

const ASYNC_FRAMES: Frame[] = [
  {
    caption: 'An earlier visit stored a theme. AsyncStorage answers a moment after it is asked.',
    line: 2,
    stored: STORED,
    storedState: 'lit',
    pod: OWN,
    podState: 'dim',
    podNote: 'not created yet',
  },
  {
    caption: 'The pod is created and can be read at once, with its own value. isHydrated is false: the read is on its way.',
    line: 0,
    stored: STORED,
    storedState: 'idle',
    pod: OWN,
    podState: 'lit',
    podNote: 'its own value, for now',
    isHydrated: 'false',
    isHydratedState: 'stale',
    travels: 'load',
  },
  {
    caption:
      'The stored value arrives and is laid over the pod, field by field. isHydrated turns true, and whoever waited for it goes on.',
    line: 5,
    stored: STORED,
    storedState: 'idle',
    pod: MERGED,
    podState: 'flash',
    podNote: 'fontSize keeps its default',
    isHydrated: 'true',
    isHydratedState: 'flash',
  },
];

const code = computed(() => (props.storage === 'async' ? ASYNC_CODE : SYNC_CODE));
const frames = computed(() => (props.storage === 'async' ? ASYNC_FRAMES : SYNC_FRAMES));
const steps = computed<VisualStep[]>(() => frames.value.map(({ caption, line }) => ({ caption, line })));
const storageLabel = computed(() => (props.storage === 'async' ? 'AsyncStorage · settings' : 'localStorage · settings'));

/** The frame of a step; the first one while the two lists are being swapped. */
function frameAt(step: number): Frame {
  return frames.value[step] ?? frames.value[0];
}
</script>

<template>
  <StepFrame title="settings.ts" :code="code" :steps="steps" v-slot="{ step }">
    <svg viewBox="0 0 640 152" role="img" aria-label="A persisted pod loading from storage and saving to it">
      <VisualWire d="M276 36 L364 36" :state="frameAt(step).travels === 'load' ? 'lit' : 'idle'" :pulse="frameAt(step).travels === 'load'" :beat="step" />
      <VisualWire d="M364 54 L276 54" :state="frameAt(step).travels === 'save' ? 'lit' : 'idle'" :pulse="frameAt(step).travels === 'save'" :beat="step" />
      <g class="rv-fade" :class="{ 'is-hidden': frameAt(step).isHydrated === undefined }">
        <VisualWire d="M404 70 L404 100" :state="frameAt(step).isHydratedState === 'flash' ? 'lit' : 'idle'" :pulse="frameAt(step).isHydratedState === 'flash'" :beat="step" />
      </g>
      <text class="rv-quiet rv-fade" :class="{ 'is-hidden': frameAt(step).travels !== 'load' }" x="320" y="26" text-anchor="middle">load</text>
      <text class="rv-quiet rv-fade" :class="{ 'is-hidden': frameAt(step).travels !== 'save' }" x="320" y="72" text-anchor="middle">save</text>

      <VisualNode :x="12" :y="20" :width="264" :height="50" :label="storageLabel" :value="frameAt(step).stored" :state="frameAt(step).storedState" :beat="step" />
      <VisualNode :x="364" :y="20" :width="264" :height="50" label="settings$" :value="frameAt(step).pod" :state="frameAt(step).podState" :beat="step" />
      <text class="rv-note rv-fade" :class="{ 'is-hidden': frameAt(step).podNote === undefined }" x="628" y="88" text-anchor="end">{{ frameAt(step).podNote }}</text>
      <VisualNode :x="364" :y="100" :width="160" label="settings$.isHydrated" :value="frameAt(step).isHydrated ?? 'true'" :state="frameAt(step).isHydratedState ?? 'idle'" :beat="step" :class="{ 'rv-fade': true, 'is-hidden': frameAt(step).isHydrated === undefined }" />
    </svg>
  </StepFrame>
</template>
