<script setup lang="ts">
/**
 * The eight tools of `npx rocket-state mcp`, read from the server's own list
 * (`TOOL_DEFINITIONS` in `src/mcp/toolDefinitions.ts`): each tool's name and title, whether it
 * only reads, and, for the one picked, the description its client hands the model word for word
 * and every argument its schema takes. Nothing here is written by hand, so the page cannot
 * describe a tool the server does not have.
 *
 * The tools are in the order of the loop: the two calls of every action first.
 */
import { TOOL_DEFINITIONS, type ToolDefinition } from '@rocket-internal/mcp/toolDefinitions';
import { computed, ref } from 'vue';

/** The order a reader meets them in: the loop's two calls, then the rest of the reading, then the two switches. */
const LOOP_ORDER = [
  'status',
  'wait_for_event',
  'get_state',
  'find_in_state',
  'list_events',
  'get_event',
  'start_server',
  'stop_server',
];

/** Where each tool sits in the agent's work, in a few words. */
const ROLE: Record<string, string> = {
  status: 'Before acting: a cursor that marks now',
  wait_for_event: 'After acting: what it did',
  get_state: 'What every label holds now',
  find_in_state: 'Where a key or a value is',
  list_events: 'Everything after a cursor, page by page',
  get_event: 'One event, in full',
  start_server: 'Listen again, or on another port',
  stop_server: 'Stop listening and free the port',
};

interface ArgumentRow {
  name: string;
  type: string;
  isRequired: boolean;
  description: string;
}

interface SchemaProperty {
  type?: string;
  enum?: unknown[];
  anyOf?: SchemaProperty[];
  items?: SchemaProperty;
  description?: string;
}

const tools: ToolDefinition[] = LOOP_ORDER.map((name) =>
  TOOL_DEFINITIONS.find((tool) => tool.name === name),
).filter((tool): tool is ToolDefinition => tool !== undefined);

const pickedName = ref('status');
const picked = computed(() => tools.find((tool) => tool.name === pickedName.value) ?? tools[0]);

/** A schema in a few characters: `string`, `"paths" | "changes"`, `string or a list`. */
function typeOf(property: SchemaProperty): string {
  if (property.enum !== undefined) {
    return property.enum.map((value) => JSON.stringify(value)).join(' | ');
  }
  if (property.anyOf !== undefined) {
    return `${typeOf(property.anyOf[0])}, or a list`;
  }
  if (property.type === 'array') {
    return `list of ${property.items === undefined ? 'values' : typeOf(property.items)}`;
  }
  return property.type ?? 'value';
}

const argumentRows = computed<ArgumentRow[]>(() => {
  const schema = picked.value.inputSchema;
  return Object.entries(schema.properties).map(([name, property]) => {
    const described = property as SchemaProperty;
    return {
      name,
      type: typeOf(described),
      isRequired: schema.required.includes(name),
      description: described.description ?? '',
    };
  });
});

function onlyReads(tool: ToolDefinition): boolean {
  return tool.annotations.readOnlyHint === true;
}

/** Arrow keys move along the deck, as in any list of tabs. */
function moveFocus(event: KeyboardEvent, index: number): void {
  const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
  const next = (index + step + tools.length) % tools.length;
  pickedName.value = tools[next].name;
  const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll('button');
  (buttons?.[next] as HTMLElement | undefined)?.focus();
}
</script>

<template>
  <div class="rs-tools vp-raw">
    <div class="rs-tools-deck" role="tablist" aria-label="The tools of the server">
      <button
        v-for="(tool, index) in tools"
        :id="`rs-tool-${tool.name}`"
        :key="tool.name"
        type="button"
        role="tab"
        class="rs-tool"
        :class="{ 'is-picked': tool.name === pickedName, 'is-switch': !onlyReads(tool) }"
        :aria-selected="tool.name === pickedName"
        aria-controls="rs-tool-panel"
        :tabindex="tool.name === pickedName ? 0 : -1"
        @click="pickedName = tool.name"
        @keydown.right.prevent="moveFocus($event, index)"
        @keydown.down.prevent="moveFocus($event, index)"
        @keydown.left.prevent="moveFocus($event, index)"
        @keydown.up.prevent="moveFocus($event, index)"
      >
        <span class="rs-tool-name">{{ tool.name }}</span>
        <span class="rs-tool-role">{{ ROLE[tool.name] }}</span>
        <span class="rs-tool-kind">{{ onlyReads(tool) ? 'reads' : 'server only' }}</span>
      </button>
    </div>

    <div id="rs-tool-panel" class="rs-tool-panel" role="tabpanel" :aria-labelledby="`rs-tool-${pickedName}`">
      <div class="rs-tool-panel-bar">
        <span class="rs-tool-panel-dots" aria-hidden="true"><i /><i /><i /></span>
        <span>{{ picked.name }}</span>
        <span class="rs-tool-panel-title">{{ picked.title }}</span>
      </div>
      <Transition name="rs-tool-swap" mode="out-in">
        <div :key="picked.name" class="rs-tool-panel-body">
          <p class="rs-tool-told-label">What your agent is told</p>
          <p class="rs-tool-told">{{ picked.description }}</p>
          <p class="rs-tool-told-label">What it takes</p>
          <p v-if="argumentRows.length === 0" class="rs-tool-none">Nothing.</p>
          <dl v-else class="rs-tool-args">
            <div v-for="row in argumentRows" :key="row.name">
              <dt>
                <code>{{ row.name }}</code>
                <span class="rs-tool-arg-type">{{ row.type }}</span>
                <span v-if="row.isRequired" class="rs-tool-arg-required">required</span>
              </dt>
              <dd>{{ row.description }}</dd>
            </div>
          </dl>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.rs-tools {
  display: grid;
  grid-template-columns: minmax(0, 15rem) minmax(0, 1fr);
  gap: 14px;
  margin: 28px 0;
}

.rs-tools-deck {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rs-tool {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  min-width: 0;
  gap: 2px 10px;
  padding: 10px 12px;
  border: 1px solid var(--rs-border);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    box-shadow 0.2s ease;
}

.rs-tool:hover {
  border-color: var(--rs-border-strong);
}

.rs-tool:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-tool.is-picked {
  border-color: var(--rs-orange);
  background: var(--rs-orange-soft);
  box-shadow: inset 3px 0 0 var(--rs-orange);
}

.rs-tool-name {
  font-family: var(--rs-font-mono);
  font-size: 13px;
  font-weight: 500;
}

.rs-tool-role {
  grid-column: 1 / -1;
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--rs-text-muted);
}

.rs-tool-kind {
  grid-row: 1;
  grid-column: 2;
  align-self: center;
  font-family: var(--rs-font-mono);
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-tool.is-switch .rs-tool-kind {
  color: var(--rs-accent);
}

/* The picked tool, in the dark panel the home page draws its agent's window in */
.rs-tool-panel {
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--rs-panel-border);
  border-radius: 14px;
  background: var(--rs-panel);
  color: var(--rs-panel-text);
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06),
    0 14px 30px -14px rgba(22, 24, 28, 0.25);
}

.rs-tool-panel-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 38px;
  padding: 0 14px;
  border-bottom: 1px solid var(--rs-panel-border);
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  color: var(--rs-panel-bright);
}

.rs-tool-panel-dots {
  display: inline-flex;
  gap: 5px;
}

.rs-tool-panel-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #33363d;
}

.rs-tool-panel-title {
  margin-left: auto;
  font-size: 10.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--rs-panel-label);
}

.rs-tool-panel-body {
  padding: 16px 18px 18px;
}

.rs-tool-told-label {
  margin: 0 0 6px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--rs-panel-accent);
}

.rs-tool-told {
  margin: 0 0 16px;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--rs-panel-bright);
}

.rs-tool-none {
  margin: 0;
  font-size: 13.5px;
  color: var(--rs-panel-label);
}

.rs-tool-args {
  display: grid;
  gap: 10px;
  margin: 0;
}

.rs-tool-args div {
  padding-top: 10px;
  border-top: 1px solid var(--rs-panel-border);
}

.rs-tool-args dt {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
}

.rs-tool-args code {
  padding: 0;
  background: none;
  font-family: var(--rs-font-mono);
  font-size: 13px;
  color: var(--rs-orange-light);
}

.rs-tool-arg-type {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-panel-label);
}

.rs-tool-arg-required {
  font-family: var(--rs-font-mono);
  font-size: 9.5px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--rs-panel-accent);
}

.rs-tool-args dd {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--rs-panel-text);
}

.rs-tool-swap-enter-active,
.rs-tool-swap-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-tool-swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.rs-tool-swap-leave-to {
  opacity: 0;
}

@media (max-width: 760px) {
  .rs-tools {
    grid-template-columns: minmax(0, 1fr);
  }

  .rs-tools-deck {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  /* Half a phone's width: the kind goes under the name, which keeps its line */
  .rs-tool {
    grid-template-columns: minmax(0, 1fr);
  }

  .rs-tool-kind {
    grid-row: auto;
    grid-column: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-tool,
  .rs-tool-swap-enter-active,
  .rs-tool-swap-leave-active {
    transition: none;
  }
}
</style>
