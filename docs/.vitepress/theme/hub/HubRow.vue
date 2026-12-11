<script setup lang="ts">
/**
 * One event in a list, as `list_events` shows it, on one row: its type, its action and what
 * it changed, with the marks a page needs (`muted` for an event an option leaves out, `flag`
 * for `changedInPlace`, `ended` or `error`). `origin` is where the change came from, as the
 * event's `origin` says (`persist`, `reset`, `AddButton`), drawn before the action as the live
 * stage draws it. Inside `<HubCompare>`, or on its own in a
 * `<HubRows>` list.
 *
 *     <HubRow type="redux/Shop" action="api/executeQuery/pending" changes="Shop.api.queries" muted />
 */
import { drawsAbsentAction, splitType } from './eventText';

const props = defineProps<{
  type: string;
  /** The event's `origin`: where the change came from, as the library names it. */
  origin?: string;
  /** The action's `type`, or the action in a line. */
  action?: string;
  /** What it changed, as paths or `path before → after`. */
  changes?: string;
  /** `changedInPlace`, `ended`, or an error's text for `error`. */
  flag?: string;
  error?: string;
  /** Left out: drawn struck through. */
  muted?: boolean;
  /** A word on the right: `left out`, `no action`, `new`. */
  note?: string;
  /**
   * Whether an absent action is drawn, as `action none`. By default it is for a library whose
   * adapter names actions (Redux, Zustand, MobX, XState, TanStack Query, a reducer hook), where a
   * change no action made is worth seeing, and not for one that names none or few (Valtio,
   * Jotai, Legend-State, Recoil, `useState`): `drawsAbsentAction()` in `eventText.ts`. Give it to
   * say otherwise for one row: `empty-action="shown"` or `"hidden"`. (A word, not a boolean:
   * an absent boolean prop is `false` to Vue, never "not said".)
   */
  emptyAction?: 'shown' | 'hidden';
}>();

const parts = splitType(props.type);
const showsAbsentAction =
  props.emptyAction === undefined ? drawsAbsentAction(props.type) : props.emptyAction === 'shown';
</script>

<template>
  <li class="rs-hub-row" :class="{ 'is-muted': muted, 'has-error': error !== undefined, 'has-flag': flag !== undefined }">
    <span class="rs-hub-row-type"><i>{{ parts.source }}/</i>{{ parts.label }}</span>
    <span v-if="flag" class="rs-hub-row-flag">{{ flag }}</span>
    <span v-if="note" class="rs-hub-row-note">{{ note }}</span>
    <span v-if="origin !== undefined" class="rs-hub-row-field is-origin"><i>origin</i>{{ origin }}</span>
    <span v-if="action !== undefined" class="rs-hub-row-field"><i>action</i>{{ action }}</span>
    <span v-else-if="showsAbsentAction" class="rs-hub-row-field is-none"><i>action</i>none</span>
    <span v-if="error" class="rs-hub-row-field is-error"><i>error</i>{{ error }}</span>
    <span v-if="changes" class="rs-hub-row-field"><i>changes</i>{{ changes }}</span>
  </li>
</template>

<style scoped>
.rs-hub-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
  padding: 8px 11px 9px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 9px;
  background: var(--rs-panel-soft);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--rs-panel-text);
  list-style: none;
}

.rs-hub-row-type {
  font-weight: 500;
  color: var(--rs-panel-bright);
}

.rs-hub-row-type i,
.rs-hub-row-field i {
  font-style: normal;
  font-weight: 400;
  color: var(--rs-panel-label);
}

.rs-hub-row-field {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  gap: 8px;
  width: 100%;
  overflow-wrap: anywhere;
}

.rs-hub-row-field.is-origin {
  color: var(--rs-orange-light);
}

.rs-hub-row-field.is-none {
  color: var(--rs-panel-label);
}

.rs-hub-row-field.is-error {
  color: #f0a08e;
}

.rs-hub-row-flag,
.rs-hub-row-note {
  padding: 0 7px;
  border: 1px solid rgba(246, 130, 31, 0.6);
  border-radius: 999px;
  font-size: 10.5px;
  color: var(--rs-orange-light);
}

.rs-hub-row-note {
  margin-left: auto;
  border-color: var(--rs-panel-border);
  color: var(--rs-panel-label);
}

.rs-hub-row.has-flag {
  border-color: rgba(246, 130, 31, 0.6);
}

.rs-hub-row.has-error {
  border-color: rgba(232, 112, 88, 0.55);
}

/* An event an option leaves out: still there to see, struck from what the agent reads */
.rs-hub-row.is-muted {
  border-style: dashed;
  background: transparent;
  opacity: 0.62;
}

.rs-hub-row.is-muted .rs-hub-row-type,
.rs-hub-row.is-muted .rs-hub-row-field {
  text-decoration: line-through;
  text-decoration-color: rgba(126, 132, 142, 0.8);
}
</style>
