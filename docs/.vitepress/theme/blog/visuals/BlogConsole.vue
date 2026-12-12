<script setup lang="ts">
/**
 * An agent's console, as a designed window: the question typed at the prompt (if one was), then each tool call
 * and what it returned, then the lines the story is about lit in orange. The calls and their
 * results are a capture's, cut where `trimmed` says. Every call keeps its place from the first
 * frame; a step only shows it.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../components/StepFrame.vue';
import type { ConsoleData } from './types.ts';

const props = defineProps<{ data: ConsoleData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

function isLitLine(step: number, entry: number, line: number): boolean {
  const lit = props.data.entries[entry].lit;
  if (props.data.steps[step].isLit !== true || lit === undefined) return false;
  return line >= lit[0] && line < lit[1];
}
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="bv-console" role="img" :aria-label="data.alt">
      <div class="bv-console-bar" aria-hidden="true">
        <span class="bv-console-dots"><i /><i /><i /></span>
        <span class="bv-console-name">agent</span>
        <span class="bv-console-server"><i />rocket-state</span>
      </div>
      <div class="bv-console-body" aria-hidden="true">
        <p v-if="data.prompt !== undefined" class="bv-prompt" :class="{ 'is-typing': step === 0 }">
          <span class="bv-prompt-mark">›</span>
          <span class="bv-prompt-text">{{ data.prompt }}</span>
        </p>
        <div
          v-for="(entry, entryIndex) in data.entries"
          :key="entryIndex"
          class="bv-call"
          :class="{ 'is-shown': entryIndex < data.steps[step].calls }"
        >
          <p class="bv-call-head">
            <span class="bv-call-dot" />
            <b>{{ entry.tool }}</b>
            <span class="bv-call-args">{{ entry.args }}</span>
          </p>
          <pre class="bv-call-result"><span
              v-for="(line, lineIndex) in entry.lines"
              :key="lineIndex"
              class="bv-call-line"
              :class="{ 'is-lit': isLitLine(step, entryIndex, lineIndex) }"
            >{{ line }}
</span></pre>
          <p v-if="entry.trimmed" class="bv-call-trimmed">{{ entry.trimmed }}</p>
        </div>
      </div>
      <p class="bv-console-note">{{ data.note }}</p>
    </div>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>
