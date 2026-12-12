<script setup lang="ts">
/**
 * The article's test, run against the nested component and then the fixed one, in a terminal:
 * the command, each test's mark, the assertion that failed and the counts, read from the
 * capture's `tests` run. The first run fails in orange, the second passes.
 */
import { computed } from 'vue';
import StepFrame, { type VisualStep } from '../../../components/StepFrame.vue';
import type { DrawingData } from '../../visuals/types.ts';
import { TESTS } from './story.ts';

const props = defineProps<{ data: DrawingData }>();
const steps = computed<VisualStep[]>(() => props.data.steps.map((step) => ({ caption: step.caption })));

interface Line {
  text: string;
  kind: 'command' | 'fail' | 'pass' | 'assertion' | 'count';
}

/** The runs, each from its `$` line to the next: the lines worth reading, in order. */
const runs = computed(() => {
  const found: Line[][] = [];
  const seen = new Set<string>();
  for (const line of TESTS.screen) {
    if (line.startsWith('$ ')) {
      found.push([]);
      seen.clear();
      // The command is long: broken where the test runner's own options begin
      const [before, after] = line.split(' --test ');
      found[found.length - 1].push({ text: `${before} \\`, kind: 'command' }, { text: `    --test ${after}`, kind: 'command' });
      continue;
    }
    const run = found[found.length - 1];
    // A failed test is named twice, in the list and above its assertion: once is enough here
    const name = line.replace(/ \([\d.]+ms\)$/, '');
    if (/^[✖✔] the|^[✖✔] applying/.test(line) && !seen.has(name)) {
      seen.add(name);
      run.push({ text: line, kind: line.startsWith('✖') ? 'fail' : 'pass' });
    } else if (line.includes(' !== ')) {
      run.push({ text: line.trim(), kind: 'assertion' });
    } else if (/^ℹ (pass|fail) /.test(line)) {
      run.push({ text: line, kind: 'count' });
    }
  }
  return found;
});
</script>

<template>
  <StepFrame :title="data.title" :steps="steps" v-slot="{ step }">
    <div class="tr-terminal" role="img" :aria-label="data.alt">
      <div class="tr-bar" aria-hidden="true">
        <span class="tr-dots"><i /><i /><i /></span>
        <span>terminal</span>
      </div>
      <div class="tr-body" aria-hidden="true">
        <div v-for="(run, index) in runs" :key="index" class="tr-run" :class="{ 'is-shown': index <= step, 'is-now': index === step }">
          <p v-for="(line, lineIndex) in run" :key="lineIndex" class="tr-line" :class="`is-${line.kind}`">{{ line.text }}</p>
        </div>
      </div>
    </div>
    <p v-if="data.source" class="bv-source">{{ data.source }}</p>
  </StepFrame>
</template>

<style scoped>
.tr-terminal {
  overflow: hidden;
  border: 1px solid var(--rs-panel-border);
  border-radius: 10px;
  background: var(--rs-panel);
  font-family: var(--rs-font-mono);
  font-size: 12px;
  line-height: 1.65;
}

.tr-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 34px;
  padding: 0 14px;
  border-bottom: 1px solid var(--rs-panel-border);
  color: var(--rs-panel-label);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.tr-dots {
  display: inline-flex;
  gap: 5px;
}

.tr-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #33363d;
}

.tr-body {
  padding: 14px 16px 16px;
  overflow-x: auto;
}

.tr-run {
  opacity: 0.18;
  transition: opacity 0.45s ease;
}

.tr-run + .tr-run {
  margin-top: 14px;
}

.tr-run.is-shown {
  opacity: 0.55;
}

.tr-run.is-now {
  opacity: 1;
}

.tr-line {
  margin: 0;
  white-space: pre;
  color: var(--rs-panel-text);
}

.tr-line.is-command {
  color: var(--rs-panel-bright);
}

.tr-line.is-fail,
.tr-line.is-assertion {
  color: var(--rs-orange-light);
}

.tr-line.is-assertion {
  padding-left: 18px;
}

.tr-line.is-pass {
  color: var(--rs-green-light);
}

.tr-line.is-count {
  color: var(--rs-panel-label);
}

@media (prefers-reduced-motion: reduce) {
  .tr-run {
    transition: none;
  }
}
</style>
