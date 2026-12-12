<script setup lang="ts">
/**
 * "One click, six events": the events "Save for later" returned, top to bottom, each linked to
 * what woke it (`triggeredBy`), and beside them what the two functions that stand in for the
 * screen printed. Every row is in place from the first frame; a step lights rows and links.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CAPTURE, SAVED, type CartEvent } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const ROW = { x: 46, width: 430, height: 38, gap: 8, top: 6 };
const rowY = (index: number) => ROW.top + index * (ROW.height + ROW.gap);

/** A value as the row shows it: a string without its quotes, anything else as JSON. */
const shown = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

function changeText(event: CartEvent): string {
  const changes = (event.changes ?? []).map((change) => {
    const field = change.path.replace(/^Cart\./, '');
    if (!('before' in change)) return `${field} + ${shown(change.after)}`;
    if (!('after' in change)) return `${field} removed`;
    return `${field} ${shown(change.before)} → ${shown(change.after)}`;
  });
  if (event.origin !== undefined) return changes.join(', ');
  const cause = `triggered by ${(event.triggeredBy ?? []).join(', ')}`;
  return changes.length === 0 ? cause : `${cause} · ${changes.join(', ')}`;
}

function stepOf(event: CartEvent): number {
  if (event.type.startsWith('pod/')) return 0;
  if (event.type.startsWith('computedPod/')) return 1;
  return 2;
}

const LINKS = SAVED.flatMap((event, index) =>
  (event.triggeredBy ?? []).map((cause) => {
    const from = SAVED.findIndex((candidate) => {
      const name = candidate.type.split('/').slice(1).join('/');
      return cause === name || cause.startsWith(`${name}.`);
    });
    return { from, to: index, step: stepOf(event) };
  }),
).filter((link) => link.from !== -1);

function linkPath(from: number, to: number): string {
  const startY = rowY(from) + ROW.height / 2;
  const endY = rowY(to) + ROW.height / 2;
  const reach = 10 + (to - from) * 7;
  return `M${ROW.x} ${startY} C${ROW.x - reach} ${startY} ${ROW.x - reach} ${endY} ${ROW.x} ${endY}`;
}

/** What the two screen functions printed before the save and after it. */
const screen = CAPTURE.runs.transcript.screen;
const saveAt = screen.findIndex((line) => line.includes('saves the fuel cell'));
const printed = (from: number, to: number, prefix: string) => {
  const lines = screen.slice(from, to).filter((line) => line.startsWith(prefix));
  return (lines[lines.length - 1] ?? '').replace(prefix, '');
};
const BEFORE = { badge: printed(0, saveAt, 'badge: '), total: printed(0, saveAt, 'total: ') };
const AFTER = { badge: printed(saveAt, screen.length, 'badge: '), total: printed(saveAt, screen.length, 'total: ') };
const PANEL = { x: 492, y: 40, width: 148, height: 170 };
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="sc-chain" :viewBox="`0 0 640 ${rowY(SAVED.length) + 2}`" role="img" :aria-label="data.alt">
      <path v-for="link in LINKS" :key="`${link.from}-${link.to}`" class="sc-link" :class="{ 'is-shown': step >= link.step, 'is-lit': step === link.step }" :d="linkPath(link.from, link.to)" />
      <g v-for="(event, index) in SAVED" :key="index" class="sc-row" :class="{ 'is-shown': step >= stepOf(event), 'is-lit': step === stepOf(event), 'is-write': stepOf(event) === 0 }">
        <rect :x="ROW.x" :y="rowY(index)" :width="ROW.width" :height="ROW.height" rx="9" />
        <text class="sc-type" :x="ROW.x + 12" :y="rowY(index) + 16">{{ event.type }}{{ event.origin === undefined ? '' : `  ·  origin ${event.origin}` }}</text>
        <text class="sc-change" :x="ROW.x + 12" :y="rowY(index) + 31">{{ changeText(event) }}</text>
      </g>

      <g class="sc-panel">
        <rect :x="PANEL.x" :y="PANEL.y" :width="PANEL.width" :height="PANEL.height" rx="12" />
        <text class="sc-label" :x="PANEL.x + 16" :y="PANEL.y + 26">THE SCREEN PRINTS</text>
        <g class="sc-value" :class="{ 'is-shown': step < 2 }">
          <text :x="PANEL.x + 16" :y="PANEL.y + 78">Cart ({{ BEFORE.badge.replace(/\D/g, '') }})</text>
          <text :x="PANEL.x + 16" :y="PANEL.y + 140">{{ BEFORE.total }}</text>
        </g>
        <g class="sc-value is-new" :class="{ 'is-shown': step === 2 }">
          <text :x="PANEL.x + 16" :y="PANEL.y + 78">Cart ({{ AFTER.badge.replace(/\D/g, '') }})</text>
          <text :x="PANEL.x + 16" :y="PANEL.y + 140">{{ AFTER.total }}</text>
        </g>
        <text class="sc-label" :x="PANEL.x + 16" :y="PANEL.y + 56">BADGE</text>
        <text class="sc-label" :x="PANEL.x + 16" :y="PANEL.y + 118">TOTAL</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.sc-row {
  opacity: 0.22;
  transition: opacity 0.45s ease;
}

.sc-row.is-shown {
  opacity: 1;
}

.sc-row rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.sc-row.is-lit rect {
  stroke: var(--rs-text-muted);
}

.sc-row.is-write rect {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.rv-stage svg .sc-type {
  font-size: 11.5px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .sc-change {
  font-size: 10px;
  fill: var(--rs-text-muted);
}

.rv-stage svg .sc-row.is-write .sc-change {
  fill: var(--rs-orange);
}

.sc-link {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-width: 1.4;
  opacity: 0;
  transition:
    opacity 0.45s ease,
    stroke 0.4s ease;
}

.sc-link.is-shown {
  opacity: 1;
}

.sc-link.is-lit {
  stroke: var(--rs-orange);
}

.sc-panel rect {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.rv-stage svg .sc-label {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  fill: var(--rs-text-faint);
}

.sc-value {
  opacity: 0;
  transition: opacity 0.4s ease;
}

.sc-value.is-shown {
  opacity: 1;
}

.rv-stage svg .sc-value text {
  font-family: var(--rs-font-display);
  font-size: 20px;
  font-weight: 600;
  fill: var(--rs-text);
}

.rv-stage svg .sc-value.is-new text {
  fill: var(--rs-orange);
}
</style>
