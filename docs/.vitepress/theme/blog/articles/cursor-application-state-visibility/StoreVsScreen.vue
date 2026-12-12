<script setup lang="ts">
/**
 * The store against the screen, before and after the fix, of "How to Give Cursor Real-Time
 * Visibility Into Your Application State": two panels, each with what the events said of the store
 * (the same in both runs) above, and the page read back below: the drawer shut and rendered once
 * with the drawer that reads its store once, open and rendered again with the one that subscribes.
 * The last step adds each run's test result. Every value is the capture's (`story.ts`).
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { CapturedEvent } from '../capture.ts';
import type { DrawingData } from '../../visuals/types.ts';
import { AFTER, AFTER_WAITS, BEFORE, CLICK_WAIT, changeWords, commitsOf, pageOf, TEST_AFTER, TEST_BEFORE, testCount } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const openedIn = (events: CapturedEvent[]) =>
  events.find((event) => event.changes?.some((change) => change.path === 'Ui.drawerOpen'));

const PANELS = [
  {
    x: 12,
    title: 'Before',
    code: 'useUi.getState().drawerOpen',
    change: changeWords(openedIn(CLICK_WAIT.events)),
    page: pageOf(BEFORE, 'after the click'),
    commits: commitsOf(BEFORE),
    commitsNote: 'one click',
    test: `${testCount(TEST_BEFORE, 'pass')} · ${testCount(TEST_BEFORE, 'fail')}`,
    passed: testCount(TEST_BEFORE, 'fail') === 'fail 0',
  },
  {
    x: 330,
    title: 'After',
    code: 'useUi((ui) => ui.drawerOpen)',
    change: changeWords(openedIn(AFTER_WAITS[0].events)),
    page: pageOf(AFTER, 'after the click'),
    commits: commitsOf(AFTER),
    commitsNote: 'an open and a close',
    test: `${testCount(TEST_AFTER, 'pass')} · ${testCount(TEST_AFTER, 'fail')}`,
    passed: testCount(TEST_AFTER, 'fail') === 'fail 0',
  },
];
const WIDTH = 298;

function panelClass(step: number, index: number): Record<string, boolean> {
  return {
    'is-page-shown': step >= index + 1,
    'is-now': step === index + 1,
    'is-tested': step === 3,
  };
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="cur-vs" viewBox="0 0 640 336" role="img" :aria-label="data.alt">
      <g v-for="(panel, index) in PANELS" :key="panel.title" class="cur-panel" :class="panelClass(step, index)">
        <text class="cur-title" :x="panel.x" y="16">{{ panel.title }}</text>
        <text class="cur-code" :x="panel.x + 58" y="16">{{ panel.code }}</text>

        <!-- The store, from the events -->
        <rect class="cur-store" :class="{ 'is-lit': step === 0 }" :x="panel.x" y="28" :width="WIDTH" height="62" rx="10" />
        <text class="cur-head" :x="panel.x + 14" y="47">store · from the events</text>
        <text class="cur-change" :x="panel.x + 14" y="73">{{ panel.change }}</text>

        <!-- The page, read back -->
        <g class="cur-page">
          <rect class="cur-browser" :x="panel.x" y="102" :width="WIDTH" height="170" rx="10" />
          <line class="cur-bar" :x1="panel.x" y1="124" :x2="panel.x + WIDTH" y2="124" />
          <circle v-for="dot in 3" :key="dot" class="cur-dot" :cx="panel.x + 6 + dot * 10" cy="113" r="3" />
          <text class="cur-head" :x="panel.x + 52" y="117">page · read back</text>
          <rect class="cur-button" :x="panel.x + 14" y="136" width="110" height="24" rx="6" />
          <text class="cur-button-text" :x="panel.x + 69" y="152" text-anchor="middle">Add a fuel cell</text>
          <rect class="cur-badge" :x="panel.x + 132" y="136" width="34" height="24" rx="12" />
          <text class="cur-badge-text" :x="panel.x + 149" y="152" text-anchor="middle">{{ panel.page.badge }}</text>
          <rect class="cur-drawer" :class="{ 'is-open': panel.page.drawerShown }" :x="panel.x + 200" y="134" width="86" height="126" rx="8" />
          <text v-if="panel.page.drawerShown" class="cur-drawer-text" :x="panel.x + 210" y="156">Your cart</text>
          <text v-if="panel.page.drawerShown" class="cur-drawer-close" :x="panel.x + 210" y="246">Close</text>
          <text v-else class="cur-drawer-shut" :x="panel.x + 243" y="202" text-anchor="middle">shut</text>
          <text class="cur-read" :x="panel.x + 14" y="186">drawerShown: {{ panel.page.drawerShown }}</text>
          <text class="cur-read" :x="panel.x + 14" y="204">badge: "{{ panel.page.badge }}"</text>
          <text class="cur-head" :x="panel.x + 14" y="232">profiler commits</text>
          <text class="cur-commits" :x="panel.x + 14" y="252">{{ panel.commits }}</text>
        </g>

        <!-- The test -->
        <g class="cur-test" :class="{ 'is-pass': panel.passed }">
          <rect :x="panel.x" y="284" :width="WIDTH" height="40" rx="10" />
          <text :x="panel.x + 14" y="309">{{ panel.passed ? '✔ the tests pass' : '✖ the test fails' }}</text>
          <text class="cur-test-count" :x="panel.x + WIDTH - 14" y="309" text-anchor="end">{{ panel.test }}</text>
        </g>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.cur-vs text {
  font-family: var(--rs-font-mono);
}

.cur-vs .cur-title {
  font-family: var(--rs-font-display);
  font-size: 13px;
  font-weight: 600;
  fill: var(--rs-text);
}

.cur-vs .cur-code {
  font-size: 11px;
  fill: var(--rs-orange-deep);
}

.cur-store,
.cur-browser {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.cur-store.is-lit {
  stroke: var(--rs-orange);
}

.cur-vs .cur-head {
  font-size: 9px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.cur-vs .cur-change {
  font-size: 13px;
  fill: var(--rs-orange-deep);
}

.cur-page {
  opacity: 0.18;
  transition: opacity 0.45s ease;
}

.cur-panel.is-page-shown .cur-page {
  opacity: 1;
}

.cur-panel.is-now .cur-browser {
  stroke: var(--rs-orange);
}

.cur-bar {
  stroke: var(--rs-border);
}

.cur-dot {
  fill: var(--rs-border-strong);
}

.cur-button {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.cur-vs .cur-button-text {
  font-family: var(--rs-font-body);
  font-size: 10.5px;
  fill: var(--rs-text);
}

.cur-badge {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.cur-vs .cur-badge-text {
  font-size: 11px;
  font-weight: 600;
  fill: var(--rs-text);
}

.cur-drawer {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-dasharray: 4 4;
}

.cur-drawer.is-open {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-dasharray: none;
}

.cur-vs .cur-drawer-text {
  font-family: var(--rs-font-body);
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
}

.cur-vs .cur-drawer-close {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.cur-vs .cur-drawer-shut {
  font-size: 10.5px;
  fill: var(--rs-text-faint);
}

.cur-vs .cur-read {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.cur-vs .cur-commits {
  font-size: 10.5px;
  fill: var(--rs-text);
}

.cur-test {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.cur-panel.is-tested .cur-test {
  opacity: 1;
}

.cur-test rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.cur-vs .cur-test text {
  font-size: 12px;
  fill: var(--rs-orange-deep);
}

.cur-test.is-pass rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.cur-vs .cur-test.is-pass text {
  fill: var(--rs-green-deep);
}

@media (prefers-reduced-motion: reduce) {
  .cur-page,
  .cur-test,
  .cur-store,
  .cur-browser {
    transition: none;
  }
}
</style>
