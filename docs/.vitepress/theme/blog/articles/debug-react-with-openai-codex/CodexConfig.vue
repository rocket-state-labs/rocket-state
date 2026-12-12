<script setup lang="ts">
/**
 * The configuration of "How to Debug React Applications With OpenAI Codex", in a terminal: the
 * command that adds the server, Codex's answer, the table it wrote into config.toml, and what
 * `codex mcp get` shows of it. Every line is Codex CLI's own, captured against a scratch home.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { CODEX, section } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

const added = section(CODEX, 'codex mcp add');
const table = section(CODEX, 'config.toml');
const got = section(CODEX, 'codex mcp get');
const isKey = (line: string) => /^(command|args) =/.test(line);
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <svg class="cx-term" viewBox="0 0 640 336" role="img" :aria-label="data.alt">
      <rect class="cx-window" x="8" y="6" width="624" height="322" rx="12" />
      <line class="cx-rule" x1="8" y1="30" x2="632" y2="30" />
      <circle v-for="dot in 3" :key="dot" class="cx-dot" :cx="14 + dot * 12" cy="18" r="3.5" />
      <text class="cx-head" x="70" y="22">terminal · a scratch CODEX_HOME</text>

      <text class="cx-line is-prompt" x="26" y="56"><tspan class="cx-dollar">$ </tspan>codex mcp add rocket-state -- npx rocket-state mcp</text>
      <g class="cx-part" :class="{ 'is-shown': step >= 1 }">
        <text v-for="(line, index) in added" :key="index" class="cx-line is-answer" x="26" :y="80 + index * 18">{{ line }}</text>
      </g>

      <g class="cx-part" :class="{ 'is-shown': step >= 2, 'is-now': step === 2 }">
        <rect class="cx-file" x="26" y="98" width="300" height="100" rx="9" />
        <text class="cx-head" x="40" y="119">config.toml</text>
        <text v-for="(line, index) in table" :key="index" class="cx-line" :class="{ 'is-key': isKey(line) }" x="40" :y="142 + index * 18" xml:space="preserve">{{ line }}</text>
      </g>

      <g class="cx-part" :class="{ 'is-shown': step >= 3 }">
        <text class="cx-line is-prompt" x="26" y="226"><tspan class="cx-dollar">$ </tspan>codex mcp get rocket-state</text>
        <text v-for="(line, index) in got.slice(0, 4)" :key="`a${index}`" class="cx-line is-answer" x="26" :y="250 + index * 18" xml:space="preserve">{{ line }}</text>
        <text v-for="(line, index) in got.slice(4)" :key="`b${index}`" class="cx-line is-answer" x="330" :y="250 + index * 18" xml:space="preserve">{{ line }}</text>
      </g>
    </svg>
  </StepFrame>
</template>

<style scoped>
.cx-term text {
  font-family: var(--rs-font-mono);
}

.cx-window {
  fill: var(--rs-paper-tint);
  stroke: var(--rs-border-strong);
}

.cx-rule {
  stroke: var(--rs-border);
}

.cx-dot {
  fill: var(--rs-border-strong);
}

.cx-term .cx-head {
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  fill: var(--rs-text-faint);
}

.cx-term .cx-line {
  font-size: 12px;
  fill: var(--rs-text-muted);
}

.cx-term .cx-line.is-prompt {
  fill: var(--rs-text);
}

.cx-term .cx-dollar {
  fill: var(--rs-orange-deep);
}

.cx-term .cx-line.is-key {
  fill: var(--rs-text);
}

.cx-part.is-now .cx-line.is-key {
  fill: var(--rs-orange-deep);
}

.cx-file {
  fill: var(--rs-paper);
  stroke: var(--rs-border-strong);
  transition: stroke 0.4s ease;
}

.cx-part.is-now .cx-file {
  stroke: var(--rs-orange);
}

.cx-part {
  opacity: 0.12;
  transition: opacity 0.45s ease;
}

.cx-part.is-shown {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .cx-part,
  .cx-file {
    transition: none;
  }
}
</style>
