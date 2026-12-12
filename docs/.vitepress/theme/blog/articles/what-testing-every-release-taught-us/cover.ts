import { short } from '../../cover/random.ts';
import { MONO, NIGHT_PALETTE } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { ADAPTER_RELEASES, LEFT_OUT_GROUPS } from './story.ts';

/**
 * The cover of "What 1,000+ State Management Library Releases Taught Us": a long ribbon of
 * releases, a dot for each the record holds, drifts left to right through a gate and lights as it
 * passes; the few releases that could not be tested drop out at the gate into a panel that names
 * each with its reason, and the release recorded next lights orange beside it. At rest: the
 * ribbon lit past the gate, the gate orange, the panel of releases left out.
 */
const PREFIX = 'lessons';
const palette = NIGHT_PALETTE;

const ROWS = 10;
const SPACING = 6.2;
const ROW_SPACING = 7.5;
const RIBBON = { x: 30, y: 112 };
const GATE_X = 600;
const TRAVEL = 380;

/** The reason as the panel can hold it: the source's own words, to the first colon or comma. */
const shortReason = (reason: string) => reason.split(/[:,]/)[0];

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const layers: string[] = [];
  const clipLeft = `${PREFIX}-before-gate`;
  const clipRight = `${PREFIX}-after-gate`;

  // The ribbon: a dot for every adapter release in the record, dim before the gate, lit after it
  const columns = Math.ceil(ADAPTER_RELEASES / ROWS);
  const dots: string[] = [];
  for (let index = 0; index < ADAPTER_RELEASES; index += 1) {
    const x = RIBBON.x + Math.floor(index / ROWS) * SPACING;
    const y = RIBBON.y + (index % ROWS) * ROW_SPACING;
    dots.push(`<circle cx="${short(x)}" cy="${y}" r="1.9"/>`);
  }
  const ribbon = dots.join('');
  const drift = move('drift', [[0.2, 'transform:translate(0px,0px)'], [4.2, `transform:translate(${TRAVEL}px,0px)`]]);
  layers.push(
    `<g clip-path="url(#${clipLeft})"><g class="${drift.className}" style="${drift.rest}" fill="${palette.textFaint}" fill-opacity="0.55">${ribbon}</g></g>`,
    `<g clip-path="url(#${clipRight})"><g class="${drift.className}" style="${drift.rest}" fill="${palette.text}" fill-opacity="0.92">${ribbon}</g></g>`,
  );
  const ribbonEnd = RIBBON.x + columns * SPACING + TRAVEL;
  layers.push(`<text x="${ribbonEnd}" y="${RIBBON.y - 18}" text-anchor="end" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">${ADAPTER_RELEASES.toLocaleString('en-US')} releases in the record</text>`);

  // The gate
  const ribbonMiddle = RIBBON.y + ((ROWS - 1) * ROW_SPACING) / 2;
  layers.push(`<circle cx="${GATE_X}" cy="${ribbonMiddle}" r="70" fill="url(#${PREFIX}-gate-glow)"/>`);
  layers.push(`<rect x="${GATE_X - 3}" y="${RIBBON.y - 26}" width="6" height="${(ROWS - 1) * ROW_SPACING + 52}" rx="3" fill="${palette.orange}"/>`);

  // The panel of releases left out, one line for each group, the release recorded next in orange
  const panel = { x: 60, y: 252, width: 760, height: 66 + LEFT_OUT_GROUPS.length * 50 };
  layers.push(terminalWindow(palette, panel, 'left out', []));
  LEFT_OUT_GROUPS.forEach((group, index) => {
    const top = panel.y + 66 + index * 50;
    const at = 0.9 + index * 0.55;
    const dropped = move(`drop-${index}`, [
      [at, `transform:translate(0px,0px);opacity:0`],
      [at + 0.05, `transform:translate(0px,0px);opacity:1`],
      [at + 0.45, `transform:translate(${panel.x + 24 - GATE_X}px,${top - 6 - ribbonMiddle}px);opacity:1`],
      [at + 0.55, `transform:translate(${panel.x + 24 - GATE_X}px,${top - 6 - ribbonMiddle}px);opacity:0`],
    ]);
    layers.push(`<circle class="${dropped.className}" style="${dropped.rest}" cx="${GATE_X}" cy="${ribbonMiddle}" r="4" fill="${palette.textMuted}"/>`);
    const written = move(`line-${index}`, [[at + 0.45, 'opacity:0'], [at + 0.65, 'opacity:1']]);
    const next = move(`next-${index}`, [[at + 0.8, 'opacity:0'], [at + 1.0, 'opacity:1']]);
    const versions = `${group.name.toLowerCase()} ${group.versions.join(', ')}`;
    layers.push(
      `<g class="${written.className}" style="${written.rest}"><circle cx="${panel.x + 24}" cy="${top - 6}" r="4" fill="${palette.textFaint}"/><text x="${panel.x + 40}" y="${top}" font-family="${MONO}" font-size="16" fill="${palette.textMuted}">${escapeXml(versions)}</text><text x="${panel.x + 40}" y="${top + 21}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${escapeXml(shortReason(group.reason))}</text></g>`,
    );
    if (group.next !== null) {
      layers.push(`<text class="${next.className}" style="${next.rest}" x="${panel.x + panel.width - 24}" y="${top}" text-anchor="end" font-family="${MONO}" font-size="16" font-weight="700" fill="${palette.orangeLight}">${escapeXml(`next: ${group.next}`)}</text>`);
    }
  });

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 900, y: 640, radius: 560, strength: 0.28 },
    defs: [
      `<clipPath id="${clipLeft}"><rect x="0" y="0" width="${GATE_X}" height="630"/></clipPath>`,
      `<clipPath id="${clipRight}"><rect x="${GATE_X}" y="0" width="${1200 - GATE_X}" height="630"/></clipPath>`,
      `<radialGradient id="${PREFIX}-gate-glow"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.5"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    ].join(''),
    motions,
    layers,
  });
}
