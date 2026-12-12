<script setup lang="ts">
/**
 * What the server sees, and what it does not: the shop's memory at the left (the store reported
 * under its label, a `visitLog` object nothing connects, and a token kept under a key that names
 * a secret), and at the right what the server answered for each, from the capture. A step only
 * lights or shows a part.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { WITH_COUPON, shown } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const reading = WITH_COUPON;
const labels = reading.labels;
const newsletterMatches = reading.found('newsletter');
const user = shown(reading.session.user);
const token = (reading.session.accessToken as { __type?: string } | undefined)?.__type ?? '';
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="wr-seen" viewBox="0 0 640 262" role="img" :aria-label="data.alt">
      <!-- The app's memory -->
      <rect class="wr-window" x="0" y="0" width="372" height="262" rx="12" />
      <text class="wr-small" x="16" y="22">the app's memory</text>

      <g class="wr-part" :class="{ 'is-current': step === 0 || step === 2 }">
        <rect class="wr-store" x="16" y="36" width="340" height="128" rx="10" />
        <text class="wr-name" x="30" y="60">{{ labels[0] }}</text>
        <text class="wr-small" x="30" y="78">labelled, connected</text>
        <text class="wr-code" x="30" y="104">cart: {{ shown(reading.cart.coupon) }}, total {{ shown(reading.cart.total) }}</text>
        <text class="wr-code" x="30" y="128">session.user: {{ user }}</text>
        <g class="wr-token" :class="{ 'is-lit': step === 2 }">
          <rect x="24" y="136" width="250" height="22" rx="6" />
          <g transform="translate(38 147) scale(0.42)">
            <path d="M-8 -4v-6a8 8 0 0 1 16 0v6" fill="none" stroke-width="3" class="wr-lock-line" />
            <rect x="-12" y="-4" width="24" height="19" rx="4" class="wr-lock" />
          </g>
          <text class="wr-code" x="52" y="152">session.accessToken</text>
        </g>
      </g>

      <g class="wr-part" :class="{ 'is-current': step === 1 }">
        <rect class="wr-loose" x="16" y="178" width="340" height="68" rx="10" />
        <text class="wr-name wr-faint" x="30" y="202">visitLog</text>
        <text class="wr-small" x="30" y="220">not connected</text>
        <text class="wr-code wr-faint" x="30" y="238">referrer: "newsletter"</text>
      </g>

      <!-- What the server answered -->
      <path class="wr-wire" :class="{ 'is-lit': step === 0 }" d="M356 98 H402" />
      <rect class="wr-server" x="402" y="0" width="238" height="262" rx="12" />
      <text class="wr-small" x="418" y="22">what the server answered</text>

      <g class="wr-answer" :class="{ 'is-shown': step >= 0, 'is-current': step === 0 }">
        <text class="wr-tool" x="418" y="54">status · labels</text>
        <text v-for="(label, index) in labels" :key="label" class="wr-code wr-strong" x="430" :y="76 + index * 18">{{ label }}</text>
      </g>
      <g class="wr-answer" :class="{ 'is-shown': step >= 1, 'is-current': step === 1 }">
        <text class="wr-tool" x="418" y="122">find_in_state "newsletter"</text>
        <text class="wr-code wr-strong" x="430" y="144">"matches": [{{ newsletterMatches.join(', ') }}]</text>
      </g>
      <g class="wr-answer" :class="{ 'is-shown': step >= 2, 'is-current': step === 2 }">
        <text class="wr-tool" x="418" y="190">get_state Shop.session</text>
        <text class="wr-code" x="430" y="212">user: {{ user }}</text>
        <text class="wr-code wr-redacted" x="430" y="232">accessToken: {{ token }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.wr-window,
.wr-server {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
}

.wr-server {
  fill: var(--rs-paper-tint);
}

.wr-seen .wr-small {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.wr-seen .wr-name {
  font-family: var(--rs-font-display);
  font-size: 15px;
  font-weight: 700;
}

.wr-seen .wr-code {
  font-size: 11.5px;
  fill: var(--rs-text-muted);
}

.wr-seen .wr-strong {
  fill: var(--rs-text);
  font-weight: 600;
}

.wr-seen .wr-faint {
  fill: var(--rs-text-faint);
}

.wr-seen .wr-tool {
  font-size: 11.5px;
  font-weight: 600;
}

.wr-store {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.35s ease;
}

.wr-part.is-current .wr-store {
  stroke: var(--rs-orange);
  stroke-width: 1.5;
}

.wr-loose {
  fill: none;
  stroke: var(--rs-text-faint);
  stroke-dasharray: 5 4;
}

.wr-part {
  opacity: 0.7;
  transition: opacity 0.4s ease;
}

.wr-part.is-current {
  opacity: 1;
}

.wr-token rect {
  fill: none;
  transition: fill 0.35s ease;
}

.wr-token.is-lit rect {
  fill: var(--rs-orange-soft);
}

.wr-lock {
  fill: var(--rs-text-muted);
}

.wr-lock-line {
  stroke: var(--rs-text-muted);
}

.wr-wire {
  fill: none;
  stroke: var(--rs-border-strong);
  stroke-width: 1.5;
  transition: stroke 0.35s ease;
}

.wr-wire.is-lit {
  stroke: var(--rs-orange);
  stroke-width: 2;
}

.wr-answer {
  opacity: 0;
  transition: opacity 0.45s ease;
}

.wr-answer.is-shown {
  opacity: 0.6;
}

.wr-answer.is-current {
  opacity: 1;
}

.wr-seen .wr-redacted {
  fill: var(--rs-orange-deep);
  font-weight: 600;
}
</style>
