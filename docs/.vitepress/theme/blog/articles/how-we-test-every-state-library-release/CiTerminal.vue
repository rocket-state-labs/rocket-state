<script setup lang="ts">
/**
 * A terminal with the CI run on the commit that put the adapters on main, summed up as `gh run
 * view` lists its jobs: the lines print in order, and the two that say every pinned job passed
 * light. The text is the capture's (`captured/ci-run.txt`, from the run recorded beside the
 * article).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CI_LINES } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** Lines shown at each step: the run, then the jobs, then the jobs by library. */
const linesAt = (step: number) => [1, 2, CI_LINES.length][step] ?? CI_LINES.length;
const isLit = (line: string) => /all success/.test(line);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="ct-terminal" role="img" :aria-label="data.alt">
      <div class="ct-bar" aria-hidden="true">
        <span class="ct-dots"><i /><i /><i /></span>
        <span class="ct-name">terminal</span>
      </div>
      <pre class="ct-body" aria-hidden="true"><span
          v-for="(line, index) in CI_LINES"
          :key="index"
          class="ct-line"
          :class="{ 'is-shown': index < linesAt(step), 'is-lit': isLit(line) && index < linesAt(step) }"
        >{{ line }}
</span></pre>
    </div>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.ct-terminal {
  border: 1px solid var(--rs-panel-border);
  border-radius: 10px;
  background: var(--rs-panel);
  overflow: hidden;
}

.ct-bar {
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

.ct-dots {
  display: inline-flex;
  gap: 5px;
}

.ct-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #33363d;
}

.ct-body {
  margin: 0;
  padding: 14px 16px;
  overflow-x: auto;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  line-height: 1.75;
  color: var(--rs-panel-text);
  background: none;
}

.ct-line {
  opacity: 0.12;
  transition:
    opacity 0.4s ease,
    color 0.4s ease;
}

.ct-line.is-shown {
  opacity: 1;
}

.ct-line.is-lit {
  color: var(--rs-panel-accent);
}

@media (prefers-reduced-motion: reduce) {
  .ct-line {
    transition: none;
  }
}
</style>
