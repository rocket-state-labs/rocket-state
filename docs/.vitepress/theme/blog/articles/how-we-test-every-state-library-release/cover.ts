import { offsetTo, satellite, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { EXCLUDED, SWEEP, ZUSTAND_RECORDED } from './story.ts';

/**
 * The cover of "How We Test Rocket State Against Over 1,100 State Library Releases": a library
 * publishes release after release, and each is landed in a sealed capsule of its own, tested and
 * logged. Zustand's releases queue on a line at the left; one by one they enter the capsule (no
 * network), pass, and light a mark in the record, where every Zustand release recorded already
 * has one. The release left out is held at a gate under the line. At rest: the record full of
 * marks, the six just tested in orange, the capsule closed, the excluded release dim at the gate.
 */
const PREFIX = 'testing';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const layers: string[] = [];
  const recordedCount = ZUSTAND_RECORDED.length;
  const excluded = EXCLUDED.find((entry) => entry.line.id === 'zustand')?.version ?? '';
  const tested = [...SWEEP].map((row) => row.version);

  // The capsule: a sealed container, no network
  const capsule = { x: 700, y: 70, width: 440, height: 232 };
  layers.push(
    terminalWindow(palette, capsule, 'container · no network', [
      '$ vitest run --no-fsModuleCache \\',
      '    tests/adapters.zustand',
    ]),
  );
  const door: Point = { x: capsule.x, y: capsule.y + 150 };
  layers.push(`<rect x="${door.x - 5}" y="${door.y - 34}" width="10" height="68" rx="4" fill="${palette.orange}" fill-opacity="0.85"/>`);

  // The queue of releases, and the line they travel
  const lineY = door.y;
  layers.push(`<line x1="70" x2="${door.x - 10}" y1="${lineY}" y2="${lineY}" stroke="${palette.textFaint}" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/>`);
  const slot = (index: number): Point => ({ x: 96 + index * 92, y: lineY });
  const enterAt = (index: number) => 0.6 + index * 0.72;
  tested.forEach((version, index) => {
    const start = slot(index);
    const arrives = enterAt(tested.length - 1 - index);
    // A pulse carries the release into the capsule; the release lights once it has passed
    const travel = move(`release-${index}`, [
      [arrives, 'transform:translate(0px,0px);opacity:0'],
      [arrives + 0.05, 'transform:translate(0px,0px);opacity:1'],
      [arrives + 0.5, `${offsetTo(start, door)};opacity:1`],
      [arrives + 0.62, `${offsetTo(start, door)};opacity:0`],
    ]);
    const parts = satellite(palette, start, version);
    layers.push(parts.dot, parts.label);
    layers.push(`<g class="${travel.className}" style="${travel.rest}"><circle cx="${start.x}" cy="${start.y}" r="14" fill="${palette.orange}" fill-opacity="0.25"/><circle cx="${start.x}" cy="${start.y}" r="5.5" fill="${palette.orangeLight}"/></g>`);
    const passed = move(`lit-${index}`, [[arrives + 0.7, 'opacity:0'], [arrives + 0.9, 'opacity:1']]);
    layers.push(`<g class="${passed.className}" style="${passed.rest}"><circle cx="${start.x}" cy="${start.y}" r="11" fill="${palette.orange}"/><circle cx="${start.x}" cy="${start.y}" r="4.5" fill="${palette.sky}"/></g>`);
    // The capsule prints its verdict as each one runs
    const verdict = move(`passed-${index}`, [[arrives + 0.55, 'opacity:0'], [arrives + 0.7, 'opacity:1'], [arrives + 1.15, 'opacity:1'], [arrives + 1.3, index === 0 ? 'opacity:1' : 'opacity:0']]);
    layers.push(`<text class="${verdict.className}" style="${verdict.rest}" x="${capsule.x + 20}" y="${capsule.y + 128}" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">${escapeXml(`zustand ${version}: tests passed, exit 0`)}</text>`);
  });

  // The release left out: held at a gate under the line, dim
  const gate: Point = { x: 560, y: lineY + 96 };
  const heldStart: Point = { x: 96, y: lineY + 96 };
  const held = move('excluded', [
    [0.2, 'transform:translate(0px,0px);opacity:1'],
    [1.2, `${offsetTo(heldStart, gate)};opacity:1`],
    [1.6, `${offsetTo(heldStart, gate)};opacity:0.45`],
  ]);
  const heldParts = satellite(palette, heldStart, excluded, { below: true });
  layers.push(`<line x1="70" x2="${gate.x + 40}" y1="${gate.y}" y2="${gate.y}" stroke="${palette.textFaint}" stroke-opacity="0.3" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/>`);
  layers.push(`<g class="${held.className}" style="${held.rest}">${heldParts.dot}${heldParts.label}</g>`);
  const gateShown = move('gate', [[1.2, 'opacity:0'], [1.5, 'opacity:1']]);
  layers.push(
    `<g class="${gateShown.className}" style="${gateShown.rest}"><rect x="${gate.x + 26}" y="${gate.y - 26}" width="8" height="52" rx="3" fill="${palette.textFaint}"/><text x="${gate.x + 46}" y="${gate.y + 6}" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">excluded</text></g>`,
  );

  // The record: a mark for every Zustand release in it, the ones just tested lit as they pass
  const ledger = { x: 700, y: 336, width: 440, height: 214 };
  layers.push(terminalWindow(palette, ledger, 'verified.json · zustand', []));
  const perRow = 31;
  const markLeft = ledger.x + 20;
  const markTop = ledger.y + 54;
  for (let index = 0; index < recordedCount; index += 1) {
    const column = index % perRow;
    const row = Math.floor(index / perRow);
    const x = markLeft + column * 13;
    const y = markTop + row * 30;
    layers.push(`<rect x="${x}" y="${y}" width="8" height="20" rx="2" fill="${palette.textMuted}" fill-opacity="0.38"/>`);
    // A release just tested lights its own mark, where the record keeps it
    const testedIndex = tested.indexOf(ZUSTAND_RECORDED[index]);
    if (testedIndex >= 0) {
      const at = enterAt(tested.length - 1 - testedIndex) + 0.7;
      const lit = move(`mark-${index}`, [[at, 'opacity:0'], [at + 0.2, 'opacity:1']]);
      layers.push(`<rect class="${lit.className}" style="${lit.rest}" x="${x}" y="${y}" width="8" height="20" rx="2" fill="${palette.orange}"/>`);
    }
  }
  layers.push(`<text x="${ledger.x + 20}" y="${ledger.y + ledger.height - 18}" font-family="${SANS}" font-size="17" font-weight="600" fill="${palette.text}">${recordedCount} releases recorded</text>`);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 520, y: 640, radius: 600, strength: 0.3 },
    horizon: { x: 330, y: 1190, radius: 720, turn: 3.1 },
    motions,
    layers,
  });
}
