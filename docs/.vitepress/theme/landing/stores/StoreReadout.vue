<script setup lang="ts">
/**
 * What the agent reads after one call into the store: the tool it asks, then the event the
 * server holds, field by field, each change with its value before and after. The event is
 * the one `tests/docs.homeStores.*` reads back from a real server (`storeEvents.ts`).
 *
 * Each new `playCount` asks again: the call runs for a moment, then the fields rise in one
 * after another and the new values light. A reader who asked for less motion gets the answer
 * at once.
 */
import { TOOL_DEFINITIONS } from '@rocket-internal/mcp/toolDefinitions';
import { withBase } from 'vitepress';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import LibraryLogo from '../../components/LibraryLogo.vue';
import type { ShownChange, StoreSample } from './storeEvents';

const props = defineProps<{
  sample: StoreSample;
  logo: string;
  /** Where to read more about this library. */
  guideText: string;
  guideLink: string;
  /** Each new count asks again; 0 is before the section has arrived. */
  playCount: number;
  isStill: boolean;
}>();

/** The tools that read the app's state: the agent has the same ones whatever the library. */
const READING_TOOLS = TOOL_DEFINITIONS.filter((tool) => tool.annotations.readOnlyHint === true).map(
  (tool) => tool.name,
);
const TOOL_IN_USE = 'wait_for_event';

/** How long the call takes on screen before its answer arrives. */
const CALL_MILLISECONDS = 650;

const isCalling = ref(true);
let callTimer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => props.playCount,
  (count) => {
    clearTimeout(callTimer);
    if (props.isStill) {
      isCalling.value = false;
      return;
    }
    isCalling.value = true;
    if (count === 0) {
      return;
    }
    callTimer = setTimeout(() => {
      isCalling.value = false;
    }, CALL_MILLISECONDS);
  },
  { immediate: true },
);

watch(
  () => props.isStill,
  (isStill) => {
    if (isStill) {
      clearTimeout(callTimer);
      isCalling.value = false;
    }
  },
);

onBeforeUnmount(() => clearTimeout(callTimer));

/** A value as the server's JSON writes it, with the keys of an object left bare to read easily. */
function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(formatValue).join(', ')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const fields = Object.entries(value).map(([key, field]) => `${key}: ${formatValue(field)}`);
    return `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value);
}

interface ShownField {
  key: string;
  value: string;
}

const fields = computed<ShownField[]>(() => {
  const shown: ShownField[] = [];
  const { event } = props.sample;
  if (event.origin !== undefined) {
    shown.push({ key: 'origin', value: JSON.stringify(event.origin) });
  }
  if (event.action !== undefined) {
    shown.push({ key: 'action', value: formatValue(event.action) });
  }
  return shown;
});

function hasBefore(change: ShownChange): boolean {
  return 'before' in change;
}
</script>

<template>
  <div class="rs-sread" :class="{ 'is-calling': isCalling }">
    <div class="rs-sread-head">
      <span class="rs-sread-title">What your agent reads</span>
      <span class="rs-sread-server"><i />rocket-state mcp</span>
    </div>

    <ol :key="`${sample.id}-${playCount}`" class="rs-sread-steps">
      <li class="rs-sread-step is-ask">
        <span class="rs-sread-label">You ask</span>
        <p class="rs-sread-bubble">Add a fuel cell to the cart. What did that change?</p>
      </li>
      <li class="rs-sread-step is-app">
        <span class="rs-sread-label">The click runs</span>
        <code class="rs-sread-trigger">{{ sample.trigger }}</code>
      </li>
      <li class="rs-sread-step is-call">
        <span class="rs-sread-label">The agent calls</span>
        <span class="rs-sread-tool">
          <i />
          {{ TOOL_IN_USE }}
          <span>detail: "changes"</span>
        </span>
        <div v-if="isCalling" class="rs-sread-waiting" aria-hidden="true"><i /><i /><i /></div>
        <div v-else :key="`${sample.id}-${playCount}`" class="rs-sread-event">
          <div class="rs-sread-type">
            <LibraryLogo v-if="logo" :id="logo" />
            <code>{{ sample.event.type }}</code>
          </div>
          <dl>
            <div
              v-for="(field, index) in fields"
              :key="field.key"
              :style="{ '--rs-field-order': index }"
            >
              <dt>{{ field.key }}</dt>
              <dd>
                <code>{{ field.value }}</code>
              </dd>
            </div>
            <div class="is-changes" :style="{ '--rs-field-order': fields.length }">
              <dt>changes</dt>
              <dd>
                <span
                  v-for="(change, index) in sample.event.changes"
                  :key="change.path"
                  class="rs-sread-change"
                  :style="{ '--rs-change-order': index }"
                >
                  <code class="rs-sread-path">{{ change.path }}</code>
                  <span class="rs-sread-values">
                    <code v-if="hasBefore(change)" class="rs-sread-before">{{
                      formatValue(change.before)
                    }}</code>
                    <i aria-hidden="true">→</i>
                    <span class="visually-hidden">becomes</span>
                    <code class="rs-sread-new">{{ formatValue(change.after) }}</code>
                  </span>
                </span>
              </dd>
            </div>
          </dl>
        </div>
      </li>
    </ol>

    <div class="rs-sread-tools">
      <p>The same tools, whatever the library</p>
      <ul>
        <li v-for="tool in READING_TOOLS" :key="tool" :class="{ 'is-in-use': tool === TOOL_IN_USE }">
          {{ tool }}
        </li>
      </ul>
    </div>

    <div class="rs-sread-foot">
      <p><b>At every change</b> {{ sample.sees }}</p>
      <a :href="withBase(guideLink)">
        {{ guideText }}
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
      </a>
    </div>
  </div>
</template>

<style scoped>
.rs-sread {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--rs-border-strong);
  border-radius: 14px;
  background: var(--rs-paper);
  color: var(--rs-text);
  overflow: hidden;
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 14px 30px -10px rgba(22, 24, 28, 0.22),
    0 40px 70px -30px rgba(22, 24, 28, 0.3);
}

.dark .rs-sread {
  box-shadow:
    0 0 0 1px rgba(255, 255, 255, 0.03),
    0 18px 40px -12px rgba(0, 0, 0, 0.7),
    0 40px 80px -30px rgba(0, 0, 0, 0.8);
}

.rs-sread-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 38px;
  padding: 0 12px 0 16px;
  border-bottom: 1px solid var(--rs-border);
}

.rs-sread-title {
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.rs-sread-server {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-text-muted);
  white-space: nowrap;
}

.rs-sread-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-green);
  box-shadow: 0 0 0 3px var(--rs-green-soft);
}

/* ------------------------------------------------------------------ the steps */

/* One rail down the left, a dot for each step: what was asked, what ran, what came back */
.rs-sread-steps {
  flex: 1;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0;
  padding: 18px 16px 20px 40px;
  list-style: none;
}

/* The rail from each dot down to the next one */
.rs-sread-step:not(:last-child)::after {
  content: '';
  position: absolute;
  left: -20px;
  top: 16px;
  bottom: -14px;
  border-left: 1.5px dashed var(--rs-border-strong);
}

.rs-sread-step {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 7px;
  min-width: 0;
  margin: 0;
  animation: rs-sread-step 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
}

.rs-sread-step.is-app {
  animation-delay: 0.12s;
}

.rs-sread-step.is-call {
  animation-delay: 0.24s;
}

@keyframes rs-sread-step {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.rs-sread-step::before {
  content: '';
  position: absolute;
  left: -24px;
  top: 3px;
  width: 9px;
  height: 9px;
  border: 1.5px solid var(--rs-border-strong);
  border-radius: 50%;
  background: var(--rs-paper);
}

.rs-sread-step.is-call::before {
  border-color: var(--rs-orange);
  background: var(--rs-orange);
  box-shadow: 0 0 0 4px rgba(246, 130, 31, 0.18);
}

.rs-sread-label {
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  line-height: 15px;
  text-transform: uppercase;
  color: var(--rs-text-ghost);
}

.rs-sread-bubble {
  margin: 0;
  padding: 7px 12px;
  border: 1px solid var(--rs-border);
  border-radius: 12px 12px 12px 4px;
  background: var(--rs-paper-tint);
  font-size: 14px;
  line-height: 1.45;
  color: var(--rs-text);
}

.rs-sread-trigger {
  max-width: 100%;
  overflow-wrap: anywhere;
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  color: var(--rs-text);
  background: none;
  padding: 0;
}

/* The tool the agent calls, as an agent's window names it */
.rs-sread-tool {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 3px 10px 3px 8px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-text);
  white-space: nowrap;
}

.rs-sread-tool span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--rs-text-ghost);
}

.rs-sread-tool i {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--rs-green);
  box-shadow: 0 0 0 3px var(--rs-green-soft);
  transition: background-color 0.3s ease;
}

.rs-sread.is-calling .rs-sread-tool i {
  background: var(--rs-orange);
  box-shadow: 0 0 0 3px rgba(246, 130, 31, 0.2);
  animation: rs-sread-pulse 0.9s ease-in-out infinite;
}

@keyframes rs-sread-pulse {
  50% {
    box-shadow: 0 0 0 6px rgba(246, 130, 31, 0.08);
  }
}

/* ------------------------------------------------------------------ the event */

.rs-sread-waiting {
  display: flex;
  gap: 5px;
  padding: 10px 2px;
}

.rs-sread-waiting i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-text-ghost);
  animation: rs-sread-think 1s ease-in-out infinite;
}

.rs-sread-waiting i:nth-child(2) {
  animation-delay: 0.15s;
}

.rs-sread-waiting i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes rs-sread-think {
  0%,
  80%,
  100% {
    opacity: 0.25;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.rs-sread-event {
  align-self: stretch;
  border: 1px solid var(--rs-border);
  border-radius: 12px;
  background: var(--rs-paper-tint);
  overflow: hidden;
  animation: rs-sread-arrive 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes rs-sread-arrive {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.985);
  }
}

.rs-sread-type {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--rs-border);
  background: var(--rs-paper);
}

.rs-sread-type :deep(.rs-library-logo) {
  margin: 0;
}

.rs-sread-type code {
  font-family: var(--rs-font-mono);
  font-size: 13px;
  font-weight: 500;
  color: var(--rs-text);
  background: none;
  padding: 0;
  overflow-wrap: anywhere;
}

.rs-sread-event dl {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 6px 0;
}

.rs-sread-event dl > div {
  display: grid;
  grid-template-columns: 66px minmax(0, 1fr);
  gap: 12px;
  padding: 6px 14px;
  animation: rs-sread-field 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)
    calc(0.12s + var(--rs-field-order, 0) * 0.12s) backwards;
}

@keyframes rs-sread-field {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.rs-sread-event dt {
  padding-top: 1px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.06em;
  color: var(--rs-text-ghost);
}

.rs-sread-event dd {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  min-width: 0;
}

.rs-sread-event dd code {
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text);
  background: none;
  padding: 0;
  overflow-wrap: anywhere;
}

.rs-sread-change {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
}

.rs-sread-event .rs-sread-path {
  color: var(--rs-text-muted);
}

.rs-sread-values {
  display: inline-flex;
  align-items: baseline;
  gap: 7px;
  white-space: nowrap;
}

.rs-sread-values i {
  font-style: normal;
  color: var(--rs-text-ghost);
}

.rs-sread-event .rs-sread-before {
  color: var(--rs-text-faint);
  text-decoration: line-through;
  text-decoration-color: var(--rs-border-strong);
}

/* The value the change brought arrives lit, and settles */
.rs-sread-event .rs-sread-new {
  padding: 0 5px;
  border-radius: 5px;
  font-weight: 500;
  color: var(--rs-orange-deep);
  background: var(--rs-orange-soft);
  animation: rs-sread-light 1.4s ease calc(0.45s + var(--rs-change-order, 0) * 0.14s) backwards;
}

@keyframes rs-sread-light {
  0% {
    opacity: 0;
    box-shadow: 0 0 0 0 rgba(246, 130, 31, 0.5);
  }
  25% {
    opacity: 1;
    box-shadow: 0 0 0 5px rgba(246, 130, 31, 0.18);
  }
  100% {
    box-shadow: 0 0 0 9px rgba(246, 130, 31, 0);
  }
}

/* ----------------------------------------------------------------- the tools */

.rs-sread-tools {
  padding: 13px 16px 14px;
  border-top: 1px solid var(--rs-border);
}

.rs-sread-tools p {
  margin: 0 0 9px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--rs-text-ghost);
}

.rs-sread-tools ul {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-sread-tools li {
  margin: 0;
  padding: 2px 9px;
  border: 1px solid var(--rs-border);
  border-radius: 7px;
  background: var(--rs-paper-tint);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  line-height: 18px;
  color: var(--rs-text-muted);
}

.rs-sread-tools li.is-in-use {
  border-color: rgba(246, 130, 31, 0.5);
  background: var(--rs-orange-soft);
  color: var(--rs-orange-deep);
}

/* ------------------------------------------------------------------ the foot */

.rs-sread-foot {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 13px 16px 15px;
  border-top: 1px solid var(--rs-border);
}

.rs-sread-foot p {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.rs-sread-foot b {
  margin-right: 4px;
  font-weight: 600;
  color: var(--rs-text);
}

.rs-sread-foot a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--rs-text);
  text-decoration: none;
}

.rs-sread-foot a svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.18s ease;
}

.rs-sread-foot a:hover svg {
  transform: translateX(3px);
}

.rs-sread-foot a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
  border-radius: 4px;
}

@media (max-width: 560px) {
  .rs-sread-event dl > div {
    grid-template-columns: minmax(0, 1fr);
    gap: 3px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-sread-step,
  .rs-sread-event,
  .rs-sread-event dl > div,
  .rs-sread-event .rs-sread-new,
  .rs-sread.is-calling .rs-sread-tool i,
  .rs-sread-waiting i {
    animation: none;
  }

  .rs-sread-foot a:hover svg {
    transform: none;
  }
}
</style>
