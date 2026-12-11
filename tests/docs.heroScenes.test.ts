import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIBRARIES } from '../docs/.vitepress/theme/libraries/libraries';
import {
  formatAction,
  formatValue,
  shortNumber,
  shortPath,
  type FixtureCall,
  type FixtureEvent,
  type SceneFixture,
} from '../docs/.vitepress/theme/landing/scene/fixtureRows';
import {
  LIBRARY_SCENES,
  type LibraryScene,
} from '../docs/.vitepress/theme/landing/scene/libraryScenes';
import {
  createScenarios,
  type DevtoolsAction,
  type ResultRow,
  type RichText,
  type Scenario,
  type Stage,
} from '../docs/.vitepress/theme/landing/scene/scenarios';

/**
 * The hero's scenes show only what the MCP server returned when the two stories were played
 * against each library's real shop (`node docs/scripts/capture-hero-scenes.mjs`). Each scene
 * is replayed here against a stage that writes down what it was asked to show, and every row,
 * line, name and line of code is looked up in the capture it claims to come from.
 */

const repoRoot = join(import.meta.dirname, '..');
const rootRequire = createRequire(join(repoRoot, 'package.json'));

interface Shown {
  tools: Array<{ server: string; call: string; detail: string }>;
  results: ResultRow[];
  diffs: string[];
  sayings: Array<{ parts: RichText; isFromEngine: boolean }>;
  panel: DevtoolsAction[];
}

/** Everything a scenario puts on the stage, from its first cue to its last. */
function replay(scenario: Scenario): Shown {
  const shown: Shown = {
    tools: [],
    results: [],
    diffs: [],
    sayings: [],
    panel: [...scenario.initialActions],
  };
  const ignore = () => {};
  const stage: Stage = {
    setPrompt: ignore,
    sendPrompt: ignore,
    startTool: (id, server, call, detail) => shown.tools.push({ server, call, detail }),
    finishTool: ignore,
    showResult: (id, rows) => shown.results.push(...rows),
    showDiff: (id, edit) => shown.diffs.push(...edit.removed, ...edit.added),
    say: (id, parts, isFromEngine) => shown.sayings.push({ parts, isFromEngine }),
    finishTurn: ignore,
    movePointer: ignore,
    click: ignore,
    patchApp: ignore,
    reloadApp: ignore,
    report: (action) => shown.panel.push(action),
    pulse: ignore,
  };
  for (const cue of scenario.cues) {
    cue.run(stage);
  }
  return shown;
}

function callsOf(fixture: SceneFixture): FixtureCall[] {
  return [
    fixture.triage.read,
    fixture.triage.wait,
    fixture.feature.read,
    fixture.feature.wait,
    fixture.feature.event,
  ];
}

/** Every event a tool returned in the capture. */
function returnedEvents(fixture: SceneFixture): FixtureEvent[] {
  return callsOf(fixture).flatMap((call) => {
    if (Array.isArray(call.result.events)) {
      return call.result.events as FixtureEvent[];
    }
    return call.tool === 'get_event' ? [call.result as unknown as FixtureEvent] : [];
  });
}

/** The shop as it was captured; the badge before the fix is kept beside it as `...ReadOnce`. */
function captureSource(scene: LibraryScene): string {
  const source = readFileSync(
    join(repoRoot, `docs/scripts/hero-scenes/${scene.id}.capture.tsx`),
    'utf8',
  );
  return source.replaceAll('CartBadgeReadOnce', 'CartBadge');
}

/** A row's field holds what the event holds: the same value, written as the scene writes it. */
function expectFieldFromEvent(field: { key: string; value: string }, event: FixtureEvent): void {
  if (field.key === 'origin') {
    expect(field.value).toBe(event.origin);
    return;
  }
  if (field.key === 'action') {
    expect(field.value).toBe(formatAction(event.action));
    return;
  }
  if (field.key === 'triggeredBy') {
    expect(field.value).toBe(event.triggeredBy?.join(', '));
    return;
  }
  if (field.key === 'changed') {
    const changed = (event.changed ?? []).map(shortPath);
    const [paths, rest] = field.value.split(' +');
    const shownPaths = paths.split(', ');
    for (const path of shownPaths) {
      expect(changed).toContain(path);
    }
    expect(Number(rest ?? 0)).toBe(changed.length - shownPaths.length);
    return;
  }
  const change = (event.changes ?? []).find((candidate) => shortPath(candidate.path) === field.key);
  expect(change, `"${field.key}" is no field and no change of ${event.type}`).toBeDefined();
  expect(field.value).toBe(`${formatValue(change?.before)} → ${formatValue(change?.after)}`);
}

function expectRowFromFixture(row: ResultRow, fixture: SceneFixture): void {
  if (row.tag === '') {
    // A value read with get_state, and the cursor it returned
    const read = callsOf(fixture).find(
      (call) => call.tool === 'get_state' && shortPath(String(call.result.path)) === row.type,
    );
    expect(read, `no get_state read ${row.type}`).toBeDefined();
    expect(row.fields).toEqual([
      { key: 'state', value: formatValue(read?.result.state) },
      { key: 'cursor', value: shortNumber(String(read?.result.cursor)) },
    ]);
    return;
  }
  // (One event may have been returned twice: in a list, and in full by get_event)
  const returned = returnedEvents(fixture).filter(
    (candidate) => shortNumber(candidate.id) === row.tag && candidate.type === row.type,
  );
  expect(returned.length, `no tool returned ${row.tag} ${row.type}`).toBeGreaterThan(0);
  const event: FixtureEvent = Object.assign({}, ...returned);
  expect(row.isEngine).toBe(event.triggeredBy !== undefined);
  for (const field of row.fields) {
    expectFieldFromEvent(field, event);
  }
}

describe.each(LIBRARY_SCENES.map((scene) => [scene.id, scene] as const))(
  'the hero’s scenes of %s',
  (id, scene) => {
    const { fixture } = scene;
    const fixtureText = JSON.stringify(fixture);
    const shown = createScenarios(scene).map(replay);

    it('come from a capture of this library, made with the release the repository installs', () => {
      expect(fixture.library).toBe(id);
      for (const [name, version] of Object.entries(fixture.capturedWith)) {
        // (Read in brackets: the suite of shortened names shortens `version` as a property)
        const manifest = rootRequire(`${name}/package.json`) as { version: string };
        expect(`${name}@${version}`).toBe(`${name}@${manifest['version']}`);
      }
    });

    it('show the page the capture saw: the badge stuck at 0, then 1, and the total going to $36.00', () => {
      expect(fixture.screen).toEqual({
        badgeAfterClick: '0',
        badgeAfterFix: '1',
        totalBefore: '$40.00',
        totalAfter: '$36.00',
      });
    });

    it('show each tool’s result as the server returned it, and no row of their own', () => {
      const rows = shown.flatMap((session) => session.results);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expectRowFromFixture(row, fixture);
      }
    });

    it('call the server’s tools with the arguments the capture gave them', () => {
      const calls = callsOf(fixture);
      const toolsShown = shown
        .flatMap((session) => session.tools)
        .filter((tool) => tool.server === 'rocket-state');
      expect(toolsShown.map((tool) => tool.call)).toEqual(calls.map((call) => call.tool));
      toolsShown.forEach((tool, index) => {
        for (const [key, value] of Object.entries(calls[index].arguments)) {
          const written =
            key === 'since' || key === 'id' ? shortNumber(String(value)) : String(value);
          expect(tool.detail).toContain(`${key}: `);
          expect(tool.detail).toContain(written);
        }
      });
    });

    it('fill the developer panel with what the library sent, step by step', () => {
      const steps = Object.values(fixture.steps);
      for (const line of shown.flatMap((session) => session.panel)) {
        const sentToExtension = steps.some((step) =>
          step.devtools.some((message) => message.type.split(' [origin] ')[0] === line.type),
        );
        const reported = steps.some((step) =>
          step.events.some(
            (event) => event.type.endsWith(`/${line.type}`) || event.type === line.type,
          ),
        );
        expect(sentToExtension || reported, `${line.type} was not sent`).toBe(true);
        for (const word of line.note
          .split(/[ ,·]+/)
          .filter((part) => part !== '' && part !== '[origin]')) {
          expect(fixtureText, `the panel's "${word}"`).toContain(word.replace(/^…/, ''));
        }
      }
    });

    it('quote only names the capture holds, and change only lines the captured shop has', () => {
      const source = captureSource(scene);
      for (const saying of shown.flatMap((session) => session.sayings)) {
        for (const part of saying.parts) {
          if (typeof part !== 'string') {
            const isHeld =
              fixtureText.includes(part.code) ||
              fixtureText.includes(JSON.stringify(part.code).slice(1, -1)) ||
              source.includes(part.code);
            expect(isHeld, `"${part.code}"`).toBe(true);
            continue;
          }
          for (const number of part.match(/\d+(\.\d+)?/g) ?? []) {
            expect(fixtureText, `the number ${number} in "${part}"`).toContain(number);
          }
        }
      }
      for (const line of shown.flatMap((session) => session.diffs)) {
        expect(source, `the line ${line}`).toContain(line);
      }
    });

    it('mark as the engine’s only what the engine reports', () => {
      const sayings = shown.flatMap((session) => session.sayings);
      const hasReactions = returnedEvents(fixture).some((event) => event.triggeredBy !== undefined);
      expect(hasReactions).toBe(id === 'rocket');
      if (id !== 'rocket') {
        expect(sayings.some((saying) => saying.isFromEngine)).toBe(false);
      }
    });
  },
);

describe('the hero’s libraries', () => {
  it('are every library of the site, in its order', () => {
    expect(LIBRARY_SCENES.map((scene) => scene.id)).toEqual(LIBRARIES.map((library) => library.id));
  });
});
