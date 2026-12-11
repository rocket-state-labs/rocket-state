<script setup lang="ts">
/**
 * A library's live stage: the real library, its real adapter and a real session, running in
 * the page, in a worker of their own (`stage/runStage.ts`). Above, the app: what it shows
 * and the buttons that act on its store. Below, the session: every event as an agent reads
 * it (`list_events` with `detail: "changes"`), and, for the one picked, the event exactly as
 * the app sent it. Between them, each request travels down the wire as it leaves.
 *
 * Nothing on it is scripted: a button runs the library's own code, and the page draws what
 * came back. A library's stage is made with `defineLiveStage()` and registered by name. A
 * library that draws something of its own from the session (XState's machine) puts
 * `<HubLiveStage>` in a component of its own, its drawing in the `drawing` slot, which stands
 * at the top of the stage's frame, and hears every message with `@message`.
 *
 * A library that needs a page to run in (React's own hooks, Recoil) runs in a frame instead
 * (`stage/runFrameStage.ts`, `defineFrameStage()`): the same messages, the same reader, and the
 * frame, which shows what its app renders, stands where the buttons do. The page copies its own
 * styles into the frame, and its dark or light, so that the app looks part of the stage.
 *
 * The worker or the frame starts when the stage first comes near the screen, and ends with the
 * page. A reader who asked for less motion gets the same stage without its lights.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import LibraryLogo from '../components/LibraryLogo.vue';
import { libraryOf } from '../libraries/libraries';
import {
  describeChange,
  describeEventInWords,
  inlineValue,
  originOf,
  splitType,
  type EventChange,
} from './eventText';
import type { WireEvent } from '../../../../src/mcp/wire';
import { writeFramePage } from './stage/frameStyles';
import type {
  StageCommand,
  StageControl,
  StageMessage,
  StageRequest,
  StageViewRow,
} from './stage/stageProtocol';
import { useHubReveal } from './useHubReveal';

const props = defineProps<{
  /** The id in `LIBRARIES`: its logo and name. */
  library: string;
  /** What runs on the stage, in a few words: `a Redux Toolkit store`. */
  storeKind: string;
  /** The label the store is reported under. */
  label?: string;
  /** For a stage that reports under several labels (an atom each, a hook each): all of them. */
  labels?: readonly string[];
  /** Starts the library's worker (a `new Worker(new URL(...))` of its own module). */
  createWorker?: () => Worker;
  /**
   * Loads the address of the worker's script, bundled as a developer runs it
   * (`() => import('./<id>Stage.worker.ts?stage')`, `hub/stage/stageFrames.ts`): in place of
   * `createWorker`.
   */
  workerModule?: () => Promise<{ default: string }>;
  /** For a stage run in a frame: the address of the frame's module, as the bundler built it. */
  frameModule?: string;
}>();

const emit = defineEmits<{
  /**
   * Every message of the stage, as the page receives it: a library's own drawing above the stage
   * (the `drawing` slot) is made from what the reader holds, as the stage is (`@message`).
   */
  message: [message: StageMessage];
}>();

const site = libraryOf(props.library);
/** The labels the header names: the one, or the several. */
const headerLabels = computed(() => props.labels ?? (props.label === undefined ? [] : [props.label]));

/** What comes before the label at `index` in the header's list: nothing, a comma, or `and`. */
function separatorBefore(index: number): string {
  if (index === 0) {
    return '';
  }
  return index === headerLabels.value.length - 1 ? ' and ' : ', ';
}

/** How many events of the session the list shows, the newest last. */
const SHOWN_EVENT_COUNT = 6;
/** How many sent events the stage keeps, to show the one picked as it was sent. */
const KEPT_SENT_EVENTS = 100;

const root = ref<HTMLElement>();
const list = ref<HTMLElement>();
const frameHost = ref<HTMLElement>();
/** The height of what the frame's app renders, as the frame tells it. */
const frameHeight = ref(0);
const isMounted = ref(false);
const { isRevealed, wasSeenBefore } = useHubReveal('live-stage', root);

const isReady = ref(false);
const hasFailed = ref(false);
const sessionName = ref('');
const controls = ref<StageControl[]>([]);
const view = ref<StageViewRow[]>([]);
const events = ref<Array<Record<string, unknown>>>([]);
const lastRequest = ref<StageRequest>();
const requestCount = ref(0);
const sentEventCount = ref(0);
const sentCharacters = ref(0);
const threw = ref<{ controlId: string; message: string }>();
const pickedId = ref<number>();
const tab = ref<'read' | 'sent'>('read');
/** Every event as it was sent, by the id the server gave it. */
const sentById = new Map<number, WireEvent>();

const shownEvents = computed(() => events.value.slice(-SHOWN_EVENT_COUNT));
const hiddenEventCount = computed(() => Math.max(0, events.value.length - SHOWN_EVENT_COUNT));
const pickedEvent = computed(() => {
  const id = pickedId.value ?? (events.value[events.value.length - 1]?.id as number | undefined);
  return id === undefined ? undefined : { id, sent: sentById.get(id) };
});
/** The newest event, in a sentence, for a screen reader. */
const announcement = computed(() => {
  const newest = events.value[events.value.length - 1];
  return newest === undefined ? '' : describeEventInWords(newest);
});

/** How the page talks to the stage, wherever it runs. */
interface StageConnection {
  post(command: StageCommand): void;
  end(): void;
}

let connection: StageConnection | undefined;

function receive(message: StageMessage): void {
  emit('message', message);
  if (message.kind === 'ready') {
    isReady.value = true;
    controls.value = message.controls;
    view.value = message.view;
    sessionName.value = message.sessionName;
    return;
  }
  if (message.kind === 'view') {
    view.value = message.view;
    return;
  }
  if (message.kind === 'request') {
    const { request } = message;
    lastRequest.value = request;
    requestCount.value = request.number;
    sentEventCount.value += request.events.length;
    sentCharacters.value += request.characters;
    request.events.forEach((event, index) => sentById.set(request.firstId + index, event));
    for (const id of sentById.keys()) {
      if (sentById.size <= KEPT_SENT_EVENTS) {
        break;
      }
      sentById.delete(id);
    }
    return;
  }
  if (message.kind === 'size') {
    frameHeight.value = message.height;
    return;
  }
  if (message.kind === 'read') {
    events.value = message.events;
    void nextTick(() => {
      list.value?.scrollTo({ top: list.value.scrollHeight });
    });
    return;
  }
  threw.value = { controlId: message.controlId, message: message.message };
}

function connectToWorker(createWorker: () => Worker): StageConnection {
  const worker = createWorker();
  worker.addEventListener('message', (event: MessageEvent<StageMessage>) => receive(event.data));
  worker.addEventListener('error', () => {
    hasFailed.value = true;
  });
  return {
    post: (command) => worker.postMessage(command),
    end: () => worker.terminate(),
  };
}

/** The markup of the page's stylesheets: the frame gets the site's fonts and colours. */
function readPageStyles(): string {
  return Array.from(document.head.querySelectorAll('link[rel~="stylesheet"], style'))
    .map((element) => element.outerHTML)
    .join('');
}

function connectToFrame(moduleAddress: string, host: HTMLElement): StageConnection {
  const frame = document.createElement('iframe');
  frame.className = 'rs-hub-stage-frame';
  frame.title = `The ${site.name} app of this stage`;
  // The bundler serves the module as a module in development, and says so in its address
  // (`?worker_file&type=module`); a build makes it one classic script (Vite's `worker.format`,
  // `iife` unless the site's configuration says otherwise)
  const isModule = new URL(moduleAddress, window.location.href).searchParams.get('type') === 'module';
  const isDark = (): boolean => document.documentElement.classList.contains('dark');
  frame.srcdoc = writeFramePage(moduleAddress, isModule, readPageStyles(), isDark() ? 'dark' : '');
  host.append(frame);

  const onMessage = (event: MessageEvent<StageMessage>): void => {
    // (Only the frame's own window speaks for the stage)
    if (event.source === frame.contentWindow && event.origin === window.origin) {
      receive(event.data);
    }
  };
  window.addEventListener('message', onMessage);
  // The site's dark or light, as the visitor switches it
  const themeWatcher = new MutationObserver(() => {
    frame.contentDocument?.documentElement.classList.toggle('dark', isDark());
  });
  themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  return {
    post: (command) => frame.contentWindow?.postMessage(command, window.origin),
    end() {
      window.removeEventListener('message', onMessage);
      themeWatcher.disconnect();
      frame.remove();
    },
  };
}

let isUnmounted = false;

/** A worker whose script is the stage's own bundle: its address is loaded first. */
async function connectToBundledWorker(workerModule: () => Promise<{ default: string }>): Promise<void> {
  const { default: address } = await workerModule();
  if (!isUnmounted) {
    connection = connectToWorker(() => new Worker(address, { name: `${site.name} live stage` }));
  }
}

function start(): void {
  try {
    if (props.frameModule !== undefined && frameHost.value !== undefined) {
      connection = connectToFrame(props.frameModule, frameHost.value);
    } else if (props.workerModule !== undefined && typeof Worker !== 'undefined') {
      // (Marked as started at once, so that it is not started twice while the address loads)
      connection = { post() {}, end() {} };
      connectToBundledWorker(props.workerModule).catch(() => {
        hasFailed.value = true;
      });
    } else if (props.createWorker !== undefined && typeof Worker !== 'undefined') {
      connection = connectToWorker(props.createWorker);
    }
  } catch {
    hasFailed.value = true;
  }
}

function act(control: StageControl): void {
  threw.value = undefined;
  pickedId.value = undefined;
  connection?.post({ kind: 'act', controlId: control.id });
}

function restart(): void {
  threw.value = undefined;
  pickedId.value = undefined;
  events.value = [];
  lastRequest.value = undefined;
  requestCount.value = 0;
  sentEventCount.value = 0;
  sentCharacters.value = 0;
  sentById.clear();
  connection?.post({ kind: 'restart' });
}

function pick(id: unknown): void {
  if (typeof id === 'number') {
    pickedId.value = id;
    tab.value = 'sent';
  }
}

// The library loads, and the session starts, once the stage is on its way onto the screen
watch([isRevealed, isMounted], ([revealed, mounted]) => {
  if (revealed && mounted && connection === undefined) {
    start();
  }
});

onMounted(() => {
  isMounted.value = true;
});

onBeforeUnmount(() => {
  isUnmounted = true;
  connection?.end();
});

function changesOf(event: Record<string, unknown>) {
  return ((event.changes as EventChange[] | undefined) ?? []).map(describeChange);
}

function labelOf(control: StageControl): string {
  return threw.value?.controlId === control.id ? `${control.label}: it threw` : control.label;
}
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-bay rs-hub-stage rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore, 'is-ready': isReady }"
  >
    <span class="visually-hidden" aria-live="polite">{{ announcement }}</span>

    <!-- A drawing of the library's own, made from the same messages (`@message`) -->
    <div v-if="$slots.drawing" class="rs-hub-stage-drawing"><slot name="drawing" /></div>

    <!-- The app, running the library in this page -->
    <section class="rs-hub-stage-app rs-rise" aria-label="The app on the stage">
      <header class="rs-hub-stage-bar">
        <span class="rs-hub-stage-dots" aria-hidden="true"><i /><i /><i /></span>
        <span class="rs-hub-stage-who">
          <LibraryLogo :id="site.logo" />
          <b>{{ sessionName || 'Starting' }}</b>
          <span>
            {{ storeKind }}{{ headerLabels.length > 0 ? ', labelled ' : '' }}
            <template v-for="(name, index) in headerLabels" :key="name"
              >{{ separatorBefore(index) }}<code>{{ name }}</code></template
            >
          </span>
        </span>
        <span class="rs-hub-stage-live" :class="{ 'is-on': isReady }"><i />{{ isReady ? 'live' : 'loading' }}</span>
      </header>

      <div class="rs-hub-stage-body">
        <dl class="rs-hub-stage-view">
          <div v-for="row in view" :key="row.name">
            <dt>{{ row.name }}</dt>
            <dd :key="row.value">{{ row.value }}</dd>
          </div>
          <div v-if="!isReady" class="is-placeholder">
            <dt>{{ site.name }}</dt>
            <dd>{{ hasFailed ? 'could not start in this browser' : 'loading in the page' }}</dd>
          </div>
        </dl>
        <div class="rs-hub-stage-controls">
          <div
            v-if="frameModule !== undefined"
            ref="frameHost"
            class="rs-hub-stage-frame-host"
            :class="{ 'is-shown': frameHeight > 0 }"
            :style="{ height: `${frameHeight}px` }"
          />
          <button
            v-for="control in controls"
            :key="control.id"
            type="button"
            class="rs-hub-stage-control"
            :class="{ 'is-throws': control.tone === 'throws', 'has-thrown': threw?.controlId === control.id }"
            @click="act(control)"
          >
            <b>{{ labelOf(control) }}</b>
            <span>{{ control.note }}</span>
          </button>
        </div>
      </div>
      <p v-if="threw" class="rs-hub-stage-threw" role="status">
        <b>The app saw</b> <code>{{ threw.message }}</code>
      </p>
    </section>

    <!-- What leaves the app: one request per turn -->
    <div class="rs-hub-stage-wire rs-rise" aria-hidden="true">
      <svg viewBox="0 0 12 56" preserveAspectRatio="none">
        <path class="rs-hub-stage-line" d="M6 0V56" />
        <path v-if="requestCount > 0" :key="requestCount" class="rs-hub-stage-comet" d="M6 0V56" pathLength="100" />
      </svg>
      <span class="rs-hub-stage-request">
        <code>POST /events</code>
        <template v-if="lastRequest">
          <span :key="requestCount" class="is-counting">#{{ lastRequest.number }}</span>
          <span>{{ lastRequest.events.length }} {{ lastRequest.events.length === 1 ? 'event' : 'events' }}</span>
          <span v-if="lastRequest.carriesState">with the whole state</span>
        </template>
        <span v-else>no request yet</span>
      </span>
    </div>

    <!-- The session, as an agent reads it -->
    <section class="rs-hub-stage-session rs-rise" aria-label="The session">
      <header class="rs-hub-stage-session-bar">
        <span class="rs-hub-stage-server"><i />rocket-state mcp</span>
        <span class="rs-hub-stage-tabs" role="tablist" aria-label="What to show">
          <button type="button" role="tab" :aria-selected="tab === 'read'" @click="tab = 'read'">
            What the agent reads
          </button>
          <button type="button" role="tab" :aria-selected="tab === 'sent'" @click="tab = 'sent'">
            What the app sent
          </button>
        </span>
      </header>

      <div v-show="tab === 'read'" ref="list" class="rs-hub-stage-events" role="tabpanel">
        <p class="rs-hub-stage-call">
          <span>list_events</span> <i>detail: "changes"</i>
          <em v-if="hiddenEventCount > 0">{{ hiddenEventCount }} earlier not shown</em>
        </p>
        <TransitionGroup name="rs-hub-stage-arrive" tag="ol">
          <li
            v-for="event in shownEvents"
            :key="String(event.id)"
            class="rs-hub-stage-event"
            :class="{ 'has-error': event.error !== undefined, 'is-in-place': event.changedInPlace === true, 'is-picked': pickedEvent?.id === event.id }"
          >
            <button type="button" class="rs-hub-stage-event-head" :title="`Show event ${event.id} as the app sent it`" @click="pick(event.id)">
              <span class="rs-hub-stage-id">#{{ event.id }}</span>
              <span class="rs-hub-stage-type">
                <i>{{ splitType(String(event.type)).source }}/</i>{{ splitType(String(event.type)).label }}
              </span>
              <span v-if="event.changedInPlace === true" class="rs-hub-stage-flag is-in-place">changedInPlace</span>
              <span v-if="event.ended === true" class="rs-hub-stage-flag">ended</span>
            </button>
            <dl class="rs-hub-stage-fields">
              <div v-if="originOf(event) !== undefined" class="is-origin">
                <dt>origin</dt>
                <dd>{{ originOf(event) }}</dd>
              </div>
              <div v-if="event.action !== undefined">
                <dt>action</dt>
                <dd>{{ inlineValue(event.action, 200) }}</dd>
              </div>
              <div v-if="event.error !== undefined" class="is-error">
                <dt>error</dt>
                <dd>{{ event.error }}</dd>
              </div>
              <div v-if="changesOf(event).length > 0">
                <dt>changes</dt>
                <dd>
                  <span v-for="change in changesOf(event)" :key="change.path" class="rs-hub-stage-change">
                    <span class="rs-hub-stage-path">{{ change.path }}</span>
                    <span v-if="change.before !== undefined" class="rs-hub-stage-before">{{ change.before }}</span>
                    <span class="rs-hub-stage-arrow">→</span>
                    <span v-if="change.after !== undefined" class="rs-hub-stage-after">{{ change.after }}</span>
                    <span v-else class="rs-hub-stage-before">removed</span>
                  </span>
                </dd>
              </div>
              <div v-else-if="event.error === undefined && event.ended !== true">
                <dt>changes</dt>
                <dd class="is-quiet">none: the state is as it was</dd>
              </div>
            </dl>
          </li>
        </TransitionGroup>
        <p v-if="isReady && events.length === 0" class="rs-hub-stage-empty">Waiting for the session's first request</p>
      </div>

      <div v-show="tab === 'sent'" class="rs-hub-stage-sent" role="tabpanel">
        <p class="rs-hub-stage-call">
          <span>event #{{ pickedEvent?.id ?? '' }}</span> <i>as the app wrote it, before the server read it</i>
        </p>
        <pre v-if="pickedEvent?.sent">{{ JSON.stringify(pickedEvent.sent, null, 2) }}</pre>
        <p v-else class="rs-hub-stage-empty">Pick an event to see it as it was sent</p>
      </div>
    </section>

    <figcaption class="rs-hub-stage-foot rs-rise">
      <span>
        <b>{{ site.name }}, its adapter and a session, running in this page.</b>
        {{ requestCount }} {{ requestCount === 1 ? 'request' : 'requests' }}, {{ sentEventCount }}
        {{ sentEventCount === 1 ? 'event' : 'events' }}, {{ sentCharacters.toLocaleString('en-US') }} characters
        sent. Nothing leaves your browser.
      </span>
      <button type="button" class="rs-hub-stage-restart" :disabled="!isReady" @click="restart">Start again</button>
    </figcaption>
  </figure>
</template>

<style scoped>
/* (Not a framed picture: the page's figures have a frame and a shadow, this one draws its own) */
.rs-hub-stage.rs-visual {
  box-shadow: none;
}

.rs-hub-stage {
  --stage-shadow:
    0 1px 2px rgba(22, 24, 28, 0.06), 0 14px 30px -12px rgba(22, 24, 28, 0.22);
  display: flex;
  flex-direction: column;
  margin: 28px 0;
}

.dark .rs-hub-stage {
  --stage-shadow: 0 0 0 1px rgba(255, 255, 255, 0.03), 0 18px 40px -14px rgba(0, 0, 0, 0.7);
}

/* ------------------------------------------------------------------- the app */

.rs-hub-stage-app {
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  background: var(--rs-paper);
  box-shadow: var(--stage-shadow);
  overflow: hidden;
}

.rs-hub-stage-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 40px;
  padding: 0 14px;
  border-bottom: 1px solid var(--rs-border);
  font-size: 12.5px;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.rs-hub-stage-dots {
  display: inline-flex;
  gap: 5px;
}

.rs-hub-stage-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--rs-border-strong);
}

.rs-hub-stage-who {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.rs-hub-stage-who b {
  font-family: var(--rs-font-display);
  font-size: 13.5px;
  font-weight: 600;
  color: var(--rs-text);
}

.rs-hub-stage-who > span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-hub-stage-who code {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  color: var(--rs-text-muted);
}

.rs-hub-stage-who .rs-library-logo {
  flex: none;
  margin: 0;
}

.rs-hub-stage-live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.rs-hub-stage-live i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-text-ghost);
  transition: background-color 0.4s ease;
}

.rs-hub-stage-live.is-on {
  color: var(--rs-green-deep);
}

.rs-hub-stage-live.is-on i {
  background: var(--rs-green);
  box-shadow: 0 0 0 3px var(--rs-green-soft);
}

.rs-hub-stage-body {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 18px;
  padding: 16px;
}

.rs-hub-stage-view {
  display: flex;
  flex-direction: column;
  margin: 0;
  border: 1px solid var(--rs-border);
  border-radius: 10px;
  overflow: hidden;
}

.rs-hub-stage-view > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 9px 12px;
  border-top: 1px solid var(--rs-border);
}

.rs-hub-stage-view > div:first-child {
  border-top: 0;
}

.rs-hub-stage-view dt {
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--rs-text-ghost);
}

.rs-hub-stage-view dd {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--rs-text);
  overflow-wrap: anywhere;
  animation: rs-hub-stage-flash 1.2s ease;
}

.rs-hub-stage-view .is-placeholder dd {
  color: var(--rs-text-faint);
  font-weight: 400;
  animation: none;
}

/* A value that changed arrives lit, and settles */
@keyframes rs-hub-stage-flash {
  0%,
  30% {
    color: var(--rs-orange-deep);
  }
}

.rs-hub-stage-controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  align-content: start;
}

.rs-hub-stage-frame-host {
  grid-column: 1 / -1;
  min-height: 0;
  opacity: 0;
  transition: opacity 0.4s ease;
}

/* (Shown once its app has rendered: before that it has no height, and the page's styles) */
.rs-hub-stage-frame-host.is-shown {
  opacity: 1;
}

.rs-hub-stage-frame-host :deep(.rs-hub-stage-frame) {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
  color-scheme: normal;
}

.rs-hub-stage-control {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 10px;
  background: var(--rs-paper);
  color: var(--rs-text);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease,
    transform 0.12s ease;
}

.rs-hub-stage-control b {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.25;
}

.rs-hub-stage-control span {
  max-width: 100%;
  font-family: var(--rs-font-mono);
  font-size: 10.5px;
  line-height: 1.35;
  color: var(--rs-text-faint);
  overflow-wrap: anywhere;
}

.rs-hub-stage-control:hover {
  border-color: var(--rs-orange);
  background: var(--rs-orange-soft);
}

.rs-hub-stage-control:active {
  transform: scale(0.98);
}

.rs-hub-stage-control:focus-visible,
.rs-hub-stage-restart:focus-visible,
.rs-hub-stage-tabs button:focus-visible,
.rs-hub-stage-event-head:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 2px;
}

.rs-hub-stage-control.is-throws {
  border-style: dashed;
}

.rs-hub-stage-control.has-thrown {
  border-color: #d4553b;
}

.rs-hub-stage-threw {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin: 0;
  padding: 9px 16px;
  border-top: 1px solid var(--rs-border);
  background: rgba(212, 85, 59, 0.08);
  font-size: 12.5px;
  color: var(--rs-text-muted);
}

.rs-hub-stage-threw b {
  font-weight: 600;
  color: var(--rs-text);
}

.rs-hub-stage-threw code {
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ the wire */

.rs-hub-stage-wire {
  position: relative;
  display: flex;
  align-items: center;
  height: 56px;
  padding-left: 32px;
}

.rs-hub-stage-wire svg {
  position: absolute;
  left: 26px;
  top: 0;
  width: 12px;
  height: 56px;
  overflow: visible;
}

.rs-hub-stage-line {
  fill: none;
  stroke: var(--rs-text-ghost);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-dasharray: 2 7;
  animation: rs-hub-stage-march 0.9s linear infinite;
}

@keyframes rs-hub-stage-march {
  to {
    stroke-dashoffset: -9;
  }
}

/* A request travelling down the wire: one bright stroke, start to end */
.rs-hub-stage-comet {
  fill: none;
  stroke: var(--rs-orange);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 18 200;
  stroke-dashoffset: 18;
  filter: drop-shadow(0 0 5px rgba(246, 130, 31, 0.7));
  animation: rs-hub-stage-travel 0.7s cubic-bezier(0.45, 0.05, 0.3, 1) both;
}

@keyframes rs-hub-stage-travel {
  0% {
    stroke-dashoffset: 18;
    opacity: 0;
  }
  15%,
  85% {
    opacity: 1;
  }
  100% {
    stroke-dashoffset: -100;
    opacity: 0;
  }
}

.rs-hub-stage-request {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin-left: 18px;
  padding: 4px 11px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 11px;
  color: var(--rs-text-faint);
}

.rs-hub-stage-request code {
  color: var(--rs-text);
}

.rs-hub-stage-request .is-counting {
  display: inline-block;
  color: var(--rs-orange-deep);
  animation: rs-hub-stage-count 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
}

@keyframes rs-hub-stage-count {
  from {
    transform: translateY(-5px);
    opacity: 0;
  }
}

/* --------------------------------------------------------------- the session */

.rs-hub-stage-session {
  border: 1px solid var(--rs-panel-border);
  border-radius: 14px;
  background: var(--rs-panel);
  box-shadow: var(--stage-shadow);
  color: var(--rs-panel-text);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  line-height: 1.55;
  overflow: hidden;
}

.rs-hub-stage-session-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 10px 8px 14px;
  border-bottom: 1px solid var(--rs-panel-border);
}

.rs-hub-stage-server {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--rs-panel-bright);
}

.rs-hub-stage-server i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-green);
  box-shadow: 0 0 0 3px rgba(47, 158, 98, 0.22);
}

.rs-hub-stage-tabs {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 8px;
  background: var(--rs-panel-soft);
}

.rs-hub-stage-tabs button {
  padding: 3px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-family: var(--rs-font-body);
  font-size: 12px;
  color: var(--rs-panel-label);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}

.rs-hub-stage-tabs button[aria-selected='true'] {
  background: var(--rs-panel);
  color: var(--rs-panel-bright);
  box-shadow: 0 0 0 1px var(--rs-panel-border);
}

.rs-hub-stage-events,
.rs-hub-stage-sent {
  height: 330px;
  padding: 10px 14px 14px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--rs-panel-border) transparent;
}

.rs-hub-stage-call {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
  margin: 0 0 8px;
  color: var(--rs-panel-label);
}

.rs-hub-stage-call span {
  color: var(--rs-panel-accent);
}

.rs-hub-stage-call i {
  font-style: normal;
}

.rs-hub-stage-call em {
  margin-left: auto;
  font-style: normal;
}

.rs-hub-stage-events ol {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-hub-stage-event {
  border: 1px solid var(--rs-panel-border);
  border-radius: 9px;
  background: var(--rs-panel-soft);
  overflow: hidden;
  transition: border-color 0.3s ease;
}

.rs-hub-stage-event.is-picked {
  border-color: rgba(227, 168, 87, 0.55);
}

.rs-hub-stage-event.has-error {
  border-color: rgba(232, 112, 88, 0.55);
}

.rs-hub-stage-event.is-in-place {
  border-color: rgba(246, 130, 31, 0.6);
}

.rs-hub-stage-event-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
  width: 100%;
  padding: 6px 10px 4px;
  border: 0;
  background: transparent;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.rs-hub-stage-id {
  color: var(--rs-panel-label);
}

.rs-hub-stage-type {
  color: var(--rs-panel-bright);
  font-weight: 500;
}

.rs-hub-stage-type i {
  font-style: normal;
  color: var(--rs-panel-label);
  font-weight: 400;
}

.rs-hub-stage-flag {
  padding: 0 7px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 999px;
  font-size: 10.5px;
  color: var(--rs-panel-text);
}

.rs-hub-stage-flag.is-in-place {
  border-color: rgba(246, 130, 31, 0.6);
  color: var(--rs-orange-light);
}

.rs-hub-stage-fields {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0 10px 8px;
}

.rs-hub-stage-fields > div {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  gap: 8px;
}

.rs-hub-stage-fields dt {
  color: var(--rs-panel-label);
}

.rs-hub-stage-fields dd {
  display: flex;
  flex-direction: column;
  margin: 0;
  color: var(--rs-panel-text);
  overflow-wrap: anywhere;
}

.rs-hub-stage-fields .is-origin dd {
  color: var(--rs-orange-light);
}

.rs-hub-stage-fields .is-error dd {
  color: #f0a08e;
}

.rs-hub-stage-fields dd.is-quiet {
  color: var(--rs-panel-label);
}

.rs-hub-stage-change {
  display: flex;
  flex-wrap: wrap;
  gap: 0 7px;
}

.rs-hub-stage-path {
  color: var(--rs-panel-bright);
}

.rs-hub-stage-before {
  color: var(--rs-panel-label);
  text-decoration: line-through;
  text-decoration-color: rgba(126, 132, 142, 0.6);
}

.rs-hub-stage-arrow {
  color: var(--rs-panel-label);
}

.rs-hub-stage-after {
  color: var(--rs-orange-light);
}

.rs-hub-stage-empty {
  margin: 0;
  color: var(--rs-panel-label);
}

.rs-hub-stage-sent pre {
  margin: 0;
  font: inherit;
  color: var(--rs-panel-text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* A new event arrives lit, from above */
.rs-hub-stage-arrive-enter-active {
  transition:
    opacity 0.35s ease,
    transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
  animation: rs-hub-stage-lit 1.4s ease;
}

.rs-hub-stage-arrive-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.rs-hub-stage-arrive-leave-active {
  display: none;
}

@keyframes rs-hub-stage-lit {
  0%,
  30% {
    border-color: rgba(246, 130, 31, 0.85);
    box-shadow: 0 0 12px rgba(246, 130, 31, 0.3);
  }
}

/* ------------------------------------------------------------------ the foot */

.rs-hub-stage-foot {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 16px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

.rs-hub-stage-foot b {
  display: block;
  font-weight: 600;
  color: var(--rs-text);
}

.rs-hub-stage-restart {
  flex: none;
  margin-left: auto;
  padding: 7px 13px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 9px;
  background: var(--rs-paper);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--rs-text);
  cursor: pointer;
  transition: border-color 0.2s ease;
}

.rs-hub-stage-restart:hover:not(:disabled) {
  border-color: var(--rs-ink);
}

.rs-hub-stage-restart:disabled {
  opacity: 0.5;
  cursor: default;
}

/* -------------------------------------------------------------- narrow pages */

@media (max-width: 560px) {
  .rs-hub-stage-body {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
    padding: 12px;
  }

  .rs-hub-stage-who > span:last-child {
    display: none;
  }

  /* What the app shows, two to a row */
  .rs-hub-stage-view {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .rs-hub-stage-view > div:nth-child(2) {
    border-top: 0;
  }

  .rs-hub-stage-view > div:nth-child(even) {
    border-left: 1px solid var(--rs-border);
  }

  .rs-hub-stage-foot {
    flex-direction: column;
    align-items: stretch;
  }

  .rs-hub-stage-restart {
    margin-left: 0;
  }

  .rs-hub-stage-fields > div {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-hub-stage-comet {
    display: none;
  }

  .rs-hub-stage-line,
  .rs-hub-stage-view dd,
  .rs-hub-stage-request .is-counting,
  .rs-hub-stage-arrive-enter-active {
    animation: none;
  }

  .rs-hub-stage-arrive-enter-active,
  .rs-hub-stage-control {
    transition: none;
  }
}
</style>
