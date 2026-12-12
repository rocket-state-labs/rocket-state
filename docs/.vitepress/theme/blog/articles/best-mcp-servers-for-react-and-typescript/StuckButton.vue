<script setup lang="ts">
/**
 * The stuck button, in two windows, as one capture recorded it: at the left the jsdom stand-in
 * for the browser (the button, then the stand-in server's request log under it), at the right
 * the calls a script made to the state server and what each returned. Every part is in place from
 * the first frame; a step only shows or lights it.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { STUCK_STORY, buttonText } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const story = STUCK_STORY;
const before = buttonText(story.before);
const after = buttonText(story.after);
const isDisabledAfter = story.after.includes('(disabled)');
const request = story.requests[0] ?? '';
/** `POST /api/cart`, then what was sent, then the status code the stand-in answered. */
const requestParts = /^(\S+ \S+) (.*?)(\d{3})$/.exec(request) ?? ['', request, '', ''];
const event = story.first.events[0];
const seconds = story.secondTimeoutMs / 1000;
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="sb-stuck" viewBox="0 0 640 300" role="img" :aria-label="data.alt">
      <!-- The browser stand-in -->
      <rect class="sb-window" x="0" y="8" width="250" height="170" rx="12" />
      <line class="sb-rule" x1="0" x2="250" y1="36" y2="36" />
      <text class="sb-small" x="14" y="26">jsdom stand-in</text>
      <text class="sb-heading" x="22" y="68">Orbit Supply</text>
      <g class="sb-button" :class="{ 'is-pressed': step >= 1, 'is-flagged': step === 5 }">
        <rect x="22" y="92" width="150" height="40" rx="9" />
        <text class="sb-label is-before" x="97" y="117" text-anchor="middle">{{ before }}</text>
        <text class="sb-label is-after" x="97" y="117" text-anchor="middle">{{ after }}</text>
      </g>
      <text v-if="isDisabledAfter" class="sb-small sb-disabled" :class="{ 'is-shown': step >= 1 }" x="22" y="154">disabled</text>

      <!-- The stand-in server's request log -->
      <g class="sb-log" :class="{ 'is-shown': step >= 2, 'is-current': step === 2 }">
        <rect x="0" y="194" width="250" height="74" rx="10" />
        <text class="sb-small" x="14" y="214">request log</text>
        <text class="sb-code" x="14" y="236">{{ requestParts[1] }}</text>
        <text class="sb-code" x="14" y="255">{{ requestParts[2] }}<tspan class="sb-code-bad">{{ requestParts[3] }}</tspan></text>
      </g>

      <!-- The state server, called by a script -->
      <rect class="sb-terminal" x="270" y="8" width="370" height="284" rx="12" />
      <line class="sb-rule" x1="270" x2="640" y1="36" y2="36" />
      <text class="sb-small" x="284" y="26">state server · calls made by a script</text>

      <g class="sb-call" :class="{ 'is-shown': step >= 3, 'is-current': step === 3 }">
        <text class="sb-tool" x="286" y="62">› wait_for_event</text>
        <text class="sb-code" x="300" y="84">{{ event?.type }} · {{ event?.action?.type }}</text>
        <rect class="sb-lit" x="292" y="92" width="334" height="22" rx="5" />
        <text class="sb-code sb-change" x="300" y="107">{{ story.changeLines[0] }}</text>
      </g>

      <g class="sb-call" :class="{ 'is-shown': step >= 4, 'is-current': step === 4 }">
        <text class="sb-tool" x="286" y="146">› wait_for_event, again</text>
        <rect class="sb-empty" x="300" y="156" width="210" height="24" rx="6" />
        <text class="sb-small" x="405" y="172" text-anchor="middle">{{ seconds }} s, no event</text>
        <text class="sb-code" x="520" y="172">timedOut: {{ story.second.timedOut }}</text>
      </g>

      <g class="sb-call" :class="{ 'is-shown': step >= 5, 'is-current': step === 5 }">
        <text class="sb-tool" x="286" y="214">› get_state Cart.status</text>
        <text class="sb-code sb-strong" x="300" y="238">{{ JSON.stringify(story.status) }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.sb-window,
.sb-terminal {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.sb-terminal {
  fill: var(--rs-paper-tint);
}

.sb-rule {
  stroke: var(--rs-border);
}

.sb-stuck .sb-small {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.sb-stuck .sb-heading {
  font-family: var(--rs-font-display);
  font-size: 16px;
  font-weight: 700;
}

.sb-button rect {
  fill: var(--rs-text);
  stroke: var(--rs-text);
  stroke-width: 1.5;
  transition:
    fill 0.35s ease,
    stroke 0.35s ease;
}

.sb-stuck .sb-label {
  font-family: var(--rs-font-display);
  font-size: 13.5px;
  font-weight: 600;
  fill: var(--rs-paper);
  transition: opacity 0.3s ease;
}

.sb-label.is-after {
  opacity: 0;
}

.sb-button.is-pressed rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.sb-button.is-pressed .sb-label {
  fill: var(--rs-text-faint);
}

.sb-button.is-pressed .is-before {
  opacity: 0;
}

.sb-button.is-pressed .is-after {
  opacity: 1;
}

.sb-button.is-flagged rect {
  stroke: var(--rs-orange);
}

.sb-disabled,
.sb-log,
.sb-call {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.sb-disabled.is-shown {
  opacity: 1;
}

.sb-log.is-shown,
.sb-call.is-shown {
  opacity: 0.6;
}

.sb-log.is-current,
.sb-call.is-current {
  opacity: 1;
}

.sb-log rect {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border);
}

.sb-stuck .sb-code {
  font-size: 11px;
  fill: var(--rs-text-muted);
}

.sb-stuck .sb-code-bad {
  fill: var(--rs-accent);
  font-weight: 700;
}

.sb-stuck .sb-tool {
  font-size: 12px;
  font-weight: 600;
}

.sb-lit {
  fill: var(--rs-orange-soft);
  stroke: var(--rs-orange);
  stroke-width: 1;
}

.sb-stuck .sb-change {
  fill: var(--rs-orange-deep);
}

.sb-empty {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-dasharray: 4 4;
}

.sb-stuck .sb-strong {
  font-size: 13px;
  fill: var(--rs-text);
  font-weight: 600;
}
</style>
