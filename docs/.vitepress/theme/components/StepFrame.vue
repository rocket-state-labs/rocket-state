<script setup lang="ts">
/**
 * The frame every explanatory visual sits in: the code that is running on top, in
 * the editor of the home page's stage, the drawing of what that code does under
 * it, and one sentence that says it in words. A visual is a short sequence of
 * steps; each step may run one line of the code.
 *
 * It advances by itself only while it is on screen, it can be paused, and a reader
 * who asked for reduced motion gets no automatic movement at all: they step through
 * with the buttons instead.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { highlight } from '../demos/syntax/highlight';
import { useInView, usePrefersReducedMotion } from './useInView';

/** One step: what to say, and which line of `code` (from 0) runs in it, if one does. */
export interface VisualStep {
  caption: string;
  line?: number;
}

const props = withDefaults(
  defineProps<{
    title: string;
    steps: Array<string | VisualStep>;
    /** The code the drawing is of. Each step may point at one of its lines. */
    code?: string[];
    /** Milliseconds each step stays on screen while playing. */
    interval?: number;
  }>(),
  { interval: 3200, code: () => [] },
);

/** `step`: each step as it is shown, for a drawing that moves something of its own to it. */
const emit = defineEmits<{ step: [step: number] }>();

const frame = ref<HTMLElement>();
const step = ref(0);
const isPausedByReader = ref(false);
const isInView = useInView(frame);
const prefersReducedMotion = usePrefersReducedMotion();

const isPlaying = computed(
  () => isInView.value && !isPausedByReader.value && !prefersReducedMotion.value,
);

const currentStep = computed<VisualStep>(() => {
  const current = props.steps[step.value];
  return typeof current === 'string' ? { caption: current } : current;
});

const codeLines = computed(() => props.code.map((text) => highlight(text)));

let timer: ReturnType<typeof setInterval> | undefined;

function stopTimer(): void {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

watch(
  isPlaying,
  (playing) => {
    stopTimer();
    if (playing) {
      timer = setInterval(() => {
        step.value = (step.value + 1) % props.steps.length;
      }, props.interval);
    }
  },
  { immediate: true },
);

onBeforeUnmount(stopTimer);
watch(step, (current) => emit('step', current));

function goTo(nextStep: number): void {
  const count = props.steps.length;
  step.value = (nextStep + count) % count;
  // Stepping by hand means the reader wants to study a frame: stop moving
  isPausedByReader.value = true;
}

function togglePlaying(): void {
  isPausedByReader.value = !isPausedByReader.value;
}
</script>

<template>
  <figure ref="frame" class="rs-visual vp-raw" :data-step="step">
    <div v-if="code.length > 0" class="rv-editor">
      <div class="rv-editor-bar">
        <span class="rv-dots" aria-hidden="true"><i /><i /><i /></span>
        <span class="rv-title">{{ title }}</span>
      </div>
      <div class="rv-code">
        <div
          v-for="(tokens, index) in codeLines"
          :key="index"
          class="rv-line"
          :class="{ 'is-running': currentStep.line === index }"
        >
          <span class="rv-gutter" aria-hidden="true">
            <i v-if="currentStep.line === index" class="rv-run">
              <svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z" /></svg>
            </i>
            <template v-else>{{ index + 1 }}</template>
          </span>
          <code>
            <span v-for="(token, tokenIndex) in tokens" :key="tokenIndex" :class="`sx-${token.kind}`">{{
              token.text
            }}</span>
          </code>
          <span v-if="currentStep.line === index" :key="step" class="rv-spark" aria-hidden="true" />
        </div>
      </div>
    </div>
    <div v-else class="rv-plain-bar">
      <span class="rv-title">{{ title }}</span>
    </div>
    <div class="rv-stage">
      <slot :step="step" />
    </div>
    <figcaption class="rv-foot">
      <p :key="step" class="rv-caption" aria-live="polite">{{ currentStep.caption }}</p>
      <div class="rv-controls">
        <span class="rv-pips" aria-hidden="true">
          <i v-for="(_, index) in steps" :key="index" :class="{ 'is-current': index === step }" />
        </span>
        <button type="button" aria-label="Previous step" @click="goTo(step - 1)">
          <svg viewBox="0 0 10 10"><path d="M6.5 1.5L3 5l3.5 3.5" /></svg>
        </button>
        <button
          v-if="!prefersReducedMotion"
          type="button"
          class="rv-play"
          :aria-label="isPausedByReader ? 'Play' : 'Pause'"
          @click="togglePlaying"
        >
          <svg v-if="isPausedByReader" viewBox="0 0 10 10"><path class="is-solid" d="M2.5 1.5l6 3.5-6 3.5z" /></svg>
          <svg v-else viewBox="0 0 10 10"><path d="M3 1.5v7M7 1.5v7" /></svg>
        </button>
        <button type="button" aria-label="Next step" @click="goTo(step + 1)">
          <svg viewBox="0 0 10 10"><path d="M3.5 1.5L7 5 3.5 8.5" /></svg>
        </button>
      </div>
    </figcaption>
  </figure>
</template>
