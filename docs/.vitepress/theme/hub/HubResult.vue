<script setup lang="ts">
/**
 * What a tool returned, drawn field by field: the result in the session's dark panel, and
 * beside each field that a page explains, a note on a leader line. For an event, the fields
 * are `type`, `action`, `changes` and the rest; for `get_state`, the labels and their state.
 *
 *     <HubResult tool="wait_for_event" call='since: "…", detail: "changes"' :result="…" open="events.0">
 *       <template #action>The action as it was dispatched.</template>
 *     </HubResult>
 *
 * `result` is the tool's result as JSON text, copied from a real call: the page never makes a
 * field up. `open` is the path (`events.0`, `state`) of the object whose fields are drawn one
 * by one; without it, the result's own fields are. A field with a slot of its name gets the
 * slot as its note (a character a slot's name cannot hold, a space or a dot, is written `-`:
 * the label `Shop selectors` is `#Shop-selectors`); the others are drawn with no note. On a narrow page the note sits under
 * its field.
 */
import { computed, ref, useSlots } from 'vue';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{
  /** The tool called: `wait_for_event`, `get_state`, `get_event`, `status`. */
  tool: string;
  /** Its arguments, as they would be written in the call. */
  call?: string;
  /** The result, as JSON text. */
  result: string;
  /** The path of the object to draw field by field: `events.0`, `state`. */
  open?: string;
  /** A caption under the drawing. */
  caption?: string;
}>();

const slots = useSlots();
const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useHubReveal(`result-${props.tool}-${props.open ?? ''}`, root);

function readPath(value: unknown, path: string | undefined): unknown {
  if (path === undefined || path === '') {
    return value;
  }
  return path
    .split('.')
    .reduce<unknown>((inside, step) => (inside as Record<string, unknown> | undefined)?.[step], value);
}

const parsed = computed<unknown>(() => JSON.parse(props.result));

/** The slot of a field: its name, with what a slot's name cannot hold written `-`. */
function slotNameOf(name: string): string {
  return name.replace(/[^\w$-]/g, '-');
}

interface FieldRow {
  name: string;
  slotName: string;
  /** The field written as JSON, indented as a field of its object. */
  text: string;
  hasNote: boolean;
}

/** `  "name": value,` lines, the value written as JSON with its own indentation. */
function writeField(name: string, value: unknown, isLast: boolean): string {
  const valueText = JSON.stringify(value, null, 2).replace(/\n/g, '\n  ');
  return `  ${JSON.stringify(name)}: ${valueText}${isLast ? '' : ','}`;
}

const opened = computed(() => readPath(parsed.value, props.open) as Record<string, unknown>);

const rows = computed<FieldRow[]>(() => {
  const entries = Object.entries(opened.value ?? {});
  return entries.map(([name, value], index) => ({
    name,
    text: writeField(name, value, index === entries.length - 1),
    slotName: slotNameOf(name),
    hasNote: slots[slotNameOf(name)] !== undefined,
  }));
});

/**
 * What surrounds the opened object, so that nothing of the result is hidden: the path down to
 * it (`{ "events": [{`), and after it the items and fields beside it, each on one line.
 */
const frame = computed(() => {
  if (props.open === undefined || props.open === '') {
    return { before: '{', after: '}' };
  }
  let before = '';
  let after = '';
  let inside: unknown = parsed.value;
  // From the outside in: each container opens before the step taken into it, and closes after
  // what follows that step, inside the closings of the containers around it
  for (const step of props.open.split('.')) {
    if (Array.isArray(inside)) {
      const position = Number(step);
      const earlier = inside.slice(0, position).map((item) => `${JSON.stringify(item)}, `);
      const later = inside.slice(position + 1).map((item) => `, ${JSON.stringify(item)}`);
      before += `[${earlier.join('')}`;
      after = `${later.join('')}]${after}`;
    } else {
      const fields = Object.entries(inside as Record<string, unknown>);
      const index = fields.findIndex(([name]) => name === step);
      const write = ([name, value]: [string, unknown]) => `${JSON.stringify(name)}: ${JSON.stringify(value)}`;
      const earlier = fields.slice(0, index).map((field) => `${write(field)}, `);
      const later = fields.slice(index + 1).map((field) => `, ${write(field)}`);
      before += `{ ${earlier.join('')}${JSON.stringify(step)}: `;
      after = `${later.join('')} }${after}`;
    }
    inside = (inside as Record<string, unknown>)[step];
  }
  return { before: `${before}{`, after: `}${after}` };
});
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-hub-result rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-hub-result-grid">
      <div class="rs-hub-result-call rs-rise">
        <span class="rs-hub-result-server"><i />rocket-state</span>
        <b>{{ tool }}</b>
        <span v-if="call">{{ call }}</span>
      </div>
      <span class="rs-hub-result-gutter" aria-hidden="true" />
      <pre class="rs-hub-result-frame rs-rise">{{ frame.before }}</pre>
      <span class="rs-hub-result-gutter" aria-hidden="true" />
      <template v-for="(row, index) in rows" :key="row.name">
        <pre
          class="rs-hub-result-field rs-rise"
          :class="{ 'has-note': row.hasNote }"
          :style="{ '--rs-rise-order': 1 + index * 0.5 }"
        >{{ row.text }}</pre>
        <div
          class="rs-hub-result-note rs-rise"
          :class="{ 'has-note': row.hasNote }"
          :style="{ '--rs-rise-order': 1.4 + index * 0.5 }"
        >
          <template v-if="row.hasNote">
            <code>{{ row.name }}</code>
            <slot :name="row.slotName" />
          </template>
        </div>
      </template>
      <pre class="rs-hub-result-frame is-last rs-rise" :style="{ '--rs-rise-order': 1 + rows.length * 0.5 }">{{ frame.after }}</pre>
      <span class="rs-hub-result-gutter" aria-hidden="true" />
    </div>
    <figcaption v-if="caption" class="rs-hub-result-caption">{{ caption }}</figcaption>
  </figure>
</template>

<style scoped>
/* (Not a framed picture: the page's figures have a frame and a shadow, this one draws its own) */
.rs-hub-result.rs-visual {
  box-shadow: none;
}

.rs-hub-result {
  margin: 28px 0;
  border: 0;
  background: transparent;
  overflow: visible;
}

/* The result on the left, in one dark panel made of its rows; the notes on the right */
.rs-hub-result-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  column-gap: 26px;
}

.rs-hub-result-call,
.rs-hub-result-frame,
.rs-hub-result-field {
  margin: 0;
  padding: 0 16px;
  background: var(--rs-panel);
  color: var(--rs-panel-text);
  font-family: var(--rs-font-mono);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.rs-hub-result-call {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  padding-top: 10px;
  padding-bottom: 10px;
  border-radius: 14px 14px 0 0;
  border-bottom: 1px solid var(--rs-panel-border);
  color: var(--rs-panel-label);
}

.rs-hub-result-call b {
  font-weight: 500;
  color: var(--rs-panel-accent);
}

.rs-hub-result-server {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 999px;
  font-size: 10.5px;
  color: var(--rs-panel-bright);
}

.rs-hub-result-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
}

.rs-hub-result-frame {
  padding-top: 10px;
  color: var(--rs-panel-label);
}

.rs-hub-result-frame.is-last {
  padding-top: 0;
  padding-bottom: 12px;
  border-radius: 0 0 14px 14px;
}

.rs-hub-result-field {
  padding-top: 3px;
  padding-bottom: 3px;
  border-left: 2px solid transparent;
  transition: background-color 0.2s ease;
}

.rs-hub-result-field.has-note {
  border-left-color: var(--rs-orange);
  color: var(--rs-panel-bright);
}

.rs-hub-result-gutter {
  display: block;
}

/* A note sits level with its field, on a leader line that runs back to it */
.rs-hub-result-note {
  position: relative;
  align-self: start;
  padding: 4px 0 10px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--rs-text-muted);
}

.rs-hub-result-note.has-note::before {
  content: '';
  position: absolute;
  top: 14px;
  left: -26px;
  width: 20px;
  border-top: 1px dashed var(--rs-orange);
}

.rs-hub-result-note.has-note::after {
  content: '';
  position: absolute;
  top: 11px;
  left: -8px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--rs-orange);
}

.rs-hub-result-note code {
  display: inline-block;
  margin-right: 6px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--rs-orange-soft);
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-orange-deep);
}

.rs-hub-result-note :deep(a) {
  color: var(--rs-text);
  text-decoration: underline;
  text-decoration-color: var(--rs-orange);
  text-underline-offset: 3px;
}

.rs-hub-result-note :deep(p) {
  display: inline;
  margin: 0;
}

.rs-hub-result-note :deep(code:not(:first-child)) {
  background: var(--rs-paper-tint);
  color: var(--rs-text);
}

.rs-hub-result-caption {
  margin-top: 12px;
  font-size: 12.5px;
  color: var(--rs-text-faint);
}

@media (max-width: 720px) {
  .rs-hub-result-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .rs-hub-result-gutter,
  .rs-hub-result-note:not(.has-note) {
    display: none;
  }

  /* The note follows its field, inside the panel's width, on paper */
  .rs-hub-result-note.has-note {
    margin: 0 0 0 16px;
    padding: 8px 12px 10px;
    border-left: 2px solid var(--rs-orange);
    background: var(--rs-paper-tint);
  }

  .rs-hub-result-note.has-note::before,
  .rs-hub-result-note.has-note::after {
    display: none;
  }
}
</style>
