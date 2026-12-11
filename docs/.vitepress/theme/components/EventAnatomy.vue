<script setup lang="ts">
/**
 * One event as `wait_for_event` returns it with `detail: "changes"`, read field by field: each
 * step lights the lines of one field and says what it tells the agent. The event is the one the
 * React adapter sends for two clicks in one render (`useReducer` of
 * `rocket-state/adapters/react`, on React 19.1 or later in development, where the origin is the
 * component whose element made the call). Keep it the one the server returns.
 */
import StepFrame, { type VisualStep } from './StepFrame.vue';

/** One line of the event, and the field it belongs to. */
interface EventLine {
  text: string;
  field: string;
}

const EVENT_LINES: EventLine[] = [
  { text: '{', field: '' },
  { text: '  "id": 55101763446050,', field: 'id' },
  { text: '  "msSinceSessionStart": 422,', field: 'id' },
  { text: '  "type": "useReducer/Cart items",', field: 'type' },
  { text: '  "origin": "AddButton",', field: 'origin' },
  { text: '  "action": {', field: 'action' },
  { text: '    "batched": [', field: 'action' },
  { text: '      { "type": "added", "item": "fuel-cell" },', field: 'action' },
  { text: '      { "type": "added", "item": "fuel-cell" }', field: 'action' },
  { text: '    ]', field: 'action' },
  { text: '  },', field: 'action' },
  { text: '  "changes": [', field: 'changes' },
  { text: '    { "path": "Cart items[0]", "after": "fuel-cell" },', field: 'changes' },
  { text: '    { "path": "Cart items[1]", "after": "fuel-cell" }', field: 'changes' },
  { text: '  ]', field: 'changes' },
  { text: '}', field: '' },
];

const FIELD_OF_STEP = ['type', 'origin', 'action', 'changes', 'id'];

const steps: VisualStep[] = [
  {
    caption:
      'type is where it came from: the source (here the React hook, elsewhere redux, zustand, pod, broadcast or error), then the label the app gave it.',
  },
  {
    caption:
      'origin is who made the change: an origin() the app passed, the labelled reaction that wrote, a library of its own (sync), or here the component whose element made the call.',
  },
  {
    caption:
      'action is what the library says caused it, where it names one: a Redux action, a MobX action with its arguments, an XState event, or here the two actions React applied in one render.',
  },
  {
    caption:
      'changes is every path that holds another value, with before and after. A side that is missing did not exist: two items were added, so there is no before.',
  },
  {
    caption:
      'id and msSinceSessionStart place it. get_event takes the id for more, and the ids count up, so a gap is an event that never arrived.',
  },
];
</script>

<template>
  <StepFrame title="one event, field by field" :steps="steps" :interval="3600" v-slot="{ step }">
    <div class="rs-anatomy" role="img" aria-label="An event as the server returns it, with the field this step is about lit">
      <code>
        <span
          v-for="(line, index) in EVENT_LINES"
          :key="index"
          class="rs-anatomy-line"
          :class="{
            'is-lit': line.field === FIELD_OF_STEP[step],
            'is-quiet': line.field !== '' && line.field !== FIELD_OF_STEP[step],
          }"
          >{{ line.text }}</span
        >
      </code>
    </div>
  </StepFrame>
</template>

<style scoped>
.rs-anatomy {
  margin: 0 auto;
  max-width: 600px;
  padding: 12px 0;
  overflow-x: auto;
  border: 1px solid var(--rs-panel-border);
  border-radius: 10px;
  background: var(--rs-panel);
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  line-height: 21px;
}

.rs-anatomy code {
  display: block;
  min-width: max-content;
  padding: 0;
  background: none;
  font: inherit;
  color: var(--rs-panel-text);
}

.rs-anatomy-line {
  display: block;
  padding: 0 18px 0 16px;
  border-left: 2px solid transparent;
  white-space: pre;
  transition:
    color 0.35s ease,
    background-color 0.35s ease,
    border-color 0.35s ease,
    opacity 0.35s ease;
}

.rs-anatomy-line.is-quiet {
  opacity: 0.45;
}

.rs-anatomy-line.is-lit {
  border-left-color: var(--rs-orange);
  background: rgba(246, 130, 31, 0.14);
  color: var(--rs-panel-bright);
}

@media (prefers-reduced-motion: reduce) {
  .rs-anatomy-line {
    transition: none;
  }
}
</style>
