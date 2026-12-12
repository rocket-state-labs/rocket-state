<script setup lang="ts">
/**
 * The buffer that forgets: the server's events as two rows of slots, newest at the right, as the
 * two buffer runs left them. Without a filter the clock's ticks fill every slot and the click is
 * let go off the left end; with `except` in the app the row holds the two events of the shop and
 * the click stays. Every count is the capture's; a step only shows or lights a part.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import type { CapturedEvent } from '../capture.ts';
import { EXCEPT, EXCEPT_BUFFER, NOISY_BUFFER, callWhere } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const SLOTS = NOISY_BUFFER.limit;
const LEFT = 112;
const WIDTH = 520;
const slotWidth = WIDTH / SLOTS;
const xOf = (slot: number) => LEFT + slot * slotWidth;
const ROWS = { noisy: 58, except: 168 };
const clickMs =
  (callWhere(EXCEPT, 'list_events').result as { events: CapturedEvent[] }).events.find((event) => event.action?.type === 'cart/added')
    ?.msSinceSessionStart ?? 0;
const slots = Array.from({ length: SLOTS }, (_, slot) => slot);
/** The slots the except run held, at the right end: all but the last are the shop's earlier reports. */
const exceptSlots = Array.from({ length: EXCEPT_BUFFER.held }, (_, index) => SLOTS - EXCEPT_BUFFER.held + index);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="fb-buffer" viewBox="0 0 640 230" role="img" :aria-label="data.alt">
      <text class="fb-small" :x="LEFT" y="14">oldest</text>
      <text class="fb-small" :x="LEFT + WIDTH" y="14" text-anchor="end">newest · {{ SLOTS }} slots</text>

      <!-- No filter -->
      <text class="fb-row" x="0" :y="ROWS.noisy + 14">No filter</text>
      <rect
        v-for="slot in slots"
        :key="`noisy-${slot}`"
        class="fb-slot"
        :class="{ 'is-held': step >= 1, 'is-click': step === 0 && slot === SLOTS - 1 }"
        :x="xOf(slot) + 0.6"
        :y="ROWS.noisy"
        :width="slotWidth - 1.2"
        height="20"
        rx="1.5"
      />
      <g class="fb-gone" :class="{ 'is-shown': step >= 1 }">
        <rect class="fb-lost" :x="LEFT - 16" :y="ROWS.noisy" :width="slotWidth - 1.2" height="20" rx="1.5" />
        <text class="fb-note" x="0" :y="ROWS.noisy + 40">the click, let go</text>
        <text class="fb-note fb-quiet" :x="LEFT + WIDTH" :y="ROWS.noisy + 40" text-anchor="end">
          held {{ NOISY_BUFFER.held }} · let go {{ NOISY_BUFFER.dropped }} · Clock reported {{ NOISY_BUFFER.clockReports }} times
        </text>
      </g>

      <!-- With except in the app -->
      <text class="fb-row" x="0" :y="ROWS.except + 14">except: Clock</text>
      <rect
        v-for="slot in slots"
        :key="`except-${slot}`"
        class="fb-slot"
        :class="{
          'is-held': step >= 2 && exceptSlots.includes(slot) && slot !== SLOTS - 1,
          'is-click': slot === SLOTS - 1 && (step === 0 || step >= 2),
        }"
        :x="xOf(slot) + 0.6"
        :y="ROWS.except"
        :width="slotWidth - 1.2"
        height="20"
        rx="1.5"
      />
      <text class="fb-note" :class="{ 'is-shown': step >= 2 }" :x="LEFT + WIDTH" :y="ROWS.except + 40" text-anchor="end">
        held {{ EXCEPT_BUFFER.held }} · the click still there
      </text>
      <text class="fb-click" :class="{ 'is-shown': step === 0 }" :x="LEFT + WIDTH" y="132" text-anchor="end">the click, at {{ clickMs }} ms</text>
    </svg>
  </StepFrame>
</template>

<style scoped>
.fb-buffer .fb-small {
  font-size: 9.5px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.fb-buffer .fb-row {
  font-size: 11.5px;
  font-weight: 600;
}

.fb-slot {
  fill: none;
  stroke: var(--rs-border);
  stroke-width: 0.6;
  transition:
    fill 0.4s ease,
    stroke 0.4s ease;
}

.fb-slot.is-held {
  fill: var(--rs-border-strong);
  stroke: var(--rs-border-strong);
}

.fb-slot.is-click {
  fill: var(--rs-orange);
  stroke: var(--rs-orange);
}

.fb-gone,
.fb-note,
.fb-click {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.fb-gone.is-shown,
.fb-note.is-shown,
.fb-click.is-shown,
.fb-gone .fb-note {
  opacity: 1;
}

.fb-lost {
  fill: var(--rs-orange);
  opacity: 0.35;
}

.fb-buffer .fb-note {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}

.fb-buffer .fb-quiet {
  fill: var(--rs-text-muted);
}

.fb-buffer .fb-click {
  font-size: 10.5px;
  fill: var(--rs-orange-deep);
}
</style>
