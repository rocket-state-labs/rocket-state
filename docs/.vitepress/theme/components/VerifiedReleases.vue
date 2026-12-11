<script setup lang="ts">
/**
 * Every verified release of each library, one mark per release: a strip per library, its
 * releases in order and grouped by series, the newest in orange, the ones that also run on
 * every pull request darker with a dot under them. Beside it, how many releases that is,
 * their range, and the newest with the day it passed. All of it is read from the record the
 * daily checks write (`compatibility/verified.json`) and the lines they follow, through
 * `compatibilityData.ts`: nothing here is a figure of its own.
 *
 * A line with nothing recorded yet says that its releases are being run; a line with a few
 * releases shows each by its version; a line with many shows them as marks. Pointing at a
 * mark names it.
 *
 * Each library's strip arrives once, the first time it is on screen: its marks are laid down
 * from the oldest to the newest while its count runs up to the number recorded, and the
 * newest lights last. Then nothing moves. A reader who asked for less motion, or whose
 * browser cannot tell what is on screen, gets the finished picture. The page as the server
 * writes it is the finished picture too, and a table of the same figures is there for a
 * screen reader.
 *
 * `lines`: `adapters` (the default), or line ids separated by commas (`react`).
 * `compact`: the strips and figures only, for a reference page.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import LibraryLogo from './LibraryLogo.vue';
import {
  ADAPTER_LINE_IDS,
  LINE_SUMMARIES,
  listInWords,
  type LineSummary,
  type VerifiedRelease,
} from './compatibilityData';

const props = withDefaults(defineProps<{ lines?: string; compact?: boolean }>(), {
  lines: 'adapters',
  compact: false,
});

/** Up to this many releases, a line shows each by its version; past it, as marks. */
const MOST_RELEASES_BY_NAME = 8;

/** How long a strip takes to lay its marks down, the oldest first. */
const SWEEP_MILLISECONDS = 1100;
/** Strips that arrive together start one after another, this far apart. */
const LINE_STAGGER_MILLISECONDS = 110;

const shownLines: LineSummary[] = (
  props.lines === 'adapters' ? ADAPTER_LINE_IDS : props.lines.split(',').map((id) => id.trim())
)
  .map((id) => LINE_SUMMARIES.find((line) => line.id === id))
  .filter((line): line is LineSummary => line !== undefined);

const totalCount = shownLines.reduce((sum, line) => sum + line.count, 0);
const libraryCount = new Set(shownLines.map((line) => line.name)).size;
const showsHeader = shownLines.length > 1;

function showsByName(line: LineSummary): boolean {
  return line.count <= MOST_RELEASES_BY_NAME;
}

/**
 * When a mark at `position` (0 for the oldest, 1 for the newest) is laid down: the count
 * runs up on an ease-out curve, and each mark arrives as the count passes it.
 */
function appearsAfter(position: number): string {
  return `${Math.round(SWEEP_MILLISECONDS * (1 - Math.cbrt(1 - position)))}ms`;
}

function easeOut(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

/** A reason from the configuration, with its `code` spans. */
function reasonParts(reason: string): Array<{ text: string; isCode: boolean }> {
  return reason.split('`').map((text, index) => ({ text, isCode: index % 2 === 1 }));
}

function exclusionLead(versions: string[]): string {
  return `${listInWords(versions)} ${versions.length === 1 ? 'is' : 'are'} left out.`;
}

// ------------------------------------------------------------------ the entrance

const root = ref<HTMLElement>();
const lineElements = ref<HTMLElement[]>([]);
const headerElement = ref<HTMLElement>();

/** Nothing arrives: the finished picture, from the start. */
const isStill = ref(false);
/** When each part (a line by its id, the header as `total`) began to arrive, and its delay. */
const arrivals = reactive<Record<string, { startsAt: number; delay: number }>>({});
const now = ref(0);
let frameHandle = 0;
let observer: IntersectionObserver | undefined;

function hasArrived(key: string): boolean {
  return arrivals[key] !== undefined;
}

/** The count a part shows while it arrives: the full count before and after. */
function countedTo(key: string, count: number): number {
  const arrival = arrivals[key];
  if (isStill.value || arrival === undefined) {
    return count;
  }
  const progress = Math.min(1, Math.max(0, (now.value - arrival.startsAt) / SWEEP_MILLISECONDS));
  return Math.round(easeOut(progress) * count);
}

const shownTotal = computed(() => countedTo('total', totalCount));

function tick(time: number): void {
  now.value = time;
  const isMoving = Object.values(arrivals).some(
    (arrival) => time < arrival.startsAt + SWEEP_MILLISECONDS,
  );
  frameHandle = isMoving ? requestAnimationFrame(tick) : 0;
}

function arrive(keys: string[]): void {
  const startedAt = performance.now();
  keys.forEach((key, order) => {
    const delay = order * LINE_STAGGER_MILLISECONDS;
    arrivals[key] = { startsAt: startedAt + delay, delay };
  });
  now.value = startedAt;
  if (frameHandle === 0) {
    frameHandle = requestAnimationFrame(tick);
  }
}

onMounted(() => {
  const reducesMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducesMotion || typeof IntersectionObserver === 'undefined') {
    isStill.value = true;
    return;
  }
  const keyOf = new Map<Element, string>();
  if (headerElement.value !== undefined) {
    keyOf.set(headerElement.value, 'total');
  }
  lineElements.value.forEach((element) => {
    keyOf.set(element, element.dataset.line ?? '');
  });
  observer = new IntersectionObserver(
    (entries) => {
      const arriving = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => entry.target)
        .sort((one, other) =>
          one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
        );
      arriving.forEach((element) => observer?.unobserve(element));
      arrive(arriving.map((element) => keyOf.get(element) ?? ''));
    },
    { threshold: 0.2, rootMargin: '0px 0px -8% 0px' },
  );
  keyOf.forEach((_key, element) => observer?.observe(element));
});

onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(frameHandle);
});

// ------------------------------------------------------------- pointing at a mark

/** The release the pointer is on, per line; the readout names it in place of the newest. */
const pointedAt = reactive<Record<string, VerifiedRelease | null>>({});

function pointAt(line: LineSummary, event: PointerEvent): void {
  const mark = (event.target as Element | null)?.closest('[data-version]');
  const version = mark?.getAttribute('data-version');
  const release = line.series
    .flatMap((series) => series.releases)
    .find((candidate) => candidate.version === version);
  pointedAt[line.id] = release ?? null;
}

function readoutOf(line: LineSummary): VerifiedRelease | null {
  return pointedAt[line.id] ?? line.newest;
}
</script>

<template>
  <figure
    ref="root"
    class="rs-visual vp-raw rs-ledger"
    :class="{ 'is-still': isStill, 'is-compact': compact, 'is-single': !showsHeader }"
  >
    <!-- What the picture says, for a screen reader. (In a box of its own: a table takes the
    width of its content whatever width it is given, and would widen the page) -->
    <div class="visually-hidden">
      <table>
        <caption>
          <template v-if="showsHeader && totalCount > 0">
            {{ totalCount }} releases of {{ libraryCount }} libraries verified, each installed in a
            container of its own and run against its adapter's tests.
          </template>
          <template v-else>Verified releases.</template>
        </caption>
        <thead>
          <tr>
            <th scope="col">Library</th>
            <th scope="col">Package</th>
            <th scope="col">Verified releases</th>
            <th scope="col">Releases</th>
            <th scope="col">Newest verified</th>
            <th scope="col">Verified date</th>
            <th scope="col">Run on every pull request</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in shownLines" :key="line.id">
            <th scope="row">{{ line.label }}</th>
            <td>{{ line.packages.join(', ') }}</td>
            <template v-if="line.newest !== null">
              <td>{{ line.range }}</td>
              <td>{{ line.count }}</td>
              <td>{{ line.newest.version }}</td>
              <td>{{ line.newest.date }}</td>
            </template>
            <td v-else colspan="4">Being verified: every release from {{ line.minimum }} on</td>
            <td>{{ line.pinned.join(', ') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <template v-for="line in shownLines" :key="`left-out-${line.id}`">
      <p v-for="exclusion in line.exclusions" :key="exclusion.reason" class="visually-hidden">
        {{ line.label }}: {{ exclusionLead(exclusion.versions) }} {{ exclusion.reason }}.
      </p>
    </template>

    <div aria-hidden="true">
      <div
        v-if="showsHeader"
        ref="headerElement"
        class="rs-ledger-head"
        :class="{ 'has-arrived': hasArrived('total') }"
      >
        <p v-if="totalCount > 0" class="rs-ledger-total">
          <b :style="{ minWidth: `${String(totalCount).length}ch` }">{{ shownTotal }}</b>
          <span>
            releases of {{ libraryCount }} libraries verified, each one installed in a container
            of its own and run against its adapter's tests
          </span>
        </p>
        <p v-else class="rs-ledger-total is-empty">
          <span>
            Every published release of {{ libraryCount }} libraries, each installed in a container
            of its own and run against its adapter's tests
          </span>
        </p>
        <ul v-if="!compact && totalCount > 0" class="rs-ledger-key">
          <li><i class="rs-ledger-tick" />one release, run and recorded</li>
          <li><i class="rs-ledger-tick is-pinned" />also run on every pull request</li>
          <li><i class="rs-ledger-tick is-newest" />the newest</li>
          <li class="is-hint">point at a mark to name it</li>
        </ul>
      </div>

      <ol class="rs-ledger-lines">
        <li
          v-for="line in shownLines"
          :key="line.id"
          ref="lineElements"
          class="rs-ledger-line"
          :class="{ 'has-arrived': hasArrived(line.id), 'is-empty': line.newest === null }"
          :data-line="line.id"
          :style="{ '--rs-ledger-delay': `${arrivals[line.id]?.delay ?? 0}ms` }"
        >
          <div class="rs-ledger-name">
            <LibraryLogo :id="line.logo" />
            <b>{{ line.label }}</b>
            <code>{{ line.packages.join(' + ') }}</code>
          </div>

          <div class="rs-ledger-count">
            <template v-if="line.newest !== null">
              <b :style="{ minWidth: `${String(line.count).length}ch` }">{{
                countedTo(line.id, line.count)
              }}</b>
              <small>{{ line.count === 1 ? 'release' : 'releases' }}</small>
            </template>
            <span v-else class="rs-ledger-pending"><i />being verified</span>
          </div>

          <div v-if="line.newest === null" class="rs-ledger-strip is-pending">
            Every release from <code>{{ line.minimum }}</code> on is being installed in a container
            of its own and run against the adapter's tests. Each appears here as it passes.
          </div>
          <div
            v-else-if="showsByName(line)"
            class="rs-ledger-strip is-named"
            @pointerover="pointAt(line, $event)"
            @pointerleave="pointedAt[line.id] = null"
          >
            <template v-for="series in line.series" :key="series.label">
              <span
                v-for="release in series.releases"
                :key="release.version"
                class="rs-ledger-chip"
                :class="{ 'is-pinned': release.isPinned, 'is-newest': release.isNewest }"
                :data-version="release.version"
                :style="{ '--rs-ledger-at': appearsAfter(release.position) }"
              >
                <svg viewBox="0 0 12 12"><path d="M2.8 6.3 5 8.5l4.2-4.8" /></svg>
                {{ release.version }}
              </span>
            </template>
          </div>
          <div
            v-else
            class="rs-ledger-strip"
            @pointerover="pointAt(line, $event)"
            @pointerleave="pointedAt[line.id] = null"
          >
            <span v-for="series in line.series" :key="series.label" class="rs-ledger-series">
              <small>{{ series.label }}</small>
              <span class="rs-ledger-ticks">
                <i
                  v-for="release in series.releases"
                  :key="release.version"
                  class="rs-ledger-tick"
                  :class="{ 'is-pinned': release.isPinned, 'is-newest': release.isNewest }"
                  :data-version="release.version"
                  :style="{ '--rs-ledger-at': appearsAfter(release.position) }"
                />
              </span>
            </span>
          </div>

          <div v-if="line.newest !== null" class="rs-ledger-meta">
            <span class="rs-ledger-range">{{ line.range }}</span>
            <span
              class="rs-ledger-readout"
              :class="{ 'is-pointed': pointedAt[line.id], 'is-newest': readoutOf(line)?.isNewest }"
            >
              <i />
              <template v-if="readoutOf(line)?.isNewest">newest </template>
              <code>{{ readoutOf(line)?.version }}</code>, verified {{ readoutOf(line)?.date }}
              <template v-if="pointedAt[line.id]?.isPinned"> · every pull request</template>
            </span>
          </div>

          <div v-if="!compact" class="rs-ledger-pins">
            <span>On every pull request</span>
            <code v-for="version in line.pinned" :key="version">{{ version }}</code>
          </div>

          <div v-if="!compact && line.exclusions.length > 0" class="rs-ledger-left-outs">
            <p
              v-for="exclusion in line.exclusions"
              :key="exclusion.reason"
              class="rs-ledger-left-out"
            >
              <span>Left out</span>
              <code v-for="version in exclusion.versions" :key="version">{{ version }}</code>
              <span class="rs-ledger-reason">
                <template v-for="(part, index) in reasonParts(exclusion.reason)" :key="index">
                  <code v-if="part.isCode">{{ part.text }}</code>
                  <template v-else>{{ part.text }}</template>
                </template>
              </span>
            </p>
          </div>
        </li>
      </ol>
    </div>
  </figure>
</template>

<style scoped>
.rs-ledger {
  /* (The box the visually hidden parts are placed in) */
  position: relative;
  --ledger-tick-width: 4px;
  --ledger-tick-height: 16px;
  --ledger-tick-gap: 3px;
  --ledger-shadow:
    0 1px 2px rgba(22, 24, 28, 0.04), 0 14px 30px -18px rgba(22, 24, 28, 0.22);
  container-type: inline-size;
  margin: 28px 0;
  border: 1px solid var(--rs-border);
  border-radius: 16px;
  background: var(--rs-paper);
  box-shadow: var(--ledger-shadow);
  font-family: var(--rs-font-body);
  color: var(--rs-text);
  overflow: hidden;
}

.dark .rs-ledger {
  --ledger-shadow: 0 14px 30px -18px rgba(0, 0, 0, 0.8);
}

.rs-ledger.is-compact {
  --ledger-tick-width: 3px;
  --ledger-tick-height: 12px;
  --ledger-tick-gap: 2px;
}

.rs-ledger code {
  font-family: var(--rs-font-mono);
  font-size: 0.92em;
}

/* --------------------------------------------------------------- the header */

.rs-ledger-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 24px;
  padding: 18px 20px 16px;
  border-bottom: 1px solid var(--rs-border);
  background:
    radial-gradient(120% 140% at 0% 0%, var(--rs-orange-soft), transparent 55%),
    var(--rs-paper-tint);
}

.rs-ledger-total {
  display: flex;
  align-items: baseline;
  gap: 12px;
  max-width: 470px;
  margin: 0;
  font-size: 13.5px;
  line-height: 1.4;
  color: var(--rs-text-muted);
}

.rs-ledger-total b {
  flex: none;
  font-family: var(--rs-font-display);
  font-size: 40px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  color: var(--rs-text);
}

.rs-ledger-total.is-empty {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--rs-text);
}

.rs-ledger-key {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
  color: var(--rs-text-faint);
}

.rs-ledger-key li {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
}

.rs-ledger-key .is-hint {
  font-style: italic;
}

.rs-ledger-key .rs-ledger-tick {
  --ledger-tick-height: 13px;
}

/* ---------------------------------------------------------------- the lines */

.rs-ledger-lines {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-ledger-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    'name count'
    'strip strip'
    'meta meta'
    'pins pins'
    'left-out left-out';
  align-items: center;
  margin: 0;
  padding: 16px 20px 15px;
  border-top: 1px solid var(--rs-border);
}

.rs-ledger-line:first-child {
  border-top: 0;
}

.rs-ledger-name {
  grid-area: name;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  min-width: 0;
}

.rs-ledger-name :deep(.rs-library-logo) {
  margin-right: 0;
}

.rs-ledger-name b {
  font-family: var(--rs-font-display);
  font-size: 15.5px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.rs-ledger-name code {
  font-size: 11.5px;
  color: var(--rs-text-faint);
}

.rs-ledger-count {
  grid-area: count;
  display: flex;
  align-items: baseline;
  gap: 5px;
  justify-self: end;
}

.rs-ledger-count b {
  font-family: var(--rs-font-display);
  font-size: 24px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.rs-ledger-count small {
  font-size: 12px;
  color: var(--rs-text-faint);
}

.rs-ledger-pending {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border: 1px dashed var(--rs-border-strong);
  border-radius: 999px;
  font-size: 11.5px;
  color: var(--rs-text-muted);
  white-space: nowrap;
}

.rs-ledger-pending i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--rs-orange);
}

/* ---------------------------------------------------------------- the strip */

.rs-ledger-strip {
  grid-area: strip;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px 14px;
  margin-top: 12px;
}

.rs-ledger-series {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-width: 100%;
}

/* The series' name over a bracket as wide as its marks */
.rs-ledger-series small {
  padding-bottom: 3px;
  border-bottom: 1px solid var(--rs-border-strong);
  font-family: var(--rs-font-mono);
  font-size: 10px;
  line-height: 1.2;
  color: var(--rs-text-faint);
  white-space: nowrap;
}

.rs-ledger-ticks {
  display: flex;
  flex-wrap: wrap;
  gap: 5px var(--ledger-tick-gap);
  padding-bottom: 6px;
}

.rs-ledger-tick {
  position: relative;
  display: block;
  flex: none;
  width: var(--ledger-tick-width);
  height: var(--ledger-tick-height);
  border-radius: 1.5px;
  background: var(--rs-text-ghost);
  opacity: 0.5;
  transform-origin: 50% 100%;
}

.rs-ledger-strip .rs-ledger-tick {
  transition:
    opacity 0.15s ease,
    transform 0.2s cubic-bezier(0.2, 0.9, 0.3, 1.4);
}

.rs-ledger-strip .rs-ledger-tick:hover {
  opacity: 1;
  transform: scaleY(1.2);
}

/* Also run on every pull request: darker, with a dot under it */
.rs-ledger-tick.is-pinned {
  background: var(--rs-text);
  opacity: 0.85;
}

.rs-ledger-tick.is-pinned::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -6px;
  width: 3px;
  height: 3px;
  margin-left: -1.5px;
  border-radius: 50%;
  background: var(--rs-text);
}

.rs-ledger-tick.is-newest {
  background: var(--rs-orange);
  opacity: 1;
  box-shadow: 0 0 0 3px var(--rs-orange-soft), 0 0 12px rgba(246, 130, 31, 0.5);
}

/* A few releases, each by its version */
.rs-ledger-strip.is-named {
  gap: 8px;
}

.rs-ledger-chip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 6px;
  border: 1px solid var(--rs-border);
  border-radius: 999px;
  background: var(--rs-paper-tint);
  font-family: var(--rs-font-mono);
  font-size: 12px;
  color: var(--rs-text);
  font-variant-numeric: tabular-nums;
}

.rs-ledger-chip svg {
  width: 16px;
  height: 16px;
  padding: 2px;
  border-radius: 50%;
  background: var(--rs-text-ghost);
  fill: none;
  stroke: var(--rs-paper);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.rs-ledger-chip.is-pinned svg {
  background: var(--rs-text);
}

.rs-ledger-chip.is-newest {
  border-color: rgba(246, 130, 31, 0.55);
  background: var(--rs-orange-soft);
  box-shadow: 0 0 14px -4px rgba(246, 130, 31, 0.6);
}

.rs-ledger-chip.is-newest svg {
  background: var(--rs-orange);
  stroke: #16181c;
}

.rs-ledger-strip.is-pending {
  display: block;
  padding: 11px 14px;
  border: 1px dashed var(--rs-border-strong);
  border-radius: 10px;
  background: repeating-linear-gradient(
    90deg,
    transparent 0 calc(var(--ledger-tick-width) + var(--ledger-tick-gap) - 1px),
    var(--rs-border) calc(var(--ledger-tick-width) + var(--ledger-tick-gap) - 1px)
      calc(var(--ledger-tick-width) + var(--ledger-tick-gap))
  );
  font-size: 13px;
  line-height: 1.45;
  color: var(--rs-text-muted);
}

.rs-ledger-strip.is-pending code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--rs-paper);
  color: var(--rs-text);
}

/* ------------------------------------------------------- the figures under it */

.rs-ledger-meta {
  grid-area: meta;
  display: flex;
  align-items: baseline;
  gap: 4px 16px;
  min-width: 0;
  margin-top: 8px;
  font-size: 12px;
  color: var(--rs-text-faint);
}

.rs-ledger-range {
  flex: none;
  font-family: var(--rs-font-mono);
  color: var(--rs-text-muted);
}

/* What the pointer is on, or else the newest: one line, so naming a mark moves nothing */
.rs-ledger-readout {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rs-ledger-readout i {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 6px;
  border-radius: 50%;
  background: var(--rs-text-ghost);
  vertical-align: 1px;
}

.rs-ledger-readout.is-newest i {
  background: var(--rs-orange);
}

.rs-ledger-readout code {
  color: var(--rs-text);
}

.rs-ledger-pins {
  grid-area: pins;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  font-size: 11.5px;
  color: var(--rs-text-faint);
}

.rs-ledger-pins span {
  margin-right: 2px;
}

.rs-ledger-pins code,
.rs-ledger-left-out code {
  padding: 1px 6px;
  border: 1px solid var(--rs-border);
  border-radius: 6px;
  background: var(--rs-paper-tint);
  font-size: 11px;
  color: var(--rs-text-muted);
}

/* Every reason a release was left out for, one under another: a library may have several */
.rs-ledger-left-outs {
  grid-area: left-out;
}

.rs-ledger-left-out {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 6px;
  margin: 10px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--rs-text-faint);
}

.rs-ledger-left-out > span:first-child {
  margin-right: 2px;
}

/* The reason under the releases it is for, on a line of its own */
.rs-ledger-reason {
  flex: 1 0 100%;
}

.rs-ledger-reason code {
  padding: 0 4px;
}

/* One line on its own (React's): no header above it */
.rs-ledger.is-single .rs-ledger-line {
  padding: 18px 20px;
}

/* ------------------------------------------------------------- narrow screens */

@container (max-width: 520px) {
  .rs-ledger-head,
  .rs-ledger-line {
    padding-left: 14px;
    padding-right: 14px;
  }

  .rs-ledger-total b {
    font-size: 34px;
  }

  .rs-ledger-meta {
    flex-direction: column;
    align-items: flex-start;
  }

  .rs-ledger-readout {
    width: 100%;
    text-align: left;
  }
}

/* --------------------------------------------------------------- the entrance */

/*
 * Until a part arrives it is not shown, but only where scripts run (`rs-js`, set in the page's
 * head) and the reader has not asked for less motion: the page as the server writes it, and
 * the picture without scripts, is the finished one.
 */
:global(.rs-js .rs-ledger:not(.is-still) .rs-ledger-line:not(.has-arrived)),
:global(.rs-js .rs-ledger:not(.is-still) .rs-ledger-head:not(.has-arrived) .rs-ledger-total b) {
  opacity: 0;
}

.rs-ledger-line.has-arrived {
  animation: rs-ledger-rise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) backwards;
  animation-delay: var(--rs-ledger-delay);
}

.rs-ledger-line.has-arrived .rs-ledger-tick {
  animation: rs-ledger-lay 0.46s cubic-bezier(0.2, 0.9, 0.3, 1.35) backwards;
  animation-delay: calc(var(--rs-ledger-delay) + var(--rs-ledger-at));
}

.rs-ledger-line.has-arrived .rs-ledger-chip {
  animation: rs-ledger-pop 0.46s cubic-bezier(0.2, 0.9, 0.3, 1.35) backwards;
  animation-delay: calc(var(--rs-ledger-delay) + var(--rs-ledger-at));
}

/* The newest lights last, once the count has reached it */
.rs-ledger-line.has-arrived .rs-ledger-tick.is-newest {
  animation:
    rs-ledger-lay 0.46s cubic-bezier(0.2, 0.9, 0.3, 1.35) backwards,
    rs-ledger-light 0.7s ease-out backwards;
  animation-delay:
    calc(var(--rs-ledger-delay) + var(--rs-ledger-at)),
    calc(var(--rs-ledger-delay) + var(--rs-ledger-at) + 0.15s);
}

.rs-ledger-line.has-arrived .rs-ledger-chip.is-newest {
  animation:
    rs-ledger-pop 0.46s cubic-bezier(0.2, 0.9, 0.3, 1.35) backwards,
    rs-ledger-light-chip 0.7s ease-out backwards;
  animation-delay:
    calc(var(--rs-ledger-delay) + var(--rs-ledger-at)),
    calc(var(--rs-ledger-delay) + var(--rs-ledger-at) + 0.15s);
}

.rs-ledger-line.has-arrived .rs-ledger-meta,
.rs-ledger-line.has-arrived .rs-ledger-pins,
.rs-ledger-line.has-arrived .rs-ledger-left-out {
  animation: rs-ledger-fade 0.5s ease backwards;
  animation-delay: calc(var(--rs-ledger-delay) + 0.75s);
}

@keyframes rs-ledger-rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}

@keyframes rs-ledger-lay {
  from {
    opacity: 0;
    transform: scaleY(0.1);
  }
}

@keyframes rs-ledger-light {
  from {
    box-shadow: 0 0 0 0 rgba(246, 130, 31, 0), 0 0 0 rgba(246, 130, 31, 0);
    background: var(--rs-text-ghost);
  }
}

@keyframes rs-ledger-pop {
  from {
    opacity: 0;
    transform: scale(0.6);
  }
}

@keyframes rs-ledger-light-chip {
  from {
    border-color: var(--rs-border);
    background: var(--rs-paper-tint);
    box-shadow: 0 0 0 rgba(246, 130, 31, 0);
  }
}

@keyframes rs-ledger-fade {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  :global(.rs-js .rs-ledger .rs-ledger-line),
  :global(.rs-js .rs-ledger .rs-ledger-total b) {
    opacity: 1;
  }

  .rs-ledger *,
  .rs-ledger-line.has-arrived {
    animation: none !important;
    transition: none !important;
  }
}
</style>
