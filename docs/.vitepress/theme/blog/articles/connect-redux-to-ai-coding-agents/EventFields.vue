<script setup lang="ts">
/**
 * An event, read field by field: the real `wait_for_event` call and its one event in the agent's
 * console at the left, and at the right a short note for each field, lit one step at a time:
 * `type`, `action`, each entry of `changes`. The last step sets what the store says beside what a
 * screen showing 0 would say. Every line is the capture's; a step only lights what is in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import { compactJson } from '../../visuals/compactJson.ts';
import type { DrawingData } from '../../visuals/types.ts';
import { CART_ADDED, CART_WAIT_ARGS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
/** Leading and repeated spaces, kept as the console shows them. */
const keepSpaces = (text: string) => text.replace(/ {2,}/g, (run) => '\u00a0'.repeat(run.length)).replace(/^ /, '\u00a0');
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

interface Line {
  text: string;
  /** The step that lights it: 0 the call, 1 type, 2 action, 3 and on each change. */
  field: number;
}

const changes = CART_ADDED.changes ?? [];
const action = CART_ADDED.action ?? { type: '' };
const { payload, ...actionHead } = action as { type: string; payload?: unknown };

/** The change's path on its line, and what it holds on the next, so no line runs past the console. */
function changeLines(change: (typeof changes)[number], index: number): Line[] {
  const { path, ...values } = change;
  const end = index === changes.length - 1 ? ' ] } ] }' : ',';
  return [
    { text: `      { "path": ${JSON.stringify(path)},`, field: 3 + index },
    { text: `        ${compactJson(values).slice(2, -2)} }${end}`, field: 3 + index },
  ];
}

const LINES: Line[] = [
  { text: '> wait_for_event', field: 0 },
  { text: `  ${compactJson(CART_WAIT_ARGS)}`, field: 0 },
  { text: '{ "events": [', field: -1 },
  { text: `  { "id": ${CART_ADDED.id}, "type": ${JSON.stringify(CART_ADDED.type)},`, field: 1 },
  { text: `    "action": ${compactJson(actionHead).slice(0, -2)},`, field: 2 },
  { text: `                "payload": ${compactJson(payload)} },`, field: 2 },
  { text: '    "changes": [', field: -1 },
  ...changes.flatMap(changeLines),
];

const NOTES = [
  { field: 1, text: 'which store' },
  { field: 2, text: 'what the reducers got' },
  ...changes.map((change, index) => ({ field: 3 + index, text: 'after' in change && 'before' in change ? 'before and after' : 'new: after only' })),
];

const TOP = 22;
const LINE = 20;
const CONSOLE_WIDTH = 482;
const consoleHeight = TOP + LINES.length * LINE + 6;

/** The middle of the lines a field takes, where its note points. */
function middleOf(field: number): number {
  const indexes = LINES.map((line, index) => (line.field === field ? index : -1)).filter((index) => index >= 0);
  const first = indexes[0] ?? 0;
  const last = indexes[indexes.length - 1] ?? 0;
  return TOP + ((first + last) / 2) * LINE + LINE / 2 + 6;
}

const total = changes.find((change) => 'before' in change && 'after' in change);
const totalPath = total?.path ?? '';
const totalAfter = String(total?.after ?? '');
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="rc-fields" :viewBox="`0 0 640 ${consoleHeight + 74}`" role="img" :aria-label="data.alt">
      <rect x="0" y="0" :width="CONSOLE_WIDTH" :height="consoleHeight" rx="10" class="rc-console" />
      <g v-for="(line, index) in LINES" :key="index" class="rc-line" :class="{ 'is-lit': line.field === step && step > 0, 'is-call': line.field === 0 }">
        <rect x="6" :y="TOP + index * LINE - 2" :width="CONSOLE_WIDTH - 12" :height="LINE" rx="4" class="rc-line-glow" />
        <text x="16" :y="TOP + index * LINE + 12" xml:space="preserve">{{ keepSpaces(line.text) }}</text>
      </g>

      <g v-for="note in NOTES" :key="note.field" class="rc-note" :class="{ 'is-lit': note.field === step }">
        <line :x1="CONSOLE_WIDTH + 4" :x2="CONSOLE_WIDTH + 22" :y1="middleOf(note.field) - 4" :y2="middleOf(note.field) - 4" />
        <circle :cx="CONSOLE_WIDTH + 4" :cy="middleOf(note.field) - 4" r="3" />
        <text :x="CONSOLE_WIDTH + 28" :y="middleOf(note.field)">{{ note.text }}</text>
      </g>

      <!-- The reading: what the store says, beside what a screen showing 0 would say -->
      <g class="rc-verdict" :class="{ 'is-shown': step === steps.length - 1 }">
        <rect x="0" :y="consoleHeight + 18" width="200" height="44" rx="10" class="rc-verdict-box" />
        <text x="14" :y="consoleHeight + 36" class="rc-verdict-label">the screen</text>
        <text x="14" :y="consoleHeight + 54" class="rc-verdict-value">badge: 0</text>
        <text x="220" :y="consoleHeight + 46" text-anchor="middle" class="rc-verdict-not">≠</text>
        <rect x="240" :y="consoleHeight + 18" width="242" height="44" rx="10" class="rc-verdict-box is-store" />
        <text x="254" :y="consoleHeight + 36" class="rc-verdict-label">the store</text>
        <text x="254" :y="consoleHeight + 54" class="rc-verdict-value">{{ totalPath }}: {{ totalAfter }}</text>
        <text :x="CONSOLE_WIDTH + 28" :y="consoleHeight + 46" class="rc-verdict-then">look at the component</text>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rc-console {
  fill: var(--rs-panel);
  stroke: var(--rs-panel-border);
}

.rv-stage svg .rc-line text {
  font-size: 10.8px;
  fill: var(--rs-panel-text);
  transition: fill 0.3s ease;
}

.rv-stage svg .rc-line.is-call text {
  fill: var(--rs-panel-bright);
}

.rc-line-glow {
  fill: var(--rs-orange);
  opacity: 0;
  transition: opacity 0.35s ease;
}

.rc-line.is-lit .rc-line-glow {
  opacity: 0.2;
}

.rv-stage svg .rc-line.is-lit text {
  fill: var(--rs-panel-accent);
}

.rc-note {
  opacity: 0.4;
  transition: opacity 0.35s ease;
}

.rc-note.is-lit {
  opacity: 1;
}

.rc-note line {
  stroke: var(--rs-border-strong);
}

.rc-note circle {
  fill: var(--rs-border-strong);
}

.rc-note.is-lit line {
  stroke: var(--rs-orange);
}

.rc-note.is-lit circle {
  fill: var(--rs-orange);
}

.rv-stage svg .rc-note text {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .rc-note.is-lit text {
  fill: var(--rs-orange-deep);
}

.rc-verdict {
  opacity: 0.16;
  transition: opacity 0.45s ease;
}

.rc-verdict.is-shown {
  opacity: 1;
}

.rc-verdict-box {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.rc-verdict-box.is-store {
  stroke: var(--rs-orange);
}

.rv-stage svg .rc-verdict-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.rv-stage svg .rc-verdict-value {
  font-size: 12px;
  font-weight: 600;
}

.rv-stage svg .rc-verdict-not {
  font-size: 18px;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .rc-verdict-then {
  font-size: 11px;
  fill: var(--rs-orange-deep);
}

@media (prefers-reduced-motion: reduce) {
  .rc-line text,
  .rc-line-glow,
  .rc-note,
  .rc-verdict {
    transition: none;
  }
}
</style>
