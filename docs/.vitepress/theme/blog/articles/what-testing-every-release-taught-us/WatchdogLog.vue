<script setup lang="ts">
/**
 * The log of one scheduled run with nothing new: the selected lines of its two jobs, each tagged
 * with its job, typed in order; the last line, no pull request, settles. Read from the run's log
 * kept beside the article (`recorded/`), through `read-record.mjs`.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { LOG } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const testLines = LOG.filter((line) => line.job === 'test job').length;
/** Lines shown at each step: the test job's, then the record job's. */
const linesAt = (step: number) => (step === 0 ? testLines : LOG.length);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="wl-terminal" role="img" :aria-label="data.alt">
      <div class="wl-bar" aria-hidden="true">
        <span class="wl-dots"><i /><i /><i /></span>
        <span>ci log</span>
      </div>
      <pre class="wl-body" aria-hidden="true"><template v-for="(line, index) in LOG" :key="index"><span v-if="index > 0 && LOG[index - 1].job !== line.job" class="wl-line wl-gap" :class="{ 'is-shown': index < linesAt(step) }">...
</span><span
            class="wl-line"
            :class="{ 'is-shown': index < linesAt(step), 'is-last': index === LOG.length - 1 && step === steps.length - 1 }"
          ><span class="wl-job">{{ `[${line.job}]`.padEnd(13) }}</span>{{ line.text }}
</span></template></pre>
    </div>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.wl-terminal {
  border: 1px solid var(--rs-panel-border);
  border-radius: 10px;
  background: var(--rs-panel);
  overflow: hidden;
}

.wl-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 32px;
  padding: 0 12px;
  border-bottom: 1px solid var(--rs-panel-border);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-panel-label);
}

.wl-dots {
  display: inline-flex;
  gap: 5px;
}

.wl-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #33363d;
}

.wl-body {
  margin: 0;
  padding: 14px 16px;
  overflow-x: auto;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  line-height: 1.75;
  white-space: pre-wrap;
  color: var(--rs-panel-text);
  background: none;
}

.wl-line {
  opacity: 0.12;
  transition:
    opacity 0.4s ease,
    color 0.4s ease;
}

.wl-line.is-shown {
  opacity: 1;
}

.wl-job {
  color: var(--rs-panel-label);
}

.wl-line.is-last {
  color: var(--rs-green-light);
}

@media (prefers-reduced-motion: reduce) {
  .wl-line {
    transition: none;
  }
}
</style>
