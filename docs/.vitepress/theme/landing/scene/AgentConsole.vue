<script setup lang="ts">
/**
 * The agent's window: who it is, what it was asked, the tools it calls, what they
 * returned, the lines it changed and what it says. It only draws what the scene
 * hands it. Two skins: a warm brown one for Claude and a neutral dark one for
 * ChatGPT. What only the engine reports (what a write woke, and why) carries a
 * quiet "engine" mark.
 */
import { computed } from 'vue';
import AssistantMark from './AssistantMark.vue';
import type { AssistantId, TranscriptItem } from './scenarios';

const props = defineProps<{
  assistant: AssistantId;
  assistantName: string;
  taskName: string;
  transcript: TranscriptItem[];
  promptText: string;
  isWorking: boolean;
}>();

/** Between two tool calls the agent is reading and deciding: three quiet dots. */
const isThinking = computed(() => {
  if (!props.isWorking) {
    return false;
  }
  const lastItem = props.transcript[props.transcript.length - 1];
  return lastItem === undefined || lastItem.kind !== 'tool' || lastItem.isDone;
});

const SERVER_NAMES = { browser: 'browser', 'rocket-state': 'rocket-state', editor: 'editor' };
</script>

<template>
  <div class="rs-console" :data-assistant="assistant">
    <header class="rs-console-bar">
      <span class="rs-window-dots" aria-hidden="true"><i /><i /><i /></span>
      <Transition name="rs-console-swap" mode="out-in">
        <span :key="assistant" class="rs-console-who">
          <AssistantMark :assistant="assistant" />
          <b>{{ assistantName }}</b>
          <span class="rs-console-task">{{ taskName }}</span>
        </span>
      </Transition>
      <span class="rs-console-server" title="MCP server">
        <i />
        rocket-state
      </span>
    </header>

    <div class="rs-console-body">
      <Transition name="rs-console-fade">
        <div v-if="transcript.length === 0" :key="assistant" class="rs-console-greeting">
          <AssistantMark :assistant="assistant" />
          <span>What are we working on?</span>
        </div>
      </Transition>

      <TransitionGroup name="rs-console-line" tag="div" class="rs-console-lines">
        <div
          v-for="item in transcript"
          :key="item.id"
          class="rs-console-line"
          :class="`is-${item.kind}`"
        >
          <template v-if="item.kind === 'user'">
            <span class="rs-console-bubble">{{ item.text }}</span>
          </template>

          <template v-else-if="item.kind === 'tool'">
            <span class="rs-console-status" :class="{ 'is-done': item.isDone }">
              <svg v-if="item.isDone" viewBox="0 0 12 12"><path d="M2.6 6.4 5 8.8 9.6 3.6" /></svg>
            </span>
            <span class="rs-console-chip" :class="`is-${item.server}`">
              {{ SERVER_NAMES[item.server] }}
            </span>
            <span class="rs-console-call">{{ item.call }}</span>
            <span class="rs-console-detail">{{ item.detail }}</span>
          </template>

          <template v-else-if="item.kind === 'result'">
            <div
              v-for="(row, rowIndex) in item.rows"
              :key="`${row.tag}-${rowIndex}`"
              class="rs-console-event"
              :class="{ 'has-no-tag': row.tag === '' }"
            >
              <span v-if="row.tag !== ''" class="rs-console-event-id">{{ row.tag }}</span>
              <span class="rs-console-event-type">
                {{ row.type }}
                <span v-if="row.isEngine" class="rs-console-engine">engine</span>
              </span>
              <span class="rs-console-event-fields">
                <span v-for="(field, fieldIndex) in row.fields" :key="fieldIndex">
                  <i>{{ field.key }}</i>
                  {{ field.value }}
                </span>
              </span>
            </div>
          </template>

          <template v-else-if="item.kind === 'diff'">
            <span v-for="(line, index) in item.edit.removed" :key="`removed-${index}`" class="is-removed">{{ line }}</span>
            <span v-for="(line, index) in item.edit.added" :key="`added-${index}`" class="is-added">{{ line }}</span>
          </template>

          <template v-else>
            <template v-for="(part, index) in item.parts" :key="index">
              <code v-if="typeof part !== 'string'">{{ part.code }}</code>
              <template v-else>{{ part }}</template>
            </template>
            <span v-if="item.isFromEngine" class="rs-console-engine">engine</span>
          </template>
        </div>

        <div v-if="isThinking" key="thinking" class="rs-console-line is-thinking">
          <i /><i /><i />
        </div>
      </TransitionGroup>
    </div>

    <div class="rs-console-composer">
      <span class="rs-console-input" :class="{ 'is-empty': promptText === '' }">
        <template v-if="promptText !== ''">{{ promptText }}<i class="rs-console-caret" /></template>
        <template v-else-if="isWorking">Working…</template>
        <template v-else>Reply to {{ assistantName }}</template>
      </span>
      <span class="rs-console-send" :class="{ 'is-working': isWorking, 'is-ready': promptText !== '' }">
        <svg v-if="isWorking" viewBox="0 0 12 12"><rect x="3" y="3" width="6" height="6" rx="1.2" /></svg>
        <svg v-else viewBox="0 0 12 12"><path d="M6 9.6V2.6M2.9 5.6 6 2.5l3.1 3.1" /></svg>
      </span>
    </div>

    <footer class="rs-console-foot">
      <span>orbit-supply</span>
      <span>main</span>
    </footer>
  </div>
</template>

<style scoped>
.rs-console {
  --k-bg: #2b2420;
  --k-bar: #332a25;
  --k-sunk: #221c18;
  --k-raised: #3c322b;
  --k-line: #4b3f36;
  --k-text: #f5efe8;
  --k-muted: #c6b7a8;
  --k-faint: #97887a;
  --k-accent: #d97757;
  --k-accent-ink: #2b2420;

  display: flex;
  flex-direction: column;
  height: 100%;
  border: 1px solid var(--k-line);
  border-radius: 14px;
  background: var(--k-bg);
  color: var(--k-text);
  font-family: var(--rs-font-body);
  font-size: 12.5px;
  line-height: 1.5;
  overflow: hidden;
  container-type: inline-size;
  transition:
    background-color 0.5s ease,
    border-color 0.5s ease,
    color 0.5s ease;
}

.rs-console[data-assistant='chatgpt'] {
  --k-bg: #212121;
  --k-bar: #272727;
  --k-sunk: #171717;
  --k-raised: #303030;
  --k-line: #3d3d3d;
  --k-text: #ececec;
  --k-muted: #b4b4b4;
  --k-faint: #8c8c8c;
  --k-accent: #ffffff;
  --k-accent-ink: #171717;
}

/* ------------------------------------------------------------------ the bar */

.rs-console-bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  padding: 0 12px 0 14px;
  background: var(--k-bar);
  border-bottom: 1px solid var(--k-line);
  transition:
    background-color 0.5s ease,
    border-color 0.5s ease;
}

.rs-window-dots {
  display: inline-flex;
  gap: 6px;
}

.rs-window-dots i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--k-line);
  transition: background-color 0.5s ease;
}

.rs-console-who {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-size: 13px;
}

.rs-console-who b {
  font-family: var(--rs-font-display);
  font-weight: 600;
  letter-spacing: -0.01em;
}

.rs-console-task {
  padding-left: 8px;
  border-left: 1px solid var(--k-line);
  color: var(--k-muted);
  white-space: nowrap;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-console-server {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px 3px 7px;
  border: 1px solid var(--k-line);
  border-radius: 999px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--k-muted);
  white-space: nowrap;
  transition:
    border-color 0.5s ease,
    color 0.5s ease;
}

.rs-console-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
  box-shadow: 0 0 0 3px rgba(246, 130, 31, 0.22);
}

.rs-console-swap-enter-active,
.rs-console-swap-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.22s ease;
}

.rs-console-swap-enter-from {
  opacity: 0;
  transform: translateY(5px);
}

.rs-console-swap-leave-to {
  opacity: 0;
  transform: translateY(-5px);
}

/* ----------------------------------------------------------- the transcript */

.rs-console-body {
  position: relative;
  flex: 1;
  min-height: 0;
}

.rs-console-greeting {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--k-muted);
  font-family: var(--rs-font-display);
  font-size: 15px;
  letter-spacing: -0.01em;
}

.rs-console-greeting .rs-assistant-mark {
  width: 30px;
  height: 30px;
}

.rs-console-fade-enter-active {
  transition: opacity 0.3s ease;
}

/* It is out of the way before the first line has finished arriving */
.rs-console-fade-leave-active {
  transition: opacity 0.12s ease;
}

.rs-console-fade-enter-from,
.rs-console-fade-leave-to {
  opacity: 0;
}

/* New lines arrive at the bottom and push the older ones up and out, under a fade */
.rs-console-lines {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 14px 10px;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 30px);
  mask-image: linear-gradient(to bottom, transparent 0, #000 30px);
}

.rs-console-line {
  flex: none;
}

.rs-console-line-enter-active {
  transition:
    opacity 0.32s ease,
    transform 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-console-line-move {
  transition: transform 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-console-line-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.rs-console-line-leave-active {
  /* A line that is leaving is gone at once: the stage has already faded */
  display: none !important;
  animation: none !important;
  transition: none !important;
}

.rs-console-line.is-user {
  display: flex;
  justify-content: flex-end;
  padding-left: 44px;
}

.rs-console-bubble {
  padding: 7px 12px;
  border-radius: 14px 14px 4px 14px;
  background: var(--k-raised);
  transition: background-color 0.5s ease;
}

.rs-console-line.is-tool {
  display: flex;
  align-items: center;
  gap: 7px;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  white-space: nowrap;
}

.rs-console-status {
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid var(--k-line);
  border-top-color: var(--k-accent);
  animation: rs-console-spin 0.7s linear infinite;
}

.rs-console-status.is-done {
  border: 0;
  animation: none;
}

.rs-console-status svg {
  display: block;
  width: 12px;
  height: 12px;
  fill: none;
  stroke: var(--k-muted);
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@keyframes rs-console-spin {
  to {
    transform: rotate(360deg);
  }
}

.rs-console-chip {
  padding: 0 6px;
  border-radius: 5px;
  background: var(--k-raised);
  color: var(--k-muted);
  font-size: 10.5px;
  line-height: 18px;
  transition:
    background-color 0.5s ease,
    color 0.5s ease;
}

/* Our own server is the one thing in the console that wears the brand's colour */
.rs-console-chip.is-rocket-state {
  background: rgba(246, 130, 31, 0.18);
  color: var(--rs-orange-light);
}

.rs-console-call {
  color: var(--k-text);
}

.rs-console-detail {
  color: var(--k-faint);
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-console-line.is-result {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-left: 19px;
  padding: 8px 10px;
  border: 1px solid var(--k-line);
  border-left: 2px solid var(--rs-orange);
  border-radius: 4px 8px 8px 4px;
  background: var(--k-sunk);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  line-height: 1.45;
  transition:
    background-color 0.5s ease,
    border-color 0.5s ease;
}

.rs-console-event {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 8px;
}

.rs-console-event.has-no-tag {
  grid-template-columns: minmax(0, 1fr);
}

.rs-console-event.has-no-tag .rs-console-event-fields {
  grid-column: 1;
}

.rs-console-event-id {
  color: var(--k-faint);
}

.rs-console-event-type {
  color: var(--k-text);
  font-weight: 500;
  overflow-wrap: anywhere;
}

/*
 * What only the engine reports: a reaction, and what triggered it. Quiet, in the brand's
 * colour, so that it reads as something more rather than as a warning.
 */
.rs-console-engine {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
  padding: 0 5px 0 4px;
  border: 1px solid rgba(246, 130, 31, 0.32);
  border-radius: 4px;
  font-family: var(--rs-font-mono);
  font-size: 9.5px;
  font-weight: 400;
  line-height: 14px;
  letter-spacing: 0.02em;
  vertical-align: 1px;
  color: var(--rs-orange-light);
  white-space: nowrap;
}

.rs-console-engine::before {
  content: '';
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--rs-orange);
}

/* The lines an edit took out and put in, as a diff shows them */
.rs-console-line.is-diff {
  display: flex;
  flex-direction: column;
  margin-left: 19px;
  padding: 5px 0;
  border: 1px solid var(--k-line);
  border-radius: 8px;
  background: var(--k-sunk);
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  line-height: 1.5;
  overflow: hidden;
  transition:
    background-color 0.5s ease,
    border-color 0.5s ease;
}

.rs-console-line.is-diff span {
  padding: 0 10px 0 22px;
  text-indent: -12px;
  overflow-wrap: anywhere;
}

.rs-console-line.is-diff .is-removed {
  background: rgba(229, 83, 75, 0.13);
  color: #f0a59d;
}

.rs-console-line.is-diff .is-added {
  background: rgba(63, 185, 110, 0.13);
  color: #9fdcb4;
}

.rs-console-line.is-diff .is-removed::before {
  content: '−  ';
}

.rs-console-line.is-diff .is-added::before {
  content: '+  ';
}

.rs-console-event-fields {
  grid-column: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  color: var(--k-muted);
}

.rs-console-event-fields i {
  font-style: normal;
  color: var(--k-faint);
}

.rs-console-line.is-say {
  color: var(--k-text);
}

.rs-console-line.is-say code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--k-raised);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--k-text);
  white-space: nowrap;
  transition: background-color 0.5s ease;
}

.rs-console-line.is-thinking {
  display: flex;
  gap: 4px;
  height: 12px;
  align-items: center;
  padding-left: 2px;
}

.rs-console-line.is-thinking i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--k-muted);
  animation: rs-console-think 1s ease-in-out infinite;
}

.rs-console-line.is-thinking i:nth-child(2) {
  animation-delay: 0.15s;
}

.rs-console-line.is-thinking i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes rs-console-think {
  0%,
  100% {
    opacity: 0.25;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

/* ------------------------------------------------------------- the composer */

.rs-console-composer {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 12px;
  padding: 6px 6px 6px 13px;
  min-height: 40px;
  border: 1px solid var(--k-line);
  border-radius: 13px;
  background: var(--k-raised);
  transition:
    background-color 0.5s ease,
    border-color 0.5s ease;
}

.rs-console-input {
  flex: 1;
  min-width: 0;
  color: var(--k-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-console-input.is-empty {
  color: var(--k-faint);
}

.rs-console-caret {
  display: inline-block;
  width: 1.5px;
  height: 14px;
  margin-left: 1px;
  vertical-align: -2px;
  background: var(--k-accent);
  animation: rs-console-blink 1s steps(2, start) infinite;
}

@keyframes rs-console-blink {
  to {
    visibility: hidden;
  }
}

.rs-console-send {
  flex: none;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 9px;
  background: var(--k-line);
  color: var(--k-faint);
  transition:
    background-color 0.25s ease,
    color 0.25s ease,
    transform 0.25s ease;
}

.rs-console-send.is-ready,
.rs-console-send.is-working {
  background: var(--k-accent);
  color: var(--k-accent-ink);
}

.rs-console-send.is-ready {
  transform: scale(1.06);
}

.rs-console-send svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-console-send.is-working svg {
  fill: currentColor;
  stroke: none;
}

.rs-console-foot {
  flex: none;
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  height: 28px;
  padding: 0 16px;
  align-items: center;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  color: var(--k-faint);
}

.rs-console-foot span + span::before {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-right: 6px;
  border: 1.2px solid currentColor;
  border-radius: 50%;
  vertical-align: 1px;
}

/* A narrow console gives the room of its three window dots to its title */
@container (max-width: 390px) {
  .rs-window-dots {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-console-status,
  .rs-console-caret,
  .rs-console-line.is-thinking i {
    animation: none;
  }

  .rs-console-line-enter-active,
  .rs-console-line-move {
    transition: none;
  }
}
</style>
