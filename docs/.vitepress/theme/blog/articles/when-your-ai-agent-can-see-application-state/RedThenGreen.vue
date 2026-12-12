<script setup lang="ts">
/**
 * Red, then green: the regression test run on the badge that reads the cart once (it fails), the
 * one line that changes, and the same test run on the fix (it passes). Beside each half, that
 * run's own event, which is the same write both times: the data did not change, the display now
 * follows it. Every value is the capture's (`story.ts`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { ADDED, BUG_SCREENS, failedAssertion, FIXED, FIXED_SCREENS, TEST_BEFORE, TEST_FIXED, testCount, testsOf, waitOf } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const [before] = testsOf(TEST_BEFORE);
const [after] = testsOf(TEST_FIXED);
const assertion = failedAssertion(TEST_BEFORE);
const [fixedEvent] = waitOf(FIXED).events;
const halves = [
  { y: 14, event: ADDED, badge: BUG_SCREENS.after.badge, title: 'Before the fix' },
  { y: 196, event: fixedEvent, badge: FIXED_SCREENS.after.badge, title: 'After the fix' },
];
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="see-rg" viewBox="0 0 640 318" role="img" :aria-label="data.alt">
      <!-- The terminal: the test before, the diff, the test after -->
      <rect class="see-rg-term" x="12" y="10" width="420" height="298" rx="12" />
      <g class="see-rg-run is-red" :class="{ 'is-shown': step >= 0, 'is-now': step === 0 }">
        <text class="see-rg-head" x="30" y="36">{{ halves[0].title }} · node --test</text>
        <text class="see-rg-line" x="30" y="62">✖ {{ before.name }}</text>
        <text class="see-rg-sub" x="46" y="84">AssertionError [ERR_ASSERTION]</text>
        <text class="see-rg-assert" x="46" y="106">{{ assertion }}</text>
      </g>
      <g class="see-rg-diff" :class="{ 'is-shown': step >= 1, 'is-now': step === 1 }">
        <rect x="24" y="124" width="396" height="58" rx="8" />
        <text class="see-rg-minus" x="36" y="147">- const count = useCart.getState().items.length;</text>
        <text class="see-rg-plus" x="36" y="169">+ const count = useCart((cart) => cart.items.length);</text>
      </g>
      <g class="see-rg-run is-green" :class="{ 'is-shown': step >= 2, 'is-now': step === 2 }">
        <text class="see-rg-head" x="30" y="218">{{ halves[1].title }} · node --test</text>
        <text class="see-rg-line" x="30" y="244">✔ {{ after.name }}</text>
        <text class="see-rg-assert" x="46" y="268">{{ testCount(TEST_FIXED, 'pass') }} · {{ testCount(TEST_FIXED, 'fail') }}</text>
      </g>

      <!-- Each run's own event, and the badge it left -->
      <g
        v-for="(half, index) in halves"
        :key="half.title"
        class="see-rg-card"
        :class="{ 'is-shown': step >= index * 2, 'is-same': step === 3 }"
      >
        <rect x="452" :y="half.y + 6" width="176" height="112" rx="12" />
        <text class="see-rg-id" x="468" :y="half.y + 28">event {{ half.event.id }}</text>
        <text class="see-rg-action" x="468" :y="half.y + 52">{{ half.event.action?.type }}</text>
        <text class="see-rg-path" x="468" :y="half.y + 74">+ {{ half.event.changes?.[0]?.path }}</text>
        <text class="see-rg-badge" x="468" :y="half.y + 104">badge {{ half.badge }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.see-rg text {
  font-family: var(--rs-font-mono);
}

.see-rg-term {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.see-rg-run,
.see-rg-diff,
.see-rg-card {
  opacity: 0.14;
  transition: opacity 0.5s ease;
}

.see-rg-run.is-shown,
.see-rg-diff.is-shown,
.see-rg-card.is-shown {
  opacity: 1;
}

.see-rg .see-rg-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.see-rg .see-rg-line {
  font-size: 12.5px;
  fill: var(--rs-text);
}

.see-rg .see-rg-sub {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.see-rg .see-rg-assert {
  font-size: 13px;
  font-weight: 600;
}

.see-rg-run.is-red .see-rg-line,
.see-rg-run.is-red .see-rg-assert {
  fill: var(--rs-orange-deep);
}

.see-rg-run.is-green .see-rg-line,
.see-rg-run.is-green .see-rg-assert {
  fill: var(--rs-green-deep);
}

.see-rg-diff rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border);
  transition: stroke 0.4s ease;
}

.see-rg-diff.is-now rect {
  stroke: var(--rs-orange);
}

.see-rg .see-rg-minus {
  font-size: 11.5px;
  fill: var(--rs-text-faint);
  text-decoration: line-through;
}

.see-rg .see-rg-plus {
  font-size: 11.5px;
  fill: var(--rs-orange-deep);
  font-weight: 600;
}

.see-rg-card rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition:
    stroke 0.4s ease,
    fill 0.4s ease;
}

.see-rg-card.is-same rect {
  stroke: var(--rs-orange);
  fill: var(--rs-orange-soft);
}

.see-rg .see-rg-id {
  font-size: 10px;
  fill: var(--rs-text-faint);
}

.see-rg .see-rg-action {
  font-family: var(--rs-font-display);
  font-size: 16px;
  font-weight: 600;
  fill: var(--rs-text);
}

.see-rg .see-rg-path {
  font-size: 12px;
  fill: var(--rs-orange-deep);
}

.see-rg .see-rg-badge {
  font-size: 12px;
  fill: var(--rs-text-muted);
}

@media (prefers-reduced-motion: reduce) {
  .see-rg-run,
  .see-rg-diff,
  .see-rg-card,
  .see-rg-diff rect,
  .see-rg-card rect {
    transition: none;
  }
}
</style>
