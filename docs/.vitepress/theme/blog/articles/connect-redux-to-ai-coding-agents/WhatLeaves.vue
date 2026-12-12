<script setup lang="ts">
/**
 * What leaves the app: three actions at the left as the app dispatches them, the line where the
 * report leaves the app, and at the right each action as the server received it. A token under a
 * key the list names is redacted; a bare token has no key and crosses as written; with an
 * `actionSanitizer` on the line, only the type crosses. The right side is the capture's (synthetic
 * values); a step only shows or lights what is already in place.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import { compactJson } from '../../visuals/compactJson.ts';
import type { DrawingData } from '../../visuals/types.ts';
import { REFRESHED, REFRESHED_SANITIZED, SIGNED_IN, type ReduxEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
/** Leading and repeated spaces, kept as the console shows them. */
const keepSpaces = (text: string) => text.replace(/ {2,}/g, (run) => '\u00a0'.repeat(run.length)).replace(/^ /, '\u00a0');
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

interface Line {
  text: string;
  /** Redacted, or a secret sent as it is. */
  mark?: 'redacted' | 'exposed';
}

/** The action as the server received it, a field to a line. */
function receivedLines(event: ReduxEvent): Line[] {
  const action = (event.action ?? { type: '' }) as { type: string; payload?: unknown };
  const lines: Line[] = [{ text: `{ "type": ${JSON.stringify(action.type)}${'payload' in action ? ',' : ' }'}` }];
  if (!('payload' in action)) return lines;
  const { payload } = action;
  if (typeof payload === 'string') return [...lines, { text: `  "payload": ${JSON.stringify(payload)} }`, mark: 'exposed' }];
  const entries = Object.entries(payload as Record<string, unknown>);
  lines.push({ text: '  "payload": {' });
  entries.forEach(([key, value], index) => {
    const isRedacted = compactJson(value).includes('Redacted');
    lines.push({ text: `    ${JSON.stringify(key)}: ${compactJson(value)}${index === entries.length - 1 ? ' } }' : ','}`, mark: isRedacted ? 'redacted' : undefined });
  });
  return lines;
}

const ROWS = [
  { sent: [SIGNED_IN.action?.type ?? '', 'payload: { user, accessToken }'], received: receivedLines(SIGNED_IN), sanitized: false },
  { sent: [REFRESHED.action?.type ?? '', 'payload: the token itself'], received: receivedLines(REFRESHED), sanitized: false },
  { sent: [REFRESHED_SANITIZED.action?.type ?? '', 'payload: the token itself'], received: receivedLines(REFRESHED_SANITIZED), sanitized: true },
];

const ROW_TOP = [36, 130, 214];
const LINE = 17;
const BOUNDARY = 268;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="rc-leaves" viewBox="0 0 640 276" role="img" :aria-label="data.alt">
      <text class="rv-quiet" x="0" y="14">In the app</text>
      <text class="rv-quiet" :x="BOUNDARY + 24" y="14">What the server received</text>
      <line :x1="BOUNDARY" :x2="BOUNDARY" y1="24" y2="272" class="rc-boundary" />
      <text :x="BOUNDARY - 8" y="14" text-anchor="end" class="rc-boundary-label">leaves the app</text>

      <g
        v-for="(row, index) in ROWS"
        :key="index"
        class="rc-row"
        :class="{ 'is-shown': step >= index, 'is-current': step === index }"
      >
        <rect x="0" :y="ROW_TOP[index] - 2" width="228" height="46" rx="9" class="rc-sent" />
        <text x="12" :y="ROW_TOP[index] + 15" class="rc-sent-type">{{ row.sent[0] }}</text>
        <text x="12" :y="ROW_TOP[index] + 33" class="rc-sent-payload">{{ row.sent[1] }}</text>
        <line x1="228" :x2="BOUNDARY - 6" :y1="ROW_TOP[index] + 21" :y2="ROW_TOP[index] + 21" class="rc-arrow" />
        <g v-if="row.sanitized" class="rc-chip">
          <rect :x="BOUNDARY - 58" :y="ROW_TOP[index] + 10" width="116" height="22" rx="11" />
          <text :x="BOUNDARY" :y="ROW_TOP[index] + 25" text-anchor="middle">actionSanitizer</text>
        </g>
        <g v-for="(line, lineIndex) in row.received" :key="lineIndex">
          <rect
            v-if="line.mark !== undefined"
            :x="BOUNDARY + 18"
            :y="ROW_TOP[index] + lineIndex * LINE - 1"
            width="354"
            :height="LINE"
            rx="4"
            class="rc-mark"
            :class="`is-${line.mark}`"
          />
          <text :x="BOUNDARY + 24" :y="ROW_TOP[index] + lineIndex * LINE + 12" class="rc-received" xml:space="preserve">{{ keepSpaces(line.text) }}</text>
        </g>
      </g>
    </svg>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.rc-boundary {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
  stroke-dasharray: 5 5;
}

.rv-stage svg .rc-boundary-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-orange-deep);
}

.rc-row {
  opacity: 0.18;
  transition: opacity 0.45s ease;
}

.rc-row.is-shown {
  opacity: 0.6;
}

.rc-row.is-current {
  opacity: 1;
}

.rc-sent {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .rc-sent-type {
  font-size: 12px;
  font-weight: 600;
}

.rv-stage svg .rc-sent-payload {
  font-size: 10.5px;
  fill: var(--rs-text-muted);
}

.rc-arrow {
  stroke: var(--rs-border-strong);
  stroke-width: 1.25;
}

.rc-chip rect {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
}

.rv-stage svg .rc-chip text {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.rv-stage svg .rc-received {
  font-size: 11px;
}

.rc-mark.is-redacted {
  fill: var(--rs-orange-soft);
  stroke: rgba(246, 130, 31, 0.6);
}

.rc-mark.is-exposed {
  fill: none;
  stroke: var(--rs-text);
  stroke-dasharray: 3 3;
}

@media (prefers-reduced-motion: reduce) {
  .rc-row {
    transition: none;
  }
}
</style>
