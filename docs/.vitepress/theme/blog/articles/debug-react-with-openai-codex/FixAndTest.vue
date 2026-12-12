<script setup lang="ts">
/**
 * The fix of "How to Debug React Applications With OpenAI Codex", as a review: the filters' two
 * tests failing on the store with the bug, the one line that changes, and the same two tests
 * passing on the fixed store. Every test name and count is the capture's (`story.ts`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { TEST_AFTER, TEST_BEFORE, testsOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const before = testsOf(TEST_BEFORE);
const after = testsOf(TEST_AFTER);
const strips = [
  { y: 10, label: 'before the fix', run: before, shownFrom: 0 },
  { y: 186, label: 'after the fix', run: after, shownFrom: 2 },
];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="cx-fix" viewBox="0 0 640 274" role="img" :aria-label="data.alt">
      <g
        v-for="strip in strips"
        :key="strip.label"
        class="cx-strip"
        :class="{ 'is-shown': step >= strip.shownFrom, 'is-pass': strip.run.fail === 'fail 0' }"
      >
        <rect x="8" :y="strip.y" width="624" height="78" rx="10" />
        <text class="cx-head" x="24" :y="strip.y + 20">{{ strip.label }} · node --test</text>
        <text class="cx-count" x="616" :y="strip.y + 20" text-anchor="end">{{ strip.run.pass }} · {{ strip.run.fail }}</text>
        <text v-for="(test, index) in strip.run.tests" :key="test.name" class="cx-test" x="24" :y="strip.y + 44 + index * 20">
          {{ test.passed ? '✔' : '✖' }} {{ test.name }}
        </text>
      </g>
      <g class="cx-diff" :class="{ 'is-shown': step >= 1, 'is-now': step === 1 }">
        <rect x="8" y="98" width="624" height="76" rx="10" />
        <text class="cx-head" x="24" y="118">catalog.ts · toggleInStock</text>
        <text class="cx-minus" x="24" y="142" xml:space="preserve">-   (state) => ({ filters: { inStockOnly: !state.filters.inStockOnly } }),</text>
        <text class="cx-plus" x="24" y="162" xml:space="preserve">+   (state) => ({ filters: { ...state.filters, inStockOnly: !state.filters.inStockOnly } }),</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.cx-fix text {
  font-family: var(--rs-font-mono);
}

.cx-strip {
  opacity: 0.12;
  transition: opacity 0.45s ease;
}

.cx-strip.is-shown {
  opacity: 1;
}

.cx-strip rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.cx-strip.is-pass rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.cx-fix .cx-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.cx-fix .cx-count,
.cx-fix .cx-test {
  font-size: 11.5px;
  fill: var(--rs-orange-deep);
}

.cx-fix .cx-strip.is-pass .cx-count,
.cx-fix .cx-strip.is-pass .cx-test {
  fill: var(--rs-green-deep);
}

.cx-diff {
  opacity: 0.12;
  transition: opacity 0.45s ease;
}

.cx-diff.is-shown {
  opacity: 1;
}

.cx-diff rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.cx-diff.is-now rect {
  stroke: var(--rs-orange);
}

.cx-fix .cx-minus {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
  text-decoration: line-through;
}

.cx-fix .cx-plus {
  font-size: 10.5px;
  font-weight: 600;
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .cx-strip,
  .cx-diff,
  .cx-diff rect {
    transition: none;
  }
}
</style>
