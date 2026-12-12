<script setup lang="ts">
/**
 * The redaction audit: the `Account` store as `get_state` returned it with the default list and
 * with the bank account's key added, each beside how many lines of tool results held the planted
 * bank account. A value the app kept to itself is drawn as the server shows it, `Redacted`. Every
 * value is the capture's, and every value is synthetic.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { inWords } from '../capture.ts';
import { CANARY, CHECKED, DEFAULT, accountOf, canaryLines } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

/** The fields shown, as paths into the store, and how each is written. */
function fieldsOf(account: Record<string, unknown>): Array<{ key: string; value: string; isRedacted: boolean; isCanary: boolean }> {
  const payment = (account.payment ?? {}) as Record<string, unknown>;
  const entries: Array<[string, unknown]> = [
    ['user', account.user],
    ['accessToken', account.accessToken],
    ['payment.cardNumber', payment.cardNumber],
    ['payment.cvc', payment.cvc],
    ['payment.bankAccount', payment.bankAccount],
  ];
  return entries.map(([key, value]) => {
    const isRedacted = (value as { __type?: string } | null)?.__type === 'Redacted';
    return { key, value: isRedacted ? 'Redacted' : JSON.stringify(value), isRedacted, isCanary: value === CANARY };
  });
}

const PANELS = [
  { title: 'Default list', fields: fieldsOf(accountOf(DEFAULT)), count: canaryLines(DEFAULT), y: 8 },
  { title: 'bankAccount added', fields: fieldsOf(accountOf(CHECKED)), count: canaryLines(CHECKED), y: 172 },
];
const PANEL = { width: 400, height: 150 };
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="rc-scroll">
      <svg class="rc-chart" viewBox="0 0 640 344" role="img" :aria-label="data.alt">
        <g
          v-for="(panel, index) in PANELS"
          :key="panel.title"
          class="ra-panel"
          :class="{ 'is-waiting': index === 1 && step < 2 }"
        >
          <rect class="ra-box" x="0.5" :y="panel.y" :width="PANEL.width" :height="PANEL.height" rx="12" />
          <text class="rc-row-label" x="16" :y="panel.y + 22">Account · {{ panel.title }}</text>
          <g v-for="(field, fieldIndex) in panel.fields" :key="field.key">
            <text class="ra-key" x="16" :y="panel.y + 48 + fieldIndex * 21">{{ field.key }}</text>
            <g v-if="field.isRedacted" class="ra-pill">
              <rect x="170" :y="panel.y + 35 + fieldIndex * 21" width="78" height="18" rx="9" />
              <text x="209" :y="panel.y + 48 + fieldIndex * 21" text-anchor="middle">Redacted</text>
            </g>
            <text v-else class="ra-value" :class="{ 'is-canary': field.isCanary }" x="170" :y="panel.y + 48 + fieldIndex * 21">{{ field.value }}</text>
          </g>
          <g class="ra-count rc-fade" :class="[panel.count > 0 ? 'is-found' : 'is-clean', { 'is-shown': (index === 0 && step >= 1) || (index === 1 && step >= 2) }]">
            <rect x="420" :y="panel.y + 31" width="220" height="88" rx="12" />
            <text class="ra-count-number" x="440" :y="panel.y + 77">{{ inWords(panel.count) }}</text>
            <text class="ra-count-text" x="440" :y="panel.y + 97">lines of tool results held</text>
            <text class="ra-count-text" x="440" :y="panel.y + 111">the bank account</text>
          </g>
        </g>
        <text class="rc-note" x="0" y="340">canary: {{ CANARY }}</text>
      </svg>
    </div>
    <p v-if="data.source" class="rc-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped src="./drawing.css"></style>

<style scoped>
.ra-panel {
  transition: opacity 0.45s ease;
}

.ra-panel.is-waiting {
  opacity: 0.22;
}

.ra-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.ra-key {
  font-size: 11.5px;
  fill: var(--rs-text-faint);
}

.ra-value {
  font-size: 12px;
  font-weight: 600;
  fill: var(--rs-text);
}

.ra-value.is-canary {
  fill: var(--rs-orange-deep);
}

.ra-pill rect {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.ra-pill text {
  font-size: 10.5px;
  fill: var(--rs-panel-text);
}

.ra-count rect {
  stroke-width: 1.4;
}

.ra-count.is-found rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.ra-count.is-clean rect {
  fill: var(--rs-green-soft);
  stroke: var(--rs-green);
}

.rc-chart .ra-count-number {
  font-family: var(--rs-font-display);
  font-size: 34px;
  font-weight: 600;
}

.ra-count.is-found .ra-count-number {
  fill: var(--rs-orange-deep);
}

.ra-count.is-clean .ra-count-number {
  fill: var(--rs-green-deep);
}

.ra-count-text {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}
</style>
