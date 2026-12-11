<script setup lang="ts">
/**
 * One step of a `<HubSession>`. `who` says who acts: `you` (the developer's prompt), `agent`
 * (what it says), or the server whose tool it calls (`rocket-state`, `browser`, `editor`),
 * written as a coding agent's client writes a tool call: a chip, then the call. Its content is
 * Markdown: the result as it came back, or what was said.
 *
 *     <HubStep who="rocket-state" call="wait_for_event" detail='since: "…", settleMs: 1000'>
 */
import { ref } from 'vue';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{
  who: 'you' | 'agent' | 'rocket-state' | 'browser' | 'editor';
  /** The tool, or a title for `you` and `agent`. */
  call: string;
  detail?: string;
}>();

const WHO_NAMES = { you: 'You', agent: 'The agent', 'rocket-state': 'rocket-state', browser: 'browser', editor: 'editor' };
const isTool = props.who !== 'you' && props.who !== 'agent';

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal(`step-${props.call}-${props.detail ?? ''}`, root);
</script>

<template>
  <li
    ref="root"
    class="rs-hub-step rs-reveal"
    :class="[`is-${who}`, { 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }]"
  >
    <span class="rs-hub-step-number rs-rise" aria-hidden="true" />
    <div class="rs-hub-step-card rs-rise" style="--rs-rise-order: 0.6">
      <header class="rs-hub-step-head">
        <span class="rs-hub-step-who">{{ WHO_NAMES[who] }}</span>
        <code v-if="isTool" class="rs-hub-step-call">{{ call }}</code>
        <b v-else>{{ call }}</b>
        <code v-if="detail" class="rs-hub-step-detail">{{ detail }}</code>
      </header>
      <div class="rs-hub-step-body"><slot /></div>
    </div>
  </li>
</template>

<style scoped>
.rs-hub-step {
  counter-increment: rs-hub-step;
  position: relative;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 14px;
  padding-bottom: 18px;
}

.rs-hub-step-number {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 50%;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-text-muted);
}

.rs-hub-step-number::before {
  content: counter(rs-hub-step);
}

.rs-hub-step.is-rocket-state .rs-hub-step-number {
  border-color: var(--rs-orange);
  background: var(--rs-orange);
  color: #1a1206;
}

.rs-hub-step.is-agent .rs-hub-step-number {
  border-color: var(--rs-ink);
  background: var(--rs-ink);
  color: var(--rs-paper);
}

.rs-hub-step-card {
  min-width: 0;
  border: 1px solid var(--rs-border);
  border-radius: 12px;
  background: var(--rs-paper);
  overflow: hidden;
}

.rs-hub-step.is-rocket-state .rs-hub-step-card {
  border-color: rgba(246, 130, 31, 0.35);
}

.rs-hub-step-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper-tint);
  font-size: 13px;
}

.rs-hub-step-who {
  padding: 0 8px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 999px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  line-height: 18px;
  color: var(--rs-text-muted);
}

.rs-hub-step.is-rocket-state .rs-hub-step-who {
  border-color: rgba(246, 130, 31, 0.55);
  color: var(--rs-orange-deep);
}

.rs-hub-step-head b {
  font-weight: 600;
  color: var(--rs-text);
}

.rs-hub-step-call {
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--rs-text);
}

.rs-hub-step-detail {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-text-faint);
  overflow-wrap: anywhere;
}

/* The content is the page's own Markdown: a sentence, a result, a change of code */
.rs-hub-step-body {
  padding: 2px 14px;
  font-size: 14.5px;
  line-height: 1.6;
  color: var(--rs-text-muted);
}

.rs-hub-step-body :deep(p) {
  margin: 10px 0;
}

.rs-hub-step-body :deep(div[class*='language-']) {
  margin: 10px -14px !important;
  border-radius: 0 !important;
}

.rs-hub-step-body :deep(div[class*='language-']:last-child) {
  margin-bottom: -2px !important;
}

.rs-hub-step-body :deep(code) {
  font-size: 0.86em;
}
</style>
